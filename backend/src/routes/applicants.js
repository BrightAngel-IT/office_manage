"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const auditService_1 = require("../services/auditService");
const referenceService_1 = require("../services/referenceService");
const exportService_1 = require("../services/exportService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const applicantSchema = zod_1.z.object({
    personal: zod_1.z.object({
        fullName: zod_1.z.string().min(2),
        nicNumber: zod_1.z.string().min(5),
        dateOfBirth: zod_1.z.string().min(4),
        gender: zod_1.z.enum(['male', 'female', 'other']),
        nationality: zod_1.z.string().default('Sri Lankan'),
        maritalStatus: zod_1.z.enum(['single', 'married', 'divorced', 'widowed']).default('single'),
    }),
    contact: zod_1.z.object({
        primaryPhone: zod_1.z.string().min(7),
        whatsappNumber: zod_1.z.string().optional(),
        email: zod_1.z.string().email().optional().or(zod_1.z.literal('')),
        permanentAddress: zod_1.z.string().min(3),
        district: zod_1.z.string().min(2),
    }),
    passport: zod_1.z.object({
        number: zod_1.z.string().min(4),
        issueDate: zod_1.z.string().optional(),
        expiryDate: zod_1.z.string().optional(),
        issuingAuthority: zod_1.z.string().optional(),
    }),
    educationExperience: zod_1.z
        .object({
        educationalQualifications: zod_1.z.string().optional(),
        professionalQualifications: zod_1.z.string().optional(),
        previousEmployment: zod_1.z.string().optional(),
        workExperienceYears: zod_1.z.coerce.number().min(0).optional(),
        skills: zod_1.z.array(zod_1.z.string()).optional(),
        languages: zod_1.z.array(zod_1.z.string()).optional(),
    })
        .optional(),
    employment: zod_1.z.object({
        destinationCountry: zod_1.z.string().min(2),
        jobCategory: zod_1.z.string().min(2),
        employerId: zod_1.z.string().optional(),
        employerName: zod_1.z.string().optional(),
        jobOrderId: zod_1.z.string().optional(),
        jobOrderNumber: zod_1.z.string().optional(),
        expectedSalary: zod_1.z.coerce.number().min(0).optional(),
        salaryCurrency: zod_1.z.string().optional(),
        contractPeriodMonths: zod_1.z.coerce.number().min(1).optional(),
        assignedOfficerId: zod_1.z.string().optional(),
        assignedOfficerName: zod_1.z.string().optional(),
    }),
    financial: zod_1.z
        .object({
        approvedMaxCharge: zod_1.z.coerce.number().min(0).default(0),
        totalPayable: zod_1.z.coerce.number().min(0).default(0),
        currency: zod_1.z.string().default('LKR'),
        feeSourceNote: zod_1.z.string().optional(),
    })
        .optional(),
    internalNotes: zod_1.z.string().optional(),
});
// Check duplicate applicant by NIC or Passport
router.get('/check-duplicate', (0, rbac_1.requirePermission)('applicants:read'), async (req, res) => {
    const nic = String(req.query.nic || '').trim().toUpperCase();
    const passport = String(req.query.passport || '').trim().toUpperCase();
    const excludeId = String(req.query.excludeId || '').trim();
    const duplicates = [];
    if (nic) {
        const snap = await firebase_1.db.collection('applicants').where('personal.nicNumber', '==', nic).get();
        snap.docs.forEach((d) => {
            if (d.id !== excludeId) {
                const data = d.data();
                duplicates.push({
                    id: d.id,
                    referenceNumber: data.referenceNumber,
                    fullName: data.personal.fullName,
                    matchedOn: 'NIC Number',
                });
            }
        });
    }
    if (passport) {
        const snap = await firebase_1.db.collection('applicants').where('passport.number', '==', passport).get();
        snap.docs.forEach((d) => {
            if (d.id !== excludeId && !duplicates.some((x) => x.id === d.id)) {
                const data = d.data();
                duplicates.push({
                    id: d.id,
                    referenceNumber: data.referenceNumber,
                    fullName: data.personal.fullName,
                    matchedOn: 'Passport Number',
                });
            }
        });
    }
    res.json({ isDuplicate: duplicates.length > 0, duplicates });
});
// List applicants with search, filters, and pagination
router.get('/', (0, rbac_1.requirePermission)('applicants:read'), async (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const country = String(req.query.country || '').trim();
    const stage = String(req.query.stage || '').trim();
    const officerId = String(req.query.officerId || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();
    const includeArchived = req.query.includeArchived === 'true';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const archivedOnly = req.query.archivedOnly === 'true';
    let query = firebase_1.db.collection('applicants');
    if (archivedOnly) {
        query = query.where('isArchived', '==', true);
    }
    else if (!includeArchived) {
        query = query.where('isArchived', '==', false);
    }
    const snap = await query.get();
    let items = snap.docs.map((d) => d.data());
    if (country) {
        items = items.filter((a) => a.employment?.destinationCountry === country);
    }
    if (stage) {
        items = items.filter((a) => a.currentStage === stage);
    }
    if (officerId) {
        items = items.filter((a) => a.employment?.assignedOfficerId === officerId || a.assignedEmployeeId === officerId);
    }
    if (dateFrom) {
        items = items.filter((a) => (a.createdAt || '') >= dateFrom);
    }
    if (dateTo) {
        items = items.filter((a) => (a.createdAt || '').slice(0, 10) <= dateTo);
    }
    if (search) {
        items = items.filter((a) => {
            const hay = [
                a.referenceNumber,
                a.personal?.fullName,
                a.personal?.nicNumber,
                a.passport?.number,
                a.contact?.primaryPhone,
                a.contact?.whatsappNumber,
                a.employment?.destinationCountry,
                a.employment?.jobCategory,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(search);
        });
    }
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const total = items.length;
    const start = (page - 1) * limit;
    const paginated = items.slice(start, start + limit);
    res.json({
        applicants: paginated,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit) || 1,
        },
    });
});
// Export applicants to Excel or PDF
router.get('/export/:format', (0, rbac_1.requirePermission)('applicants:export'), async (req, res) => {
    const format = req.params.format;
    const snap = await firebase_1.db.collection('applicants').where('isArchived', '==', false).get();
    const applicants = snap.docs
        .map((d) => d.data())
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const columns = [
        { header: 'Reference No', key: 'ref', width: 20 },
        { header: 'Full Name', key: 'fullName', width: 26 },
        { header: 'NIC', key: 'nic', width: 16 },
        { header: 'Passport', key: 'passport', width: 16 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'Country', key: 'country', width: 18 },
        { header: 'Job Category', key: 'category', width: 20 },
        { header: 'Stage', key: 'stage', width: 22 },
        { header: 'Paid', key: 'paid', width: 14 },
        { header: 'Balance', key: 'balance', width: 14 },
        { header: 'Registered', key: 'registered', width: 16 },
    ];
    const rows = applicants.map((a) => ({
        ref: a.referenceNumber,
        fullName: a.personal.fullName,
        nic: a.personal.nicNumber,
        passport: a.passport.number,
        phone: a.contact.primaryPhone,
        country: a.employment.destinationCountry,
        category: a.employment.jobCategory,
        stage: a.currentStage,
        paid: `${a.financial?.currency || 'LKR'} ${(a.financial?.amountPaid || 0).toLocaleString()}`,
        balance: `${a.financial?.currency || 'LKR'} ${(a.financial?.outstandingBalance || 0).toLocaleString()}`,
        registered: a.createdAt.slice(0, 10),
    }));
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: `applicants.exported_${format}`,
        entityType: 'applicant',
        entityId: 'bulk',
        entityLabel: `${rows.length} applicants`,
        ipAddress: req.ip,
    });
    if (format === 'excel') {
        await (0, exportService_1.sendExcelReport)(res, `FEMS-Applicants-${Date.now()}.xlsx`, 'Applicants', columns, rows);
        return;
    }
    if (format === 'pdf') {
        (0, exportService_1.sendPdfTableReport)(res, `FEMS-Applicants-${Date.now()}.pdf`, 'Registered Applicants Report', `Total Active Applicants: ${rows.length}`, columns, rows);
        return;
    }
    res.status(400).json({ error: 'Unsupported export format. Use excel or pdf.' });
});
// Create applicant
router.post('/', (0, rbac_1.requirePermission)('applicants:create'), async (req, res) => {
    const parsed = applicantSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
    }
    const data = parsed.data;
    const nicUpper = data.personal.nicNumber.trim().toUpperCase();
    const passportUpper = data.passport.number.trim().toUpperCase();
    // Duplicate check unless explicitly overridden by manager/admin
    if (!req.body.allowDuplicate) {
        const [nicDup, passDup] = await Promise.all([
            firebase_1.db.collection('applicants').where('personal.nicNumber', '==', nicUpper).limit(1).get(),
            firebase_1.db.collection('applicants').where('passport.number', '==', passportUpper).limit(1).get(),
        ]);
        if (!nicDup.empty || !passDup.empty) {
            const existing = (!nicDup.empty ? nicDup.docs[0] : passDup.docs[0]).data();
            res.status(409).json({
                error: `Duplicate applicant detected: ${existing.personal.fullName} (${existing.referenceNumber}) already has this NIC or Passport number.`,
                existingApplicant: {
                    id: existing.id,
                    referenceNumber: existing.referenceNumber,
                    fullName: existing.personal.fullName,
                },
            });
            return;
        }
    }
    const referenceNumber = await (0, referenceService_1.generateNextSequence)('applicant');
    const docRef = firebase_1.db.collection('applicants').doc();
    const now = new Date().toISOString();
    let approvedMaxCharge = data.financial?.approvedMaxCharge || 0;
    let feeSourceNote = data.financial?.feeSourceNote || '';
    // If linked to a job order, pull approved recruitment fee limit if not explicitly set
    if (data.employment.jobOrderId) {
        const joSnap = await firebase_1.db.collection('jobOrders').doc(data.employment.jobOrderId).get();
        if (joSnap.exists) {
            const jo = joSnap.data();
            if (!approvedMaxCharge && jo.approvedFeeLimit) {
                approvedMaxCharge = Number(jo.approvedFeeLimit);
                feeSourceNote = `Job Order ${jo.jobOrderNumber} approved SLBFE limit`;
            }
        }
    }
    const totalPayable = data.financial?.totalPayable ?? approvedMaxCharge;
    const record = {
        id: docRef.id,
        referenceNumber,
        personal: {
            ...data.personal,
            nicNumber: nicUpper,
        },
        contact: data.contact,
        passport: {
            ...data.passport,
            number: passportUpper,
        },
        educationExperience: data.educationExperience || {},
        employment: {
            ...data.employment,
            assignedOfficerId: data.employment.assignedOfficerId || req.employee.uid,
            assignedOfficerName: data.employment.assignedOfficerName || req.employee.fullName,
        },
        financial: {
            approvedMaxCharge,
            totalPayable,
            amountPaid: 0,
            outstandingBalance: totalPayable,
            currency: data.financial?.currency || 'LKR',
            feeSourceNote,
        },
        currentStage: 'new_applicant',
        currentStageUpdatedAt: now,
        assignedEmployeeId: data.employment.assignedOfficerId || req.employee.uid,
        assignedEmployeeName: data.employment.assignedOfficerName || req.employee.fullName,
        internalNotes: data.internalNotes || '',
        isArchived: false,
        searchKeywords: (0, referenceService_1.buildSearchKeywords)([
            referenceNumber,
            data.personal.fullName,
            nicUpper,
            passportUpper,
            data.contact.primaryPhone,
            data.contact.whatsappNumber,
            data.employment.destinationCountry,
            data.employment.jobCategory,
        ]),
        createdAt: now,
        updatedAt: now,
        createdBy: req.employee.uid,
        updatedBy: req.employee.uid,
    };
    await docRef.set(record);
    // If linked to a Job Order, also record jobApplications assignment so vacancy count updates automatically
    if (record.employment.jobOrderId) {
        const linkRef = firebase_1.db.collection('jobApplications').doc(`${record.employment.jobOrderId}_${docRef.id}`);
        await linkRef.set({
            id: linkRef.id,
            jobOrderId: record.employment.jobOrderId,
            jobOrderNumber: record.employment.jobOrderNumber || '',
            applicantId: docRef.id,
            applicantRef: referenceNumber,
            applicantName: record.personal.fullName,
            status: 'assigned',
            assignedBy: req.employee.uid,
            assignedAt: now,
        });
    }
    // Record initial applicationHistory entry
    const histRef = firebase_1.db.collection('applicationHistory').doc();
    await histRef.set({
        id: histRef.id,
        applicantId: docRef.id,
        applicantRef: referenceNumber,
        fromStage: null,
        toStage: 'new_applicant',
        comment: 'Applicant registered in FEMS',
        changedBy: req.employee.uid,
        changedByName: req.employee.fullName,
        changedAt: now,
    });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'applicant.created',
        entityType: 'applicant',
        entityId: docRef.id,
        entityLabel: `${record.personal.fullName} (${referenceNumber})`,
        details: { destinationCountry: record.employment.destinationCountry, jobCategory: record.employment.jobCategory },
        ipAddress: req.ip,
    });
    res.status(201).json({ applicant: record });
});
// Get full applicant profile (all 10 tabs data)
router.get('/:id', (0, rbac_1.requirePermission)('applicants:read'), async (req, res) => {
    const { id } = req.params;
    const appSnap = await firebase_1.db.collection('applicants').doc(id).get();
    if (!appSnap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const [familySnap, docsSnap, historySnap, paymentsSnap, adjustmentsSnap, medicalSnap, policeSnap, fbrSnap, auditSnap] = await Promise.all([
        firebase_1.db.collection('applicantFamilyMembers').where('applicantId', '==', id).get(),
        firebase_1.db.collection('applicantDocuments').where('applicantId', '==', id).get(),
        firebase_1.db.collection('applicationHistory').where('applicantId', '==', id).get(),
        firebase_1.db.collection('payments').where('applicantId', '==', id).get(),
        firebase_1.db.collection('paymentAdjustments').where('applicantId', '==', id).get(),
        firebase_1.db.collection('medicalRecords').where('applicantId', '==', id).get(),
        firebase_1.db.collection('policeClearanceRecords').where('applicantId', '==', id).get(),
        firebase_1.db.collection('familyBackgroundReports').where('applicantId', '==', id).limit(1).get(),
        firebase_1.db.collection('auditLogs').where('entityId', '==', id).limit(50).get(),
    ]);
    res.json({
        applicant: appSnap.data(),
        familyMembers: familySnap.docs.map((d) => d.data()),
        documents: docsSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || ''))),
        stageHistory: historySnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.changedAt || '').localeCompare(String(a.changedAt || ''))),
        payments: paymentsSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.paymentDate || '').localeCompare(String(a.paymentDate || ''))),
        paymentAdjustments: adjustmentsSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
        medicalRecords: medicalSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
        policeRecords: policeSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
        fbr: fbrSnap.empty ? null : fbrSnap.docs[0].data(),
        activityHistory: auditSnap.docs
            .map((d) => d.data())
            .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))),
    });
});
// Update applicant
router.patch('/:id', (0, rbac_1.requirePermission)('applicants:update'), async (req, res) => {
    const { id } = req.params;
    const docRef = firebase_1.db.collection('applicants').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const existing = snap.data();
    const now = new Date().toISOString();
    const body = req.body || {};
    const updated = {
        ...existing,
        personal: body.personal
            ? {
                ...existing.personal,
                ...body.personal,
                nicNumber: (body.personal.nicNumber || existing.personal.nicNumber).trim().toUpperCase(),
            }
            : existing.personal,
        contact: body.contact ? { ...existing.contact, ...body.contact } : existing.contact,
        passport: body.passport
            ? {
                ...existing.passport,
                ...body.passport,
                number: (body.passport.number || existing.passport.number).trim().toUpperCase(),
            }
            : existing.passport,
        educationExperience: body.educationExperience
            ? { ...existing.educationExperience, ...body.educationExperience }
            : existing.educationExperience,
        employment: body.employment ? { ...existing.employment, ...body.employment } : existing.employment,
        internalNotes: body.internalNotes !== undefined ? body.internalNotes : existing.internalNotes,
        updatedAt: now,
        updatedBy: req.employee.uid,
    };
    updated.searchKeywords = (0, referenceService_1.buildSearchKeywords)([
        updated.referenceNumber,
        updated.personal.fullName,
        updated.personal.nicNumber,
        updated.passport.number,
        updated.contact.primaryPhone,
        updated.contact.whatsappNumber,
        updated.employment.destinationCountry,
        updated.employment.jobCategory,
    ]);
    await docRef.set(updated);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'applicant.updated',
        entityType: 'applicant',
        entityId: id,
        entityLabel: `${updated.personal.fullName} (${updated.referenceNumber})`,
        details: { updatedSections: Object.keys(body) },
        ipAddress: req.ip,
    });
    res.json({ applicant: updated });
});
// Archive / withdraw applicant with mandatory reason (soft delete — full record preserved)
router.delete('/:id', (0, rbac_1.requirePermission)('applicants:delete'), async (req, res) => {
    const { id } = req.params;
    const reason = String(req.body?.reason || req.query?.reason || '').trim();
    if (reason.length < 3) {
        res.status(400).json({ error: 'Please provide a reason (at least 3 characters) before archiving/removing this applicant.' });
        return;
    }
    const docRef = firebase_1.db.collection('applicants').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const existing = snap.data();
    const now = new Date().toISOString();
    await docRef.update({
        isArchived: true,
        currentStage: 'rejected_cancelled',
        currentStageUpdatedAt: now,
        archiveReason: reason,
        archivedAt: now,
        archivedBy: req.employee.uid,
        archivedByName: req.employee.fullName,
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    // Free up job order vacancy if applicant was assigned to a job order
    if (existing.employment?.jobOrderId) {
        const linkRef = firebase_1.db.collection('jobApplications').doc(`${existing.employment.jobOrderId}_${id}`);
        const linkSnap = await linkRef.get();
        if (linkSnap.exists) {
            await linkRef.update({ status: 'removed', removedAt: now, removeReason: reason });
        }
    }
    // Log to applicationHistory
    const histRef = firebase_1.db.collection('applicationHistory').doc();
    await histRef.set({
        id: histRef.id,
        applicantId: id,
        applicantRef: existing.referenceNumber,
        fromStage: existing.currentStage,
        toStage: 'rejected_cancelled',
        comment: `Archived / Withdrawn: ${reason}`,
        changedBy: req.employee.uid,
        changedByName: req.employee.fullName,
        changedAt: now,
    });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'applicant.archived',
        entityType: 'applicant',
        entityId: id,
        entityLabel: `${existing.personal.fullName} (${existing.referenceNumber})`,
        details: {
            reason,
            previousStage: existing.currentStage,
            destinationCountry: existing.employment?.destinationCountry || '',
        },
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
// Restore archived applicant
router.post('/:id/restore', (0, rbac_1.requirePermission)('applicants:delete'), async (req, res) => {
    const { id } = req.params;
    const docRef = firebase_1.db.collection('applicants').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const existing = snap.data();
    const now = new Date().toISOString();
    await docRef.update({ isArchived: false, updatedAt: now, updatedBy: req.employee.uid });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'applicant.restored',
        entityType: 'applicant',
        entityId: id,
        entityLabel: `${existing.personal.fullName} (${existing.referenceNumber})`,
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
// Update applicant stage (workflow progression)
router.post('/:id/stage', (0, rbac_1.requirePermission)('workflow:update'), async (req, res) => {
    const { id } = req.params;
    const { toStage, comment } = req.body || {};
    if (!toStage || typeof toStage !== 'string') {
        res.status(400).json({ error: 'toStage is required' });
        return;
    }
    const docRef = firebase_1.db.collection('applicants').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const existing = snap.data();
    const now = new Date().toISOString();
    await docRef.update({
        currentStage: toStage,
        currentStageUpdatedAt: now,
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    const histRef = firebase_1.db.collection('applicationHistory').doc();
    const entry = {
        id: histRef.id,
        applicantId: id,
        applicantRef: existing.referenceNumber,
        fromStage: existing.currentStage,
        toStage,
        comment: comment || '',
        changedBy: req.employee.uid,
        changedByName: req.employee.fullName,
        changedAt: now,
    };
    await histRef.set(entry);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'applicant.stage_changed',
        entityType: 'applicant',
        entityId: id,
        entityLabel: `${existing.personal.fullName} (${existing.referenceNumber})`,
        details: { fromStage: existing.currentStage, toStage, comment },
        ipAddress: req.ip,
    });
    res.json({ historyEntry: entry, currentStage: toStage });
});
// Family members sub-resource
router.post('/:id/family', (0, rbac_1.requirePermission)('applicants:update'), async (req, res) => {
    const { id } = req.params;
    const { relationship, fullName, nicNumber, dateOfBirth, phone, occupation, address, isEmergencyContact, notes } = req.body || {};
    if (!relationship || !fullName) {
        res.status(400).json({ error: 'relationship and fullName are required' });
        return;
    }
    const ref = firebase_1.db.collection('applicantFamilyMembers').doc();
    const now = new Date().toISOString();
    const member = {
        id: ref.id,
        applicantId: id,
        relationship,
        fullName,
        nicNumber: nicNumber || '',
        dateOfBirth: dateOfBirth || '',
        phone: phone || '',
        occupation: occupation || '',
        address: address || '',
        isEmergencyContact: Boolean(isEmergencyContact),
        notes: notes || '',
        createdAt: now,
        createdBy: req.employee.uid,
    };
    await ref.set(member);
    res.status(201).json({ familyMember: member });
});
router.delete('/:id/family/:memberId', (0, rbac_1.requirePermission)('applicants:update'), async (req, res) => {
    await firebase_1.db.collection('applicantFamilyMembers').doc(req.params.memberId).delete();
    res.json({ ok: true });
});
// Medical records sub-resource
router.post('/:id/medical', (0, rbac_1.requirePermission)('applicants:update'), async (req, res) => {
    const { id } = req.params;
    const { medicalCenter, gamcaSlipNumber, testDate, result, expiryDate, notes } = req.body || {};
    if (!medicalCenter || !testDate) {
        res.status(400).json({ error: 'medicalCenter and testDate are required' });
        return;
    }
    const ref = firebase_1.db.collection('medicalRecords').doc();
    const now = new Date().toISOString();
    const record = {
        id: ref.id,
        applicantId: id,
        medicalCenter,
        gamcaSlipNumber: gamcaSlipNumber || '',
        testDate,
        result: result || 'pending',
        expiryDate: expiryDate || '',
        notes: notes || '',
        recordedBy: req.employee.uid,
        recordedByName: req.employee.fullName,
        createdAt: now,
    };
    await ref.set(record);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'medical.recorded',
        entityType: 'applicant',
        entityId: id,
        details: { medicalCenter, result: record.result },
        ipAddress: req.ip,
    });
    res.status(201).json({ medicalRecord: record });
});
// Police clearance sub-resource
router.post('/:id/police', (0, rbac_1.requirePermission)('applicants:update'), async (req, res) => {
    const { id } = req.params;
    const { policeStation, applicationRef, appliedDate, issuedDate, expiryDate, status, notes } = req.body || {};
    if (!policeStation) {
        res.status(400).json({ error: 'policeStation is required' });
        return;
    }
    const ref = firebase_1.db.collection('policeClearanceRecords').doc();
    const now = new Date().toISOString();
    const record = {
        id: ref.id,
        applicantId: id,
        policeStation,
        applicationRef: applicationRef || '',
        appliedDate: appliedDate || '',
        issuedDate: issuedDate || '',
        expiryDate: expiryDate || '',
        status: status || 'pending',
        notes: notes || '',
        recordedBy: req.employee.uid,
        recordedByName: req.employee.fullName,
        createdAt: now,
    };
    await ref.set(record);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'police_clearance.recorded',
        entityType: 'applicant',
        entityId: id,
        details: { policeStation, status: record.status },
        ipAddress: req.ip,
    });
    res.status(201).json({ policeRecord: record });
});
exports.default = router;
