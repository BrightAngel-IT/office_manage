import { Router } from 'express';
import { db } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { DEFAULT_COUNTRIES } from '../config/permissions';
import { writeAuditLog } from '../services/auditService';

const router = Router();
router.use(authenticate);

// Get countries list
router.get('/countries', requirePermission('dashboard:view'), async (_req, res) => {
  const snap = await db.collection('countries').get();
  if (snap.empty) {
    res.json({ countries: DEFAULT_COUNTRIES });
    return;
  }
  const countries = snap.docs
    .map((d) => d.data())
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  res.json({ countries });
});

router.post('/countries', requirePermission('settings:manage'), async (req, res) => {
  const { code, name, currency, region } = req.body || {};
  if (!code || !name) {
    res.status(400).json({ error: 'code and name are required' });
    return;
  }
  const id = String(code).trim().toUpperCase();
  const payload = { code: id, name: name.trim(), currency: currency || 'USD', region: region || 'Other' };
  await db.collection('countries').doc(id).set(payload, { merge: true });
  res.status(201).json({ country: payload });
});

// Get general agency settings & data retention policies
router.get('/general', requirePermission('dashboard:view'), async (_req, res) => {
  const snap = await db.collection('systemSettings').doc('general').get();
  const settings = snap.exists
    ? snap.data()
    : {
        agencyName: process.env.AGENCY_NAME || 'Bright Angle Foreign Employment Agency',
        slbfeLicenseNumber: '',
        address: '',
        phone: '',
        email: '',
        referencePrefix: process.env.AGENCY_PREFIX || 'TE-FE',
        defaultCurrency: 'LKR',
        dataRetentionYears: 7,
        pdpaNoticeEnabled: true,
      };
  res.json({ settings });
});

router.put('/general', requirePermission('settings:manage'), async (req, res) => {
  const payload = {
    ...req.body,
    updatedAt: new Date().toISOString(),
    updatedBy: req.employee!.uid,
  };
  await db.collection('systemSettings').doc('general').set(payload, { merge: true });
  await writeAuditLog({
    employee: req.employee!,
    action: 'settings.general_updated',
    entityType: 'settings',
    entityId: 'general',
    ipAddress: req.ip,
  });
  res.json({ settings: payload });
});

export default router;
