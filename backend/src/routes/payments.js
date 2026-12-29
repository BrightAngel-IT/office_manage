"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const auditService_1 = require("../services/auditService");
const referenceService_1 = require("../services/referenceService");
const exportService_1 = require("../services/exportService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// List payments & summary (supports daily, weekly, monthly period filter)
router.get('/', (0, rbac_1.requirePermission)('payments:read'), async (req, res) => {
    const applicantId = String(req.query.applicantId || '').trim();
    const period = String(req.query.period || 'all').trim(); // daily | weekly | monthly | all
    let query = firebase_1.db.collection('payments');
    if (applicantId) {
        query = query.where('applicantId', '==', applicantId);
    }
    const [paySnap, adjSnap] = await Promise.all([
        query.get(),
        applicantId
            ? firebase_1.db.collection('paymentAdjustments').where('applicantId', '==', applicantId).get()
            : firebase_1.db.collection('paymentAdjustments').get(),
    ]);
    let payments = paySnap.docs.map((d) => d.data());
    let adjustments = adjSnap.docs.map((d) => d.data());
    if (period !== 'all') {
        const now = Date.now();
        const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
        const cutoff = new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
        payments = payments.filter((p) => (p.paymentDate || '') >= cutoff);
        adjustments = adjustments.filter((a) => (a.createdAt || '') >= cutoff);
    }
    payments.sort((a, b) => String(b.paymentDate || '').localeCompare(String(a.paymentDate || '')));
    adjustments.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const totalCollected = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalRefundedOrReversed = adjustments.reduce((sum, a) => sum + (a.adjustmentType === 'refund' || a.adjustmentType === 'reversal' ? Number(a.amount || 0) : 0), 0);
    res.json({
        payments,
        adjustments,
        summary: {
            totalCollected,
            totalRefundedOrReversed,
            netCollected: totalCollected - totalRefundedOrReversed,
            transactionCount: payments.length,
        },
    });
});
// Update applicant's approved maximum fee limit & total payable (STRICTLY permission-gated)
router.patch('/applicant/:applicantId/limits', (0, rbac_1.requirePermission)('payments:manage_limits'), async (req, res) => {
    const { applicantId } = req.params;
    const { approvedMaxCharge, totalPayable, currency, feeSourceNote } = req.body || {};
    const appRef = firebase_1.db.collection('applicants').doc(applicantId);
    const snap = await appRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const applicant = snap.data();
    const maxCharge = Number(approvedMaxCharge ?? applicant.financial.approvedMaxCharge);
    const payable = Number(totalPayable ?? applicant.financial.totalPayable);
    const paid = Number(applicant.financial.amountPaid || 0);
    const outstanding = Math.max(0, payable - paid);
    const now = new Date().toISOString();
    await appRef.update({
        'financial.approvedMaxCharge': maxCharge,
        'financial.totalPayable': payable,
        'financial.outstandingBalance': outstanding,
        'financial.currency': currency || applicant.financial.currency || 'LKR',
        'financial.feeSourceNote': feeSourceNote ?? applicant.financial.feeSourceNote ?? '',
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'payment.fee_limit_updated',
        entityType: 'applicant',
        entityId: applicantId,
        entityLabel: `${applicant.personal.fullName} (${applicant.referenceNumber})`,
        details: {
            previousMaxCharge: applicant.financial.approvedMaxCharge,
            newMaxCharge: maxCharge,
            totalPayable: payable,
            feeSourceNote,
        },
        ipAddress: req.ip,
    });
    res.json({
        financial: {
            approvedMaxCharge: maxCharge,
            totalPayable: payable,
            amountPaid: paid,
            outstandingBalance: outstanding,
            currency: currency || applicant.financial.currency || 'LKR',
            feeSourceNote: feeSourceNote ?? applicant.financial.feeSourceNote ?? '',
        },
    });
});
// Record an immutable payment (checks against approved fee limit and returns warning if exceeded)
router.post('/', (0, rbac_1.requirePermission)('payments:create'), async (req, res) => {
    const { applicantId, amount, paymentMethod, paymentDate, transactionReference, milestone, notes, acknowledgeLimitWarning, } = req.body || {};
    const numericAmount = Number(amount);
    if (!applicantId || !numericAmount || numericAmount <= 0 || !paymentMethod) {
        res.status(400).json({ error: 'applicantId, positive amount, and paymentMethod are required.' });
        return;
    }
    const appRef = firebase_1.db.collection('applicants').doc(applicantId);
    const appSnap = await appRef.get();
    if (!appSnap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const applicant = appSnap.data();
    const approvedMax = Number(applicant.financial?.approvedMaxCharge || 0);
    const currentPaid = Number(applicant.financial?.amountPaid || 0);
    const projectedPaid = currentPaid + numericAmount;
    // Enforce SLBFE / Job Order approved fee limit warning
    const exceedsLimit = approvedMax > 0 && projectedPaid > approvedMax;
    if (exceedsLimit && !acknowledgeLimitWarning) {
        res.status(422).json({
            code: 'EXCEEDS_APPROVED_LIMIT',
            warning: `This payment would bring total collected (${applicant.financial.currency} ${projectedPaid.toLocaleString()}) above the configured approved limit (${applicant.financial.currency} ${approvedMax.toLocaleString()}). Confirm with justification or adjust the approved limit if authorized.`,
            approvedMaxCharge: approvedMax,
            projectedPaid,
        });
        return;
    }
    const receiptNumber = await (0, referenceService_1.generateNextSequence)('receipt');
    const now = new Date().toISOString();
    const payRef = firebase_1.db.collection('payments').doc();
    const totalPayable = Number(applicant.financial?.totalPayable || 0);
    const newBalance = Math.max(0, totalPayable - projectedPaid);
    const payment = {
        id: payRef.id,
        applicantId,
        applicantName: applicant.personal.fullName,
        applicantRef: applicant.referenceNumber,
        destinationCountry: applicant.employment.destinationCountry,
        amount: numericAmount,
        currency: applicant.financial?.currency || 'LKR',
        paymentMethod, // cash | bank_transfer | card | installment
        paymentDate: paymentDate || now,
        transactionReference: transactionReference || '',
        receiptNumber,
        milestone: milestone || 'Installment Payment',
        notes: notes || '',
        exceededApprovedLimit: exceedsLimit,
        collectedBy: req.employee.uid,
        collectedByName: req.employee.fullName,
        immutable: true,
        createdAt: now,
    };
    const receiptRef = firebase_1.db.collection('receipts').doc(receiptNumber);
    const receiptRecord = {
        id: receiptNumber,
        receiptNumber,
        paymentId: payRef.id,
        applicantId,
        applicantRef: applicant.referenceNumber,
        applicantName: applicant.personal.fullName,
        amount: numericAmount,
        currency: payment.currency,
        issuedAt: now,
        issuedBy: req.employee.uid,
        issuedByName: req.employee.fullName,
    };
    const batch = firebase_1.db.batch();
    batch.set(payRef, payment);
    batch.set(receiptRef, receiptRecord);
    batch.update(appRef, {
        'financial.amountPaid': projectedPaid,
        'financial.outstandingBalance': newBalance,
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    await batch.commit();
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'payment.recorded',
        entityType: 'applicant',
        entityId: applicantId,
        entityLabel: `${applicant.personal.fullName} (${applicant.referenceNumber})`,
        details: {
            receiptNumber,
            amount: numericAmount,
            paymentMethod,
            exceededApprovedLimit: exceedsLimit,
        },
        ipAddress: req.ip,
    });
    res.status(201).json({
        payment,
        financial: {
            ...applicant.financial,
            amountPaid: projectedPaid,
            outstandingBalance: newBalance,
        },
    });
});
// Record an immutable refund or reversal adjustment (never mutates original payment)
router.post('/adjustments', (0, rbac_1.requirePermission)('payments:adjust'), async (req, res) => {
    const { applicantId, originalPaymentId, adjustmentType, amount, reason } = req.body || {};
    const numericAmount = Number(amount);
    if (!applicantId || !['refund', 'reversal', 'fee_waiver'].includes(adjustmentType) || !numericAmount || numericAmount <= 0 || !reason) {
        res.status(400).json({
            error: 'applicantId, adjustmentType (refund|reversal|fee_waiver), positive amount, and reason are required.',
        });
        return;
    }
    const appRef = firebase_1.db.collection('applicants').doc(applicantId);
    const appSnap = await appRef.get();
    if (!appSnap.exists) {
        res.status(404).json({ error: 'Applicant not found' });
        return;
    }
    const applicant = appSnap.data();
    const now = new Date().toISOString();
    const adjRef = firebase_1.db.collection('paymentAdjustments').doc();
    const currentPaid = Number(applicant.financial?.amountPaid || 0);
    const currentPayable = Number(applicant.financial?.totalPayable || 0);
    let newPaid = currentPaid;
    let newPayable = currentPayable;
    if (adjustmentType === 'refund' || adjustmentType === 'reversal') {
        newPaid = Math.max(0, currentPaid - numericAmount);
    }
    else if (adjustmentType === 'fee_waiver') {
        newPayable = Math.max(0, currentPayable - numericAmount);
    }
    const newBalance = Math.max(0, newPayable - newPaid);
    const adjustment = {
        id: adjRef.id,
        applicantId,
        applicantName: applicant.personal.fullName,
        applicantRef: applicant.referenceNumber,
        originalPaymentId: originalPaymentId || null,
        adjustmentType,
        amount: numericAmount,
        currency: applicant.financial?.currency || 'LKR',
        reason: reason.trim(),
        processedBy: req.employee.uid,
        processedByName: req.employee.fullName,
        createdAt: now,
    };
    const batch = firebase_1.db.batch();
    batch.set(adjRef, adjustment);
    batch.update(appRef, {
        'financial.amountPaid': newPaid,
        'financial.totalPayable': newPayable,
        'financial.outstandingBalance': newBalance,
        updatedAt: now,
        updatedBy: req.employee.uid,
    });
    await batch.commit();
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: `payment.${adjustmentType}`,
        entityType: 'applicant',
        entityId: applicantId,
        entityLabel: `${applicant.personal.fullName} (${applicant.referenceNumber})`,
        details: { adjustmentId: adjRef.id, originalPaymentId, amount: numericAmount, reason },
        ipAddress: req.ip,
    });
    res.status(201).json({ adjustment });
});
// Download official PDF Receipt or Invoice for a payment
router.get('/:id/receipt', (0, rbac_1.requirePermission)('payments:read'), async (req, res) => {
    const { id } = req.params;
    const docType = req.query.type === 'invoice' ? 'INVOICE' : 'RECEIPT';
    const paySnap = await firebase_1.db.collection('payments').doc(id).get();
    if (!paySnap.exists) {
        res.status(404).json({ error: 'Payment not found' });
        return;
    }
    const p = paySnap.data();
    const appSnap = await firebase_1.db.collection('applicants').doc(p.applicantId).get();
    const a = (appSnap.exists ? appSnap.data() : {});
    (0, exportService_1.sendReceiptPdf)(res, {
        receiptNumber: p.receiptNumber,
        documentType: docType,
        applicantName: p.applicantName || a.personal?.fullName || '-',
        applicantRef: p.applicantRef || a.referenceNumber || '-',
        nicNumber: a.personal?.nicNumber || '-',
        destinationCountry: p.destinationCountry || a.employment?.destinationCountry || '-',
        paymentDate: p.paymentDate,
        amount: Number(p.amount),
        currency: p.currency || 'LKR',
        paymentMethod: p.paymentMethod,
        transactionReference: p.transactionReference,
        milestone: p.milestone,
        collectedByName: p.collectedByName,
        approvedMaxCharge: Number(a.financial?.approvedMaxCharge || 0),
        totalPayable: Number(a.financial?.totalPayable || 0),
        amountPaidToDate: Number(a.financial?.amountPaid || 0),
        outstandingBalance: Number(a.financial?.outstandingBalance || 0),
        notes: p.notes,
    });
});
exports.default = router;
