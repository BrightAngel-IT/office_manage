"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.get('/', (0, rbac_1.requirePermission)('dashboard:view'), async (_req, res) => {
    const [applicantsSnap, paymentsSnap, docsSnap, auditSnap, notifSnap] = await Promise.all([
        firebase_1.db.collection('applicants').where('isArchived', '==', false).get(),
        firebase_1.db.collection('payments').orderBy('paymentDate', 'desc').limit(100).get(),
        firebase_1.db.collection('applicantDocuments').where('isLatest', '==', true).get(),
        firebase_1.db.collection('auditLogs').orderBy('timestamp', 'desc').limit(12).get(),
        firebase_1.db.collection('notifications').where('isRead', '==', false).limit(15).get(),
    ]);
    const applicants = applicantsSnap.docs.map((d) => d.data());
    const kpis = {
        totalApplicants: applicants.length,
        newApplicants: 0,
        processingApplicants: 0,
        awaitingDocuments: 0,
        awaitingMedical: 0,
        awaitingPolice: 0,
        awaitingVisa: 0,
        readyForDeparture: 0,
        departedApplicants: 0,
        cancelledApplications: 0,
        pendingPaymentsAmount: 0,
        pendingPaymentsCount: 0,
        totalCollectedPayments: 0,
        upcomingDocumentExpirations: 0,
    };
    const countryMap = new Map();
    const statusMap = new Map();
    const monthlyMap = new Map();
    // Prepare last 6 months buckets
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const label = dt.toLocaleString('en-US', { month: 'short', year: '2-digit' });
        monthlyMap.set(key, { month: label, registered: 0, departed: 0 });
    }
    for (const a of applicants) {
        const stage = a.currentStage || 'new_applicant';
        statusMap.set(stage, (statusMap.get(stage) || 0) + 1);
        const country = a.employment?.destinationCountry || 'Unassigned';
        countryMap.set(country, (countryMap.get(country) || 0) + 1);
        if (stage === 'new_applicant' || stage === 'initial_registration') {
            kpis.newApplicants++;
        }
        else if (stage === 'departed' || stage === 'post_departure_followup') {
            kpis.departedApplicants++;
        }
        else if (stage === 'rejected_cancelled') {
            kpis.cancelledApplications++;
        }
        else {
            kpis.processingApplicants++;
        }
        if (stage === 'document_collection')
            kpis.awaitingDocuments++;
        if (stage === 'medical_examination')
            kpis.awaitingMedical++;
        if (stage === 'police_clearance')
            kpis.awaitingPolice++;
        if (stage === 'visa_processing')
            kpis.awaitingVisa++;
        if (stage === 'ready_for_departure')
            kpis.readyForDeparture++;
        const balance = Number(a.financial?.outstandingBalance || 0);
        const paid = Number(a.financial?.amountPaid || 0);
        kpis.totalCollectedPayments += paid;
        if (balance > 0 && stage !== 'rejected_cancelled') {
            kpis.pendingPaymentsAmount += balance;
            kpis.pendingPaymentsCount++;
        }
        if (a.createdAt) {
            const mKey = a.createdAt.slice(0, 7);
            const bucket = monthlyMap.get(mKey);
            if (bucket) {
                bucket.registered++;
                if (stage === 'departed' || stage === 'post_departure_followup') {
                    bucket.departed++;
                }
            }
        }
    }
    // Count upcoming expirations (next 30 days or already expired)
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() + thirtyDaysMs;
    for (const d of docsSnap.docs) {
        const exp = d.data().expiryDate;
        if (exp) {
            const ts = new Date(exp).getTime();
            if (!Number.isNaN(ts) && ts <= cutoff) {
                kpis.upcomingDocumentExpirations++;
            }
        }
    }
    const countryChart = Array.from(countryMap.entries())
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    const statusChart = Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
    }));
    const monthlyStats = Array.from(monthlyMap.values());
    const recentApplicants = [...applicants]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 6)
        .map((a) => ({
        id: a.id,
        referenceNumber: a.referenceNumber,
        fullName: a.personal.fullName,
        destinationCountry: a.employment?.destinationCountry || '-',
        jobCategory: a.employment?.jobCategory || '-',
        currentStage: a.currentStage,
        createdAt: a.createdAt,
    }));
    const recentPayments = paymentsSnap.docs.slice(0, 6).map((d) => d.data());
    const recentActivities = auditSnap.docs.map((d) => d.data());
    const notifications = notifSnap.docs
        .map((d) => d.data())
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 8);
    res.json({
        kpis,
        countryChart,
        statusChart,
        monthlyStats,
        recentApplicants,
        recentPayments,
        recentActivities,
        notifications,
    });
});
exports.default = router;
