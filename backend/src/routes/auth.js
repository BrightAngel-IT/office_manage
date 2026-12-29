"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
// Get authenticated employee profile + effective permissions
router.get('/me', auth_1.authenticate, async (req, res) => {
    res.json({ employee: req.employee });
});
// Record employee login event & update lastLoginAt
router.post('/login-event', auth_1.authenticate, async (req, res) => {
    const emp = req.employee;
    const now = new Date().toISOString();
    await firebase_1.db.collection('employees').doc(emp.uid).update({ lastLoginAt: now, updatedAt: now });
    await (0, auditService_1.writeAuditLog)({
        employee: emp,
        action: 'employee.login',
        entityType: 'employee',
        entityId: emp.uid,
        entityLabel: emp.fullName,
        ipAddress: req.ip,
    });
    res.json({ ok: true, lastLoginAt: now });
});
// Update own profile (phone, designation, 2FA flag)
router.patch('/me', auth_1.authenticate, async (req, res) => {
    const emp = req.employee;
    const { fullName, phone, twoFactorEnabled } = req.body || {};
    const updates = { updatedAt: new Date().toISOString() };
    if (typeof fullName === 'string' && fullName.trim().length >= 2)
        updates.fullName = fullName.trim();
    if (typeof phone === 'string')
        updates.phone = phone.trim();
    if (typeof twoFactorEnabled === 'boolean')
        updates.twoFactorEnabled = twoFactorEnabled;
    await firebase_1.db.collection('employees').doc(emp.uid).update(updates);
    await (0, auditService_1.writeAuditLog)({
        employee: emp,
        action: 'employee.profile_updated',
        entityType: 'employee',
        entityId: emp.uid,
        entityLabel: emp.fullName,
        details: updates,
        ipAddress: req.ip,
    });
    const fresh = (await firebase_1.db.collection('employees').doc(emp.uid).get()).data();
    res.json({ employee: { ...fresh, effectivePermissions: emp.effectivePermissions } });
});
// Revoke current employee refresh tokens (logout all sessions)
router.post('/revoke-sessions', auth_1.authenticate, async (req, res) => {
    const emp = req.employee;
    await firebase_1.firebaseAuth.revokeRefreshTokens(emp.uid);
    await (0, auditService_1.writeAuditLog)({
        employee: emp,
        action: 'employee.sessions_revoked',
        entityType: 'employee',
        entityId: emp.uid,
        entityLabel: emp.fullName,
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
exports.default = router;
