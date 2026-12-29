"use strict";
const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const { db, storage } = require("../config/firebase");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const {
  DOCUMENT_CATEGORIES,
  REQUIRED_DOCUMENT_CATEGORIES,
} = require("../config/permissions");
const { writeAuditLog } = require("../services/auditService");

const router = express.Router();

const PRIVATE_UPLOAD_ROOT = path.resolve(process.cwd(), "private_uploads");
const SIGNING_SECRET =
  process.env.DOCUMENT_SIGNING_SECRET ||
  crypto
    .createHash("sha256")
    .update(
      `${process.env.FIREBASE_PROJECT_ID || "fems"}-${process.env.AGENCY_PREFIX || "TE-FE"}-private-docs`
    )
    .digest("hex");

function signLocalDocToken(docId, exp, disposition) {
  return crypto
    .createHmac("sha256", SIGNING_SECRET)
    .update(`${docId}:${exp}:${disposition}`)
    .digest("hex");
}

function verifyLocalDocToken(docId, exp, disposition, token) {
  if (!token || !exp || Date.now() > Number(exp)) return false;
  const expected = signLocalDocToken(docId, exp, disposition);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(token), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function resolveLocalPath(storagePath) {
  const full = path.resolve(PRIVATE_UPLOAD_ROOT, storagePath);
  if (!full.startsWith(PRIVATE_UPLOAD_ROOT)) {
    throw new Error("Invalid document path");
  }
  return full;
}

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, JPG, JPEG, and PNG files are allowed."));
    }
  },
});

// Serve locally stored private document ONLY with valid short-lived HMAC signed token
router.get("/:id/file", async (req, res) => {
  try {
    const { id } = req.params;
    const { token, exp, download } = req.query;
    const disposition = download === "true" ? "attachment" : "inline";

    if (!verifyLocalDocToken(id, exp, disposition, token)) {
      res.status(403).json({ error: "Secure document link expired or invalid." });
      return;
    }

    const snap = await db.collection("applicantDocuments").doc(id).get();
    if (!snap.exists) {
      res.status(404).json({ error: "Document not found." });
      return;
    }

    const docData = snap.data();
    const localPath = resolveLocalPath(docData.storagePath);
    if (!fs.existsSync(localPath)) {
      res.status(404).json({ error: "Document file missing from private storage." });
      return;
    }

    res.setHeader("Content-Type", docData.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${docData.fileName.replace(/"/g, "")}"`
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.removeHeader("X-Frame-Options");
    fs.createReadStream(localPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to stream document." });
  }
});

// All other document endpoints require authenticated internal employee
router.use(authenticate);

// List documents
router.get("/", requirePermission("documents:read"), async (req, res) => {
  const applicantId = String(req.query.applicantId || "").trim();
  const category = String(req.query.category || "").trim();
  const includeHistory = req.query.includeHistory === "true";

  let query = db.collection("applicantDocuments");
  if (applicantId) query = query.where("applicantId", "==", applicantId);
  if (!includeHistory) query = query.where("isLatest", "==", true);

  const snap = await query.get();
  let documents = snap.docs.map((d) => d.data());
  if (category) {
    documents = documents.filter((d) => d.category === category);
  }
  documents.sort((a, b) =>
    String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || ""))
  );

  res.json({
    documents,
    categories: DOCUMENT_CATEGORIES,
    requiredCategories: REQUIRED_DOCUMENT_CATEGORIES,
  });
});

// Upload one or multiple documents (uses secure private local storage by default, or Firebase Storage if USE_FIREBASE_STORAGE=true)
router.post(
  "/upload",
  requirePermission("documents:upload"),
  upload.fields([
    { name: "files", maxCount: 15 },
    { name: "file", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const files = [
        ...((req.files && req.files.files) || []),
        ...((req.files && req.files.file) || []),
      ];
      if (files.length === 0) {
        res.status(400).json({ error: "At least one file is required (PDF, JPG, JPEG, PNG)." });
        return;
      }

      const { applicantId, category, issueDate, expiryDate, notes, replaceExisting } = req.body || {};
      if (!applicantId || !category) {
        res.status(400).json({ error: "applicantId and category are required." });
        return;
      }

      const appSnap = await db.collection("applicants").doc(applicantId).get();
      if (!appSnap.exists) {
        res.status(404).json({ error: "Applicant not found." });
        return;
      }
      const applicant = appSnap.data();

      const existingSnap = await db
        .collection("applicantDocuments")
        .where("applicantId", "==", applicantId)
        .where("category", "==", category)
        .get();

      let maxVersion = 0;
      const batch = db.batch();
      const shouldReplace = replaceExisting === "true";
      existingSnap.docs.forEach((d) => {
        const v = Number(d.data().version || 1);
        if (v > maxVersion) maxVersion = v;
        if (shouldReplace && d.data().isLatest) {
          batch.update(d.ref, { isLatest: false });
        }
      });

      const safeCat = String(category)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_");
      const now = new Date().toISOString();
      const createdRecords = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const nextVersion = maxVersion + i + 1;
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `private/applicants/${applicantId}/${safeCat}/v${nextVersion}_${uuidv4()}_${safeName}`;

        let storageProvider = "local_private";
        if (process.env.USE_FIREBASE_STORAGE === "true") {
          try {
            const bucket = storage.bucket();
            const gcsFile = bucket.file(storagePath);
            await gcsFile.save(file.buffer, {
              metadata: {
                contentType: file.mimetype,
                metadata: {
                  applicantId,
                  category,
                  uploadedBy: req.employee.uid,
                },
              },
              resumable: false,
            });
            storageProvider = "firebase";
          } catch (storageErr) {
            storageProvider = "local_private";
            const localPath = resolveLocalPath(storagePath);
            fs.mkdirSync(path.dirname(localPath), { recursive: true });
            fs.writeFileSync(localPath, file.buffer);
            console.warn(
              "[Documents] Firebase Storage failed; saved to private_uploads:",
              storageErr?.message || storageErr
            );
          }
        } else {
          const localPath = resolveLocalPath(storagePath);
          fs.mkdirSync(path.dirname(localPath), { recursive: true });
          fs.writeFileSync(localPath, file.buffer);
        }

        const docRef = db.collection("applicantDocuments").doc();
        const record = {
          id: docRef.id,
          applicantId,
          applicantName: applicant.personal?.fullName || "",
          applicantRef: applicant.referenceNumber || "",
          category,
          fileName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storagePath,
          storageProvider,
          version: nextVersion,
          isLatest: true,
          issueDate: issueDate || "",
          expiryDate: expiryDate || "",
          notes: notes || "",
          uploadedBy: req.employee.uid,
          uploadedByName: req.employee.fullName,
          uploadedAt: now,
        };
        batch.set(docRef, record);
        createdRecords.push(record);
      }

      await batch.commit();

      await writeAuditLog({
        employee: req.employee,
        action: shouldReplace ? "document.replaced" : "document.uploaded",
        entityType: "applicant",
        entityId: applicantId,
        entityLabel: `${applicant.personal?.fullName} (${applicant.referenceNumber})`,
        details: {
          category,
          filesCount: createdRecords.length,
          fileNames: createdRecords.map((r) => r.fileName),
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        document: createdRecords[0],
        documents: createdRecords,
        uploadedCount: createdRecords.length,
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Document upload failed." });
    }
  }
);

// Generate short-lived signed URL for secure private preview/download
router.get("/:id/signed-url", requirePermission("documents:read"), async (req, res) => {
  const { id } = req.params;
  const disposition = req.query.download === "true" ? "attachment" : "inline";
  const snap = await db.collection("applicantDocuments").doc(id).get();
  if (!snap.exists) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  const docData = snap.data();

  try {
    let url;
    if (docData.storageProvider === "local_private") {
      const exp = Date.now() + 15 * 60 * 1000;
      const token = signLocalDocToken(id, exp, disposition);
      const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
      const host = req.get("host");
      url = `${protocol}://${host}/api/documents/${id}/file?token=${token}&exp=${exp}&download=${
        disposition === "attachment" ? "true" : "false"
      }`;
    } else {
      const bucket = storage.bucket();
      const file = bucket.file(docData.storagePath);
      const [signed] = await file.getSignedUrl({
        action: "read",
        expires: Date.now() + 15 * 60 * 1000,
        responseDisposition: `${disposition}; filename="${docData.fileName}"`,
      });
      url = signed;
    }

    await writeAuditLog({
      employee: req.employee,
      action: disposition === "attachment" ? "document.downloaded" : "document.previewed",
      entityType: "applicant",
      entityId: docData.applicantId,
      entityLabel: `${docData.applicantName} (${docData.applicantRef})`,
      details: { documentId: id, category: docData.category, fileName: docData.fileName },
      ipAddress: req.ip,
    });

    res.json({
      url,
      expiresInSeconds: 900,
      mimeType: docData.mimeType,
      fileName: docData.fileName,
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to generate secure access URL." });
  }
});

// Delete document
router.delete("/:id", requirePermission("documents:delete"), async (req, res) => {
  const { id } = req.params;
  const docRef = db.collection("applicantDocuments").doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  const docData = snap.data();

  try {
    if (docData.storageProvider === "local_private") {
      const localPath = resolveLocalPath(docData.storagePath);
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    } else {
      await storage.bucket().file(docData.storagePath).delete({ ignoreNotFound: true });
    }
  } catch {
    // Continue removing metadata even if blob was already removed
  }

  await docRef.delete();

  if (docData.isLatest) {
    const prevSnap = await db
      .collection("applicantDocuments")
      .where("applicantId", "==", docData.applicantId)
      .where("category", "==", docData.category)
      .get();
    const prev = prevSnap.docs
      .map((d) => ({ ref: d.ref, version: Number(d.data().version || 0) }))
      .sort((a, b) => b.version - a.version)[0];
    if (prev) {
      await prev.ref.update({ isLatest: true });
    }
  }

  await writeAuditLog({
    employee: req.employee,
    action: "document.deleted",
    entityType: "applicant",
    entityId: docData.applicantId,
    entityLabel: `${docData.applicantName} (${docData.applicantRef})`,
    details: {
      category: docData.category,
      fileName: docData.fileName,
      version: docData.version,
    },
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

Object.defineProperty(exports, "__esModule", { value: true });
exports.default = router;
module.exports = router;
module.exports.default = router;
