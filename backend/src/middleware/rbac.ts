import { Request, Response, NextFunction } from 'express';
import { Permission, RoleKey } from '../types';

export function requirePermission(...required: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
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

export function requireRole(...roles: RoleKey[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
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
