import { Router } from 'express';
import { db } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';

const router = Router();
router.use(authenticate);

// Read-only immutable audit logs viewer (no edit or delete endpoints exist)
router.get('/', requirePermission('audit:read'), async (req, res) => {
  const employeeId = String(req.query.employeeId || '').trim();
  const action = String(req.query.action || '').trim();
  const entityType = String(req.query.entityType || '').trim();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

  const snap = await db.collection('auditLogs').orderBy('timestamp', 'desc').limit(limit).get();
  let logs = snap.docs.map((d) => d.data());

  if (employeeId) logs = logs.filter((l) => l.employeeId === employeeId);
  if (action) logs = logs.filter((l) => String(l.action || '').includes(action));
  if (entityType) logs = logs.filter((l) => l.entityType === entityType);

  res.json({ logs });
});

export default router;
