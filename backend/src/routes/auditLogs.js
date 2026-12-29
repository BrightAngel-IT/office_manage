"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// Read-only immutable audit logs viewer (no edit or delete endpoints exist)
router.get('/', (0, rbac_1.requirePermission)('audit:read'), async (req, res) => {
    const employeeId = String(req.query.employeeId || '').trim();
    const action = String(req.query.action || '').trim();
    const entityType = String(req.query.entityType || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));
    const snap = await firebase_1.db.collection('auditLogs').orderBy('timestamp', 'desc').limit(limit).get();
    let logs = snap.docs.map((d) => d.data());
    if (employeeId)
        logs = logs.filter((l) => l.employeeId === employeeId);
    if (action)
        logs = logs.filter((l) => String(l.action || '').includes(action));
    if (entityType)
        logs = logs.filter((l) => l.entityType === entityType);
    res.json({ logs });
});
exports.default = router;
