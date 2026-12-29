"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const uuid_1 = require("uuid");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const permissions_1 = require("../config/permissions");
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const ALLOWED_MIME = new Set([
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
]);
const upload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME.has(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('Only PDF, JPG, JPEG, and PNG files are allowed.'));
        }
    },
});
// List documents (with optional applicantId, category, expiringOnly filters)
router.get('/', (0, rbac_1.requirePermission)('documents:read'), async (req, res) => {
    const applicantId = String(req.query.applicantId || '').trim();
    const category = String(req.query.category || '').trim();
    const includeHistory = req.query.includeHistory === 'true';
    let query = firebase_1.db.collection('applicantDocuments');
    if (applicantId)
        query = query.where('applicantId', '==', applicantId);
    if (!includeHistory)
        query = query.where('isLatest', '==', true);
    const snap = await query.get();
    let documents = snap.docs.map((d) => d.data());
    if (category) {
        documents = documents.filter((d) => d.category === category);
    }
    documents.sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || '')));
    res.json({
        documents,
        categories: permissions_1.DOCUMENT_CATEGORIES,
        requiredCategories: permissions_1.REQUIRED_DOCUMENT_CATEGORIES,
    });
});
// Upload or replace document (creates a new version automatically)
router.post('/upload', (0, rbac_1.requirePermission)('documents:upload'), upload.single('file'), async (req, res) => {
    try {
        const file = req.file;
        if (!file) {
            res.status(400).json({ error: 'File is required (PDF, JPG, JPEG, PNG).' });
            return;
        }
        const { applicantId, category, issueDate, expiryDate, notes } = req.body || {};
        if (!applicantId || !category) {
            res.status(400).json({ error: 'applicantId and category are required.' });
            return;
        }
        const appSnap = await firebase_1.db.collection('applicants').doc(applicantId).get();
        if (!appSnap.exists) {
            res.status(404).json({ error: 'Applicant not found.' });
            return;
        }
        const applicant = appSnap.data();
        // Determine next version for this applicant + category
        const existingSnap = await firebase_1.db
            .collection('applicantDocuments')
            .where('applicantId', '==', applicantId)
            .where('category', '==', category)
            .get();
        let maxVersion = 0;
        const batch = firebase_1.db.batch();
        existingSnap.docs.forEach((d) => {
            const v = Number(d.data().version || 1);
            if (v > maxVersion)
                maxVersion = v;
            if (d.data().isLatest) {
                batch.update(d.ref, { isLatest: false });
            }
        });
        const nextVersion = maxVersion + 1;
        const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        const safeCat = String(category).toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const storagePath = `private/applicants/${applicantId}/${safeCat}/v${nextVersion}_${(0, uuid_1.v4)()}_${safeName}`;
        const bucket = firebase_1.storage.bucket();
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
        const docRef = firebase_1.db.collection('applicantDocuments').doc();
        const now = new Date().toISOString();
        const record = {
            id: docRef.id,
            applicantId,
            applicantName: applicant.personal?.fullName || '',
            applicantRef: applicant.referenceNumber || '',
            category,
            fileName: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            storagePath,
            version: nextVersion,
            isLatest: true,
            issueDate: issueDate || '',
            expiryDate: expiryDate || '',
            notes: notes || '',
            uploadedBy: req.employee.uid,
            uploadedByName: req.employee.fullName,
            uploadedAt: now,
        };
        batch.set(docRef, record);
        await batch.commit();
        await (0, auditService_1.writeAuditLog)({
            employee: req.employee,
            action: nextVersion > 1 ? 'document.replaced' : 'document.uploaded',
            entityType: 'applicant',
            entityId: applicantId,
            entityLabel: `${applicant.personal?.fullName} (${applicant.referenceNumber})`,
            details: { category, fileName: file.originalname, version: nextVersion },
            ipAddress: req.ip,
        });
        res.status(201).json({ document: record });
    }
    catch (err) {
        res.status(500).json({ error: err?.message || 'Document upload failed.' });
    }
});
// Generate short-lived signed URL for secure private preview/download
router.get('/:id/signed-url', (0, rbac_1.requirePermission)('documents:read'), async (req, res) => {
    const { id } = req.params;
    const disposition = req.query.download === 'true' ? 'attachment' : 'inline';
    const snap = await firebase_1.db.collection('applicantDocuments').doc(id).get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Document not found.' });
        return;
    }
    const docData = snap.data();
    try {
        const bucket = firebase_1.storage.bucket();
        const file = bucket.file(docData.storagePath);
        const [url] = await file.getSignedUrl({
            action: 'read',
            expires: Date.now() + 15 * 60 * 1000, // 15 minutes
            responseDisposition: `${disposition}; filename="${docData.fileName}"`,
        });
        await (0, auditService_1.writeAuditLog)({
            employee: req.employee,
            action: disposition === 'attachment' ? 'document.downloaded' : 'document.previewed',
            entityType: 'applicant',
            entityId: docData.applicantId,
            entityLabel: `${docData.applicantName} (${docData.applicantRef})`,
            details: { documentId: id, category: docData.category, fileName: docData.fileName },
            ipAddress: req.ip,
        });
        res.json({ url, expiresInSeconds: 900, mimeType: docData.mimeType, fileName: docData.fileName });
    }
    catch (err) {
        res.status(500).json({ error: err?.message || 'Failed to generate secure access URL.' });
    }
});
// Delete document (requires documents:delete permission)
router.delete('/:id', (0, rbac_1.requirePermission)('documents:delete'), async (req, res) => {
    const { id } = req.params;
    const docRef = firebase_1.db.collection('applicantDocuments').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Document not found.' });
        return;
    }
    const docData = snap.data();
    try {
        await firebase_1.storage.bucket().file(docData.storagePath).delete({ ignoreNotFound: true });
    }
    catch {
        // Continue removing metadata even if blob was already removed
    }
    await docRef.delete();
    // If this was latest, promote previous version if one exists
    if (docData.isLatest) {
        const prevSnap = await firebase_1.db
            .collection('applicantDocuments')
            .where('applicantId', '==', docData.applicantId)
            .where('category', '==', docData.category)
            .get();
        const prev = prevSnap.docs
            .map((d) => ({ ref: d.ref, version: Number(d.data().version || 0) }))
            .sort((a, b) => b.version - a.version)[0];
        if (prev) {
            await prev.ref.update({ isLatest: true });
        }
    }
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'document.deleted',
        entityType: 'applicant',
        entityId: docData.applicantId,
        entityLabel: `${docData.applicantName} (${docData.applicantRef})`,
        details: { category: docData.category, fileName: docData.fileName, version: docData.version },
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
exports.default = router;
