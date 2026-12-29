"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const auditService_1 = require("../services/auditService");
const permissions_1 = require("../config/permissions");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
const createEmployeeSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(8, 'Password must be at least 8 characters'),
    fullName: zod_1.z.string().min(2),
    phone: zod_1.z.string().optional(),
    designation: zod_1.z.string().optional(),
    department: zod_1.z.string().optional(),
    role: zod_1.z.enum([
        'super_admin',
        'manager',
        'recruitment_officer',
        'document_officer',
        'finance_officer',
        'management_viewer',
    ]),
    customPermissions: zod_1.z.array(zod_1.z.string()).optional(),
    deniedPermissions: zod_1.z.array(zod_1.z.string()).optional(),
});
// List all employees (also used for officer dropdowns)
router.get('/', (0, rbac_1.requirePermission)('applicants:read'), async (req, res) => {
    const snap = await firebase_1.db.collection('employees').orderBy('createdAt', 'desc').get();
    const canViewFull = req.employee.role === 'super_admin' ||
        req.employee.effectivePermissions.includes('employees:read');
    const employees = snap.docs.map((d) => {
        const data = d.data();
        if (!canViewFull) {
            return {
                uid: data.uid,
                fullName: data.fullName,
                role: data.role,
                designation: data.designation,
                isActive: data.isActive,
            };
        }
        return data;
    });
    res.json({ employees });
});
// Create employee (Admin only — no self-registration!)
router.post('/', (0, rbac_1.requirePermission)('employees:manage'), async (req, res) => {
    const parsed = createEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
        return;
    }
    const data = parsed.data;
    if (data.role === 'super_admin' && req.employee.role !== 'super_admin') {
        res.status(403).json({ error: 'Only a Super Admin can create another Super Admin.' });
        return;
    }
    try {
        const userRecord = await firebase_1.firebaseAuth.createUser({
            email: data.email,
            password: data.password,
            displayName: data.fullName,
            disabled: false,
        });
        await firebase_1.firebaseAuth.setCustomUserClaims(userRecord.uid, {
            role: data.role,
            internalEmployee: true,
        });
        const now = new Date().toISOString();
        const record = {
            uid: userRecord.uid,
            email: data.email.toLowerCase(),
            fullName: data.fullName.trim(),
            phone: data.phone || '',
            designation: data.designation || '',
            department: data.department || '',
            role: data.role,
            customPermissions: (data.customPermissions || []).filter((p) => permissions_1.ALL_PERMISSIONS.includes(p)),
            deniedPermissions: (data.deniedPermissions || []).filter((p) => permissions_1.ALL_PERMISSIONS.includes(p)),
            isActive: true,
            twoFactorEnabled: false,
            createdAt: now,
            updatedAt: now,
            createdBy: req.employee.uid,
        };
        await firebase_1.db.collection('employees').doc(userRecord.uid).set(record);
        await (0, auditService_1.writeAuditLog)({
            employee: req.employee,
            action: 'employee.created',
            entityType: 'employee',
            entityId: userRecord.uid,
            entityLabel: record.fullName,
            details: { email: record.email, role: record.role },
            ipAddress: req.ip,
        });
        res.status(201).json({ employee: record });
    }
    catch (err) {
        res.status(400).json({ error: err?.message || 'Failed to create employee account' });
    }
});
// Update employee details, role, permissions, or active status
router.patch('/:uid', (0, rbac_1.requirePermission)('employees:manage'), async (req, res) => {
    const { uid } = req.params;
    const empRef = firebase_1.db.collection('employees').doc(uid);
    const snap = await empRef.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Employee not found' });
        return;
    }
    const existing = snap.data();
    const { fullName, phone, designation, department, role, isActive, customPermissions, deniedPermissions } = req.body || {};
    if (role === 'super_admin' && req.employee.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admin can assign the Super Admin role.' });
        return;
    }
    if (uid === req.employee.uid && isActive === false) {
        res.status(400).json({ error: 'You cannot deactivate your own account.' });
        return;
    }
    const updates = { updatedAt: new Date().toISOString() };
    if (typeof fullName === 'string' && fullName.trim())
        updates.fullName = fullName.trim();
    if (typeof phone === 'string')
        updates.phone = phone.trim();
    if (typeof designation === 'string')
        updates.designation = designation.trim();
    if (typeof department === 'string')
        updates.department = department.trim();
    if (typeof role === 'string')
        updates.role = role;
    if (typeof isActive === 'boolean')
        updates.isActive = isActive;
    if (Array.isArray(customPermissions)) {
        updates.customPermissions = customPermissions.filter((p) => permissions_1.ALL_PERMISSIONS.includes(p));
    }
    if (Array.isArray(deniedPermissions)) {
        updates.deniedPermissions = deniedPermissions.filter((p) => permissions_1.ALL_PERMISSIONS.includes(p));
    }
    await empRef.update(updates);
    // Sync Firebase Auth disabled state and custom claims
    if (typeof isActive === 'boolean') {
        await firebase_1.firebaseAuth.updateUser(uid, { disabled: !isActive });
        if (!isActive) {
            await firebase_1.firebaseAuth.revokeRefreshTokens(uid);
        }
    }
    if (typeof role === 'string') {
        await firebase_1.firebaseAuth.setCustomUserClaims(uid, { role, internalEmployee: true });
    }
    const action = typeof isActive === 'boolean' && isActive !== existing.isActive
        ? isActive
            ? 'employee.activated'
            : 'employee.deactivated'
        : 'employee.updated';
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action,
        entityType: 'employee',
        entityId: uid,
        entityLabel: updates.fullName || existing.fullName,
        details: updates,
        ipAddress: req.ip,
    });
    const updated = (await empRef.get()).data();
    res.json({ employee: updated });
});
// Admin password reset for an employee
router.post('/:uid/reset-password', (0, rbac_1.requirePermission)('employees:manage'), async (req, res) => {
    const { uid } = req.params;
    const { newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
    }
    await firebase_1.firebaseAuth.updateUser(uid, { password: newPassword });
    await firebase_1.firebaseAuth.revokeRefreshTokens(uid);
    const emp = (await firebase_1.db.collection('employees').doc(uid).get()).data();
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'employee.password_reset_by_admin',
        entityType: 'employee',
        entityId: uid,
        entityLabel: emp?.fullName || uid,
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
exports.default = router;
