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
router.get('/', (0, rbac_1.requirePermission)('employees:read'), async (_req, res) => {
    const snap = await firebase_1.db.collection('roles').get();
    const stored = new Map();
    snap.docs.forEach((d) => stored.set(d.id, d.data()));
    const roles = Object.keys(permissions_1.DEFAULT_ROLES).map((key) => {
        const def = permissions_1.DEFAULT_ROLES[key];
        const custom = stored.get(key);
        return {
            key,
            name: custom?.name || def.name,
            description: custom?.description || def.description,
            permissions: custom?.permissions || def.permissions,
        };
    });
    res.json({ roles, allPermissions: permissions_1.ALL_PERMISSIONS });
});
router.put('/:roleKey', (0, rbac_1.requirePermission)('roles:manage'), async (req, res) => {
    const roleKey = req.params.roleKey;
    if (!permissions_1.DEFAULT_ROLES[roleKey]) {
        res.status(404).json({ error: 'Role not found' });
        return;
    }
    if (roleKey === 'super_admin') {
        res.status(400).json({ error: 'Super Admin permissions cannot be restricted.' });
        return;
    }
    const { permissions, description } = req.body || {};
    if (!Array.isArray(permissions)) {
        res.status(400).json({ error: 'permissions must be an array' });
        return;
    }
    const validPermissions = permissions.filter((p) => permissions_1.ALL_PERMISSIONS.includes(p));
    const payload = {
        key: roleKey,
        name: permissions_1.DEFAULT_ROLES[roleKey].name,
        description: typeof description === 'string' ? description : permissions_1.DEFAULT_ROLES[roleKey].description,
        permissions: validPermissions,
        updatedAt: new Date().toISOString(),
        updatedBy: req.employee.uid,
    };
    await firebase_1.db.collection('roles').doc(roleKey).set(payload, { merge: true });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'role.permissions_updated',
        entityType: 'role',
        entityId: roleKey,
        entityLabel: payload.name,
        details: { permissionsCount: validPermissions.length },
        ipAddress: req.ip,
    });
    res.json({ role: payload });
});
exports.default = router;
