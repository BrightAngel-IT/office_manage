"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
const firebase_1 = require("../config/firebase");
const permissions_1 = require("../config/permissions");
async function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
            return;
        }
        const token = authHeader.slice(7).trim();
        const decoded = await firebase_1.firebaseAuth.verifyIdToken(token, true);
        const empSnap = await firebase_1.db.collection('employees').doc(decoded.uid).get();
        if (!empSnap.exists) {
            res.status(403).json({
                error: 'Access denied. No internal employee account is associated with this login.',
            });
            return;
        }
        const employee = empSnap.data();
        if (!employee.isActive) {
            res.status(403).json({
                error: 'Your employee account has been deactivated. Contact your administrator.',
            });
            return;
        }
        // Load role permissions from Firestore if customized, else fallback to defaults
        const roleKey = employee.role;
        const roleSnap = await firebase_1.db.collection('roles').doc(roleKey).get();
        const basePermissions = roleSnap.exists
            ? (roleSnap.data()?.permissions || [])
            : permissions_1.DEFAULT_ROLES[roleKey]?.permissions || [];
        const permissionSet = new Set(basePermissions);
        if (Array.isArray(employee.customPermissions)) {
            for (const p of employee.customPermissions)
                permissionSet.add(p);
        }
        if (Array.isArray(employee.deniedPermissions)) {
            for (const p of employee.deniedPermissions)
                permissionSet.delete(p);
        }
        req.employee = {
            ...employee,
            uid: decoded.uid,
            effectivePermissions: Array.from(permissionSet),
        };
        next();
    }
    catch (err) {
        const code = err?.code || '';
        if (code === 'auth/id-token-revoked' || code === 'auth/id-token-expired') {
            res.status(401).json({ error: 'Session expired. Please sign in again.' });
            return;
        }
        res.status(401).json({ error: 'Invalid authentication token.' });
    }
}
