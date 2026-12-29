"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const permissions_1 = require("../config/permissions");
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// Get configured stages (supports country / jobCategory overrides)
router.get('/stages', (0, rbac_1.requirePermission)('workflow:read'), async (req, res) => {
    const country = String(req.query.country || 'default');
    const jobCategory = String(req.query.jobCategory || 'default');
    const snap = await firebase_1.db.collection('applicationStages').get();
    if (snap.empty) {
        res.json({ stages: permissions_1.DEFAULT_APPLICATION_STAGES });
        return;
    }
    const all = snap.docs.map((d) => d.data());
    const specific = all.filter((s) => s.country === country && s.jobCategory === jobCategory);
    const countryOnly = all.filter((s) => s.country === country && (!s.jobCategory || s.jobCategory === 'default'));
    const defaults = all.filter((s) => (!s.country || s.country === 'default') && (!s.jobCategory || s.jobCategory === 'default'));
    const chosen = specific.length > 0
        ? specific
        : countryOnly.length > 0
            ? countryOnly
            : defaults.length > 0
                ? defaults
                : permissions_1.DEFAULT_APPLICATION_STAGES;
    chosen.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    res.json({ stages: chosen });
});
// Save custom stages for default or specific country/jobCategory
router.put('/stages', (0, rbac_1.requirePermission)('workflow:configure'), async (req, res) => {
    const { country = 'default', jobCategory = 'default', stages } = req.body || {};
    if (!Array.isArray(stages) || stages.length === 0) {
        res.status(400).json({ error: 'stages array is required' });
        return;
    }
    const existing = await firebase_1.db
        .collection('applicationStages')
        .where('country', '==', country)
        .where('jobCategory', '==', jobCategory)
        .get();
    const batch = firebase_1.db.batch();
    existing.docs.forEach((d) => batch.delete(d.ref));
    const now = new Date().toISOString();
    stages.forEach((s, idx) => {
        const ref = firebase_1.db.collection('applicationStages').doc();
        batch.set(ref, {
            id: ref.id,
            key: s.key || s.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
            name: s.name,
            order: idx + 1,
            slaDays: Number(s.slaDays || 14),
            isTerminal: Boolean(s.isTerminal),
            country,
            jobCategory,
            updatedAt: now,
            updatedBy: req.employee.uid,
        });
    });
    await batch.commit();
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'workflow.stages_configured',
        entityType: 'workflow',
        entityId: `${country}_${jobCategory}`,
        details: { country, jobCategory, stagesCount: stages.length },
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
// Pipeline summary with overdue indicators
router.get('/pipeline', (0, rbac_1.requirePermission)('workflow:read'), async (_req, res) => {
    const [stagesSnap, appsSnap] = await Promise.all([
        firebase_1.db.collection('applicationStages').where('country', '==', 'default').get(),
        firebase_1.db.collection('applicants').where('isArchived', '==', false).get(),
    ]);
    const stages = (stagesSnap.empty ? permissions_1.DEFAULT_APPLICATION_STAGES : stagesSnap.docs.map((d) => d.data()))
        .sort((a, b) => Number(a.order) - Number(b.order));
    const slaMap = new Map();
    stages.forEach((s) => slaMap.set(s.key, Number(s.slaDays || 14)));
    const grouped = {};
    stages.forEach((s) => {
        grouped[s.key] = [];
    });
    for (const doc of appsSnap.docs) {
        const a = doc.data();
        const stageKey = a.currentStage || 'new_applicant';
        const stageUpdated = a.currentStageUpdatedAt || a.updatedAt || a.createdAt;
        const daysInStage = Math.floor((Date.now() - new Date(stageUpdated).getTime()) / (1000 * 60 * 60 * 24));
        const sla = slaMap.get(stageKey) || 0;
        const isOverdue = sla > 0 && daysInStage > sla;
        if (!grouped[stageKey])
            grouped[stageKey] = [];
        grouped[stageKey].push({
            id: a.id,
            referenceNumber: a.referenceNumber,
            fullName: a.personal?.fullName,
            destinationCountry: a.employment?.destinationCountry,
            jobCategory: a.employment?.jobCategory,
            assignedOfficerName: a.employment?.assignedOfficerName,
            daysInStage,
            isOverdue,
            currentStageUpdatedAt: stageUpdated,
        });
    }
    res.json({ stages, pipeline: grouped });
});
exports.default = router;
