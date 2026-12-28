import { Request, Response, NextFunction } from 'express';
import { firebaseAuth, db } from '../config/firebase';
import { DEFAULT_ROLES } from '../config/permissions';
import { EmployeeRecord, Permission, RoleKey } from '../types';

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    const decoded = await firebaseAuth.verifyIdToken(token, true);

    const empSnap = await db.collection('employees').doc(decoded.uid).get();
    if (!empSnap.exists) {
      res.status(403).json({
        error: 'Access denied. No internal employee account is associated with this login.',
      });
      return;
    }

    const employee = empSnap.data() as EmployeeRecord;
    if (!employee.isActive) {
      res.status(403).json({
        error: 'Your employee account has been deactivated. Contact your administrator.',
      });
      return;
    }

    // Load role permissions from Firestore if customized, else fallback to defaults
    const roleKey = employee.role as RoleKey;
    const roleSnap = await db.collection('roles').doc(roleKey).get();
    const basePermissions: Permission[] = roleSnap.exists
      ? ((roleSnap.data()?.permissions as Permission[]) || [])
      : DEFAULT_ROLES[roleKey]?.permissions || [];

    const permissionSet = new Set<Permission>(basePermissions);
    if (Array.isArray(employee.customPermissions)) {
      for (const p of employee.customPermissions) permissionSet.add(p);
    }
    if (Array.isArray(employee.deniedPermissions)) {
      for (const p of employee.deniedPermissions) permissionSet.delete(p);
    }

    req.employee = {
      ...employee,
      uid: decoded.uid,
      effectivePermissions: Array.from(permissionSet),
    };

    next();
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/id-token-revoked' || code === 'auth/id-token-expired') {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    res.status(401).json({ error: 'Invalid authentication token.' });
  }
}
