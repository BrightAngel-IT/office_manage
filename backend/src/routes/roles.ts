import { Router } from 'express';
import { db } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { ALL_PERMISSIONS, DEFAULT_ROLES } from '../config/permissions';
import { writeAuditLog } from '../services/auditService';
import { Permission, RoleKey } from '../types';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission('employees:read'), async (_req, res) => {
  const snap = await db.collection('roles').get();
  const stored = new Map<string, any>();
  snap.docs.forEach((d) => stored.set(d.id, d.data()));

  const roles = (Object.keys(DEFAULT_ROLES) as RoleKey[]).map((key) => {
    const def = DEFAULT_ROLES[key];
    const custom = stored.get(key);
    return {
      key,
      name: custom?.name || def.name,
      description: custom?.description || def.description,
      permissions: custom?.permissions || def.permissions,
    };
  });

  res.json({ roles, allPermissions: ALL_PERMISSIONS });
});

router.put('/:roleKey', requirePermission('roles:manage'), async (req, res) => {
  const roleKey = req.params.roleKey as RoleKey;
  if (!DEFAULT_ROLES[roleKey]) {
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

  const validPermissions = permissions.filter((p: string) =>
    ALL_PERMISSIONS.includes(p as Permission)
  );

  const payload = {
    key: roleKey,
    name: DEFAULT_ROLES[roleKey].name,
    description: typeof description === 'string' ? description : DEFAULT_ROLES[roleKey].description,
    permissions: validPermissions,
    updatedAt: new Date().toISOString(),
    updatedBy: req.employee!.uid,
  };

  await db.collection('roles').doc(roleKey).set(payload, { merge: true });

  await writeAuditLog({
    employee: req.employee!,
    action: 'role.permissions_updated',
    entityType: 'role',
    entityId: roleKey,
    entityLabel: payload.name,
    details: { permissionsCount: validPermissions.length },
    ipAddress: req.ip,
  });

  res.json({ role: payload });
});

export default router;
