"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = requirePermission;
exports.requireRole = requireRole;
function requirePermission(...required) {
    return (req, res, next) => {
        const employee = req.employee;
        if (!employee) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (employee.role === 'super_admin') {
            next();
            return;
        }
        const hasAll = required.every((perm) => employee.effectivePermissions.includes(perm));
        if (!hasAll) {
            res.status(403).json({
                error: 'Insufficient permissions for this action.',
                required,
            });
            return;
        }
        next();
    };
}
function requireRole(...roles) {
    return (req, res, next) => {
        const employee = req.employee;
        if (!employee) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (!roles.includes(employee.role)) {
            res.status(403).json({ error: 'Access restricted to authorized roles.' });
            return;
        }
        next();
    };
}
