"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const auditService_1 = require("../services/auditService");
const referenceService_1 = require("../services/referenceService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// List employers
router.get('/employers', (0, rbac_1.requirePermission)('job_orders:read'), async (_req, res) => {
    const snap = await firebase_1.db.collection('employers').orderBy('createdAt', 'desc').get();
    res.json({ employers: snap.docs.map((d) => d.data()) });
});
// Create employer
router.post('/employers', (0, rbac_1.requirePermission)('job_orders:write'), async (req, res) => {
    const { name, country, contactPerson, phone, email, address, licenseNumber, notes } = req.body || {};
    if (!name || !country) {
        res.status(400).json({ error: 'Employer name and country are required.' });
        return;
    }
    const ref = firebase_1.db.collection('employers').doc();
    const now = new Date().toISOString();
    const employer = {
        id: ref.id,
        name: name.trim(),
        country,
        contactPerson: contactPerson || '',
        phone: phone || '',
        email: email || '',
        address: address || '',
        licenseNumber: licenseNumber || '',
        notes: notes || '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
        createdBy: req.employee.uid,
    };
    await ref.set(employer);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'employer.created',
        entityType: 'employer',
        entityId: ref.id,
        entityLabel: employer.name,
        ipAddress: req.ip,
    });
    res.status(201).json({ employer });
});
// List job orders with live assigned counts
router.get('/', (0, rbac_1.requirePermission)('job_orders:read'), async (req, res) => {
    const country = String(req.query.country || '').trim();
    const status = String(req.query.status || '').trim();
    const [joSnap, appLinksSnap] = await Promise.all([
        firebase_1.db.collection('jobOrders').get(),
        firebase_1.db.collection('jobApplications').get(),
    ]);
    const countsByJo = new Map();
    appLinksSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.status !== 'removed') {
            countsByJo.set(data.jobOrderId, (countsByJo.get(data.jobOrderId) || 0) + 1);
        }
    });
    let jobOrders = joSnap.docs.map((d) => {
        const jo = d.data();
        const filled = countsByJo.get(jo.id) || 0;
        const totalVacancies = Number(jo.vacancies || 0);
        return {
            ...jo,
            filledVacancies: filled,
            availableVacancies: Math.max(0, totalVacancies - filled),
        };
    });
    if (country)
        jobOrders = jobOrders.filter((j) => j.country === country);
    if (status)
        jobOrders = jobOrders.filter((j) => j.status === status);
    jobOrders.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    res.json({ jobOrders });
});
// Create job order
router.post('/', (0, rbac_1.requirePermission)('job_orders:write'), async (req, res) => {
    const { jobOrderNumber, country, employerId, employerName, employerContact, jobCategory, vacancies, salary, currency, contractPeriodMonths, requiredQualifications, requiredExperience, expiryDate, approvedFeeLimit, approvedFeeCurrency, slbfeApprovalRef, status, } = req.body || {};
    if (!country || !employerName || !jobCategory || !vacancies) {
        res.status(400).json({ error: 'country, employerName, jobCategory, and vacancies are required.' });
        return;
    }
    const ref = firebase_1.db.collection('jobOrders').doc();
    const now = new Date().toISOString();
    const code = jobOrderNumber?.trim() || (await (0, referenceService_1.generateNextSequence)('jobOrder'));
    const jobOrder = {
        id: ref.id,
        jobOrderNumber: code,
        country,
        employerId: employerId || '',
        employerName: employerName.trim(),
        employerContact: employerContact || '',
        jobCategory: jobCategory.trim(),
        vacancies: Number(vacancies),
        salary: Number(salary || 0),
        currency: currency || 'USD',
        contractPeriodMonths: Number(contractPeriodMonths || 24),
        requiredQualifications: requiredQualifications || '',
        requiredExperience: requiredExperience || '',
        expiryDate: expiryDate || '',
        approvedFeeLimit: Number(approvedFeeLimit || 0),
        approvedFeeCurrency: approvedFeeCurrency || 'LKR',
        slbfeApprovalRef: slbfeApprovalRef || '',
        status: status || 'open',
        createdAt: now,
        updatedAt: now,
        createdBy: req.employee.uid,
    };
    await ref.set(jobOrder);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'job_order.created',
        entityType: 'job_order',
        entityId: ref.id,
        entityLabel: `${code} (${employerName})`,
        details: { country, jobCategory, vacancies: jobOrder.vacancies, approvedFeeLimit: jobOrder.approvedFeeLimit },
        ipAddress: req.ip,
    });
    res.status(201).json({ jobOrder });
});
// Update job order
router.patch('/:id', (0, rbac_1.requirePermission)('job_orders:write'), async (req, res) => {
    const { id } = req.params;
    const ref = firebase_1.db.collection('jobOrders').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Job order not found' });
        return;
    }
    const updates = { ...req.body, updatedAt: new Date().toISOString(), updatedBy: req.employee.uid };
    delete updates.id;
    await ref.update(updates);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'job_order.updated',
        entityType: 'job_order',
        entityId: id,
        entityLabel: snap.data().jobOrderNumber,
        details: updates,
        ipAddress: req.ip,
    });
    res.json({ jobOrder: (await ref.get()).data() });
});
// Assign applicant to a job order
router.post('/:id/assign', (0, rbac_1.requirePermission)('job_orders:write'), async (req, res) => {
    const { id } = req.params;
    const { applicantId } = req.body || {};
    if (!applicantId) {
        res.status(400).json({ error: 'applicantId is required' });
        return;
    }
    const [joSnap, appSnap] = await Promise.all([
        firebase_1.db.collection('jobOrders').doc(id).get(),
        firebase_1.db.collection('applicants').doc(applicantId).get(),
    ]);
    if (!joSnap.exists || !appSnap.exists) {
        res.status(404).json({ error: 'Job order or applicant not found' });
        return;
    }
    const jo = joSnap.data();
    const app = appSnap.data();
    const linkRef = firebase_1.db.collection('jobApplications').doc(`${id}_${applicantId}`);
    const now = new Date().toISOString();
    await linkRef.set({
        id: linkRef.id,
        jobOrderId: id,
        jobOrderNumber: jo.jobOrderNumber,
        applicantId,
        applicantRef: app.referenceNumber,
        applicantName: app.personal?.fullName || '',
        status: 'assigned',
        assignedBy: req.employee.uid,
        assignedAt: now,
    });
    // Update applicant employment details & approved fee limit from job order
    await firebase_1.db.collection('applicants').doc(applicantId).update({
        'employment.jobOrderId': id,
        'employment.jobOrderNumber': jo.jobOrderNumber,
        'employment.employerName': jo.employerName,
        'employment.destinationCountry': jo.country,
        'employment.jobCategory': jo.jobCategory,
        'employment.expectedSalary': jo.salary,
        'employment.salaryCurrency': jo.currency,
        'employment.contractPeriodMonths': jo.contractPeriodMonths,
        ...(jo.approvedFeeLimit > 0
            ? {
                'financial.approvedMaxCharge': jo.approvedFeeLimit,
                'financial.feeSourceNote': `SLBFE / Job Order ${jo.jobOrderNumber}`,
            }
            : {}),
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'job_order.applicant_assigned',
        entityType: 'job_order',
        entityId: id,
        entityLabel: jo.jobOrderNumber,
        details: { applicantId, applicantRef: app.referenceNumber },
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
// Get applicants assigned to a job order
router.get('/:id/applicants', (0, rbac_1.requirePermission)('job_orders:read'), async (req, res) => {
    const snap = await firebase_1.db
        .collection('jobApplications')
        .where('jobOrderId', '==', req.params.id)
        .get();
    res.json({ assignments: snap.docs.map((d) => d.data()) });
});
exports.default = router;
