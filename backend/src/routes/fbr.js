"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// List all FBR records + configurable eligibility rules
router.get('/', (0, rbac_1.requirePermission)('fbr:read'), async (req, res) => {
    const status = String(req.query.status || '').trim();
    const [fbrSnap, rulesSnap] = await Promise.all([
        firebase_1.db.collection('familyBackgroundReports').get(),
        firebase_1.db.collection('systemSettings').doc('fbrRules').get(),
    ]);
    let records = fbrSnap.docs.map((d) => d.data());
    if (status) {
        records = records.filter((r) => r.verificationStatus === status);
    }
    records.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    const rules = rulesSnap.exists
        ? rulesSnap.data()
        : {
            description: 'Configurable FBR eligibility rules aligned with current SLBFE guidelines. FBR is never assumed for every applicant and always requires authorized officer verification.',
            appliesToFemaleDomesticWorkers: true,
            minimumChildAgeYears: 2,
            requiresChildCarePlanUnderAge: 5,
            requireAuthorizedVerification: true,
        };
    res.json({ records, rules });
});
// Create or update FBR record for an applicant (never auto-approves!)
router.post('/', (0, rbac_1.requirePermission)('fbr:write'), async (req, res) => {
    const { applicantId, isApplicable, eligibilityNotes, familyMemberDetails, childrenCount, youngestChildAge, childCarePlan, guardianName, guardianRelationship, submissionDate, referenceNumber, reportReceivedDate, officerResponsibleId, officerResponsibleName, } = req.body || {};
    if (!applicantId) {
        res.status(400).json({ error: 'applicantId is required' });
        return;
    }
    const appSnap = await firebase_1.db.collection('applicants').doc(applicantId).get();
    if (!appSnap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const applicant = appSnap.data();
    const existingSnap = await firebase_1.db
        .collection('familyBackgroundReports')
        .where('applicantId', '==', applicantId)
        .limit(1)
        .get();
    const now = new Date().toISOString();
    const docRef = existingSnap.empty
        ? firebase_1.db.collection('familyBackgroundReports').doc()
        : existingSnap.docs[0].ref;
    const prev = existingSnap.empty ? null : existingSnap.docs[0].data();
    // Never automatically mark as approved on create/update
    const nextStatus = isApplicable === false
        ? 'not_applicable'
        : prev?.verificationStatus === 'verified_approved'
            ? 'verified_approved'
            : submissionDate
                ? 'submitted'
                : 'pending';
    const record = {
        id: docRef.id,
        applicantId,
        applicantName: applicant.personal?.fullName || '',
        applicantRef: applicant.referenceNumber || '',
        destinationCountry: applicant.employment?.destinationCountry || '',
        isApplicable: Boolean(isApplicable),
        eligibilityNotes: eligibilityNotes || '',
        familyMemberDetails: familyMemberDetails || '',
        childrenCount: Number(childrenCount || 0),
        youngestChildAge: youngestChildAge !== undefined && youngestChildAge !== '' ? Number(youngestChildAge) : null,
        childCarePlan: childCarePlan || '',
        guardianName: guardianName || '',
        guardianRelationship: guardianRelationship || '',
        submissionDate: submissionDate || '',
        referenceNumber: referenceNumber || '',
        reportReceivedDate: reportReceivedDate || '',
        verificationStatus: nextStatus,
        verifiedBy: prev?.verifiedBy || null,
        verifiedByName: prev?.verifiedByName || null,
        verifiedAt: prev?.verifiedAt || null,
        verificationNotes: prev?.verificationNotes || '',
        officerResponsibleId: officerResponsibleId || req.employee.uid,
        officerResponsibleName: officerResponsibleName || req.employee.fullName,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
    };
    await docRef.set(record, { merge: true });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: existingSnap.empty ? 'fbr.created' : 'fbr.updated',
        entityType: 'applicant',
        entityId: applicantId,
        entityLabel: `${applicant.personal?.fullName} (${applicant.referenceNumber})`,
        details: { isApplicable: record.isApplicable, status: record.verificationStatus },
        ipAddress: req.ip,
    });
    res.status(existingSnap.empty ? 201 : 200).json({ fbr: record });
});
// Explicit authorized FBR verification (requires fbr:verify permission)
router.post('/:id/verify', (0, rbac_1.requirePermission)('fbr:verify'), async (req, res) => {
    const { id } = req.params;
    const { verificationStatus, verificationNotes } = req.body || {};
    const allowed = ['verified_approved', 'rejected', 'requires_revision', 'pending'];
    if (!allowed.includes(verificationStatus)) {
        res.status(400).json({ error: `Invalid verificationStatus. Allowed: ${allowed.join(', ')}` });
        return;
    }
    const ref = firebase_1.db.collection('familyBackgroundReports').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'FBR record not found' });
        return;
    }
    const existing = snap.data();
    const now = new Date().toISOString();
    await ref.update({
        verificationStatus,
        verificationNotes: verificationNotes || '',
        verifiedBy: req.employee.uid,
        verifiedByName: req.employee.fullName,
        verifiedAt: now,
        updatedAt: now,
    });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'fbr.verified',
        entityType: 'applicant',
        entityId: existing.applicantId,
        entityLabel: `${existing.applicantName} (${existing.applicantRef})`,
        details: { verificationStatus, verificationNotes },
        ipAddress: req.ip,
    });
    const updated = (await ref.get()).data();
    res.json({ fbr: updated });
});
// Update configurable FBR eligibility rules
router.put('/rules', (0, rbac_1.requirePermission)('settings:manage'), async (req, res) => {
    const payload = {
        ...req.body,
        requireAuthorizedVerification: true, // Always enforced
        updatedAt: new Date().toISOString(),
        updatedBy: req.employee.uid,
    };
    await firebase_1.db.collection('systemSettings').doc('fbrRules').set(payload, { merge: true });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'fbr.rules_updated',
        entityType: 'settings',
        entityId: 'fbrRules',
        ipAddress: req.ip,
    });
    res.json({ rules: payload });
});
exports.default = router;
