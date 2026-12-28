import { Router } from 'express';
import { db } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { runNotificationScan } from '../services/notificationService';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('dashboard:view'), async (req, res) => {
  const unreadOnly = req.query.unreadOnly === 'true';
  let query: FirebaseFirestore.Query = db.collection('notifications');
  if (unreadOnly) query = query.where('isRead', '==', false);

  const snap = await query.limit(100).get();
  const notifications = snap.docs
    .map((d) => d.data())
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  res.json({ notifications });
});

router.post('/scan', requirePermission('dashboard:view'), async (_req, res) => {
  const result = await runNotificationScan();
  res.json(result);
});

router.patch('/:id/read', requirePermission('dashboard:view'), async (req, res) => {
  await db.collection('notifications').doc(req.params.id).update({
    isRead: true,
    readAt: new Date().toISOString(),
    readBy: req.employee!.uid,
  });
  res.json({ ok: true });
});

router.post('/mark-all-read', requirePermission('dashboard:view'), async (req, res) => {
  const snap = await db.collection('notifications').where('isRead', '==', false).get();
  const batch = db.batch();
  const now = new Date().toISOString();
  snap.docs.forEach((d) => batch.update(d.ref, { isRead: true, readAt: now, readBy: req.employee!.uid }));
  await batch.commit();
  res.json({ markedCount: snap.size });
});

export default router;
