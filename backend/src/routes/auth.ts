import { Router } from 'express';
import { db, firebaseAuth } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { writeAuditLog } from '../services/auditService';

const router = Router();

// Get authenticated employee profile + effective permissions
router.get('/me', authenticate, async (req, res) => {
  res.json({ employee: req.employee });
});

// Record employee login event & update lastLoginAt
router.post('/login-event', authenticate, async (req, res) => {
  const emp = req.employee!;
  const now = new Date().toISOString();
  await db.collection('employees').doc(emp.uid).update({ lastLoginAt: now, updatedAt: now });
  await writeAuditLog({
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
router.patch('/me', authenticate, async (req, res) => {
  const emp = req.employee!;
  const { fullName, phone, twoFactorEnabled } = req.body || {};
  const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (typeof fullName === 'string' && fullName.trim().length >= 2) updates.fullName = fullName.trim();
  if (typeof phone === 'string') updates.phone = phone.trim();
  if (typeof twoFactorEnabled === 'boolean') updates.twoFactorEnabled = twoFactorEnabled;

  await db.collection('employees').doc(emp.uid).update(updates);
  await writeAuditLog({
    employee: emp,
    action: 'employee.profile_updated',
    entityType: 'employee',
    entityId: emp.uid,
    entityLabel: emp.fullName,
    details: updates,
    ipAddress: req.ip,
  });

  const fresh = (await db.collection('employees').doc(emp.uid).get()).data();
  res.json({ employee: { ...fresh, effectivePermissions: emp.effectivePermissions } });
});

// Revoke current employee refresh tokens (logout all sessions)
router.post('/revoke-sessions', authenticate, async (req, res) => {
  const emp = req.employee!;
  await firebaseAuth.revokeRefreshTokens(emp.uid);
  await writeAuditLog({
    employee: emp,
    action: 'employee.sessions_revoked',
    entityType: 'employee',
    entityId: emp.uid,
    entityLabel: emp.fullName,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

export default router;
