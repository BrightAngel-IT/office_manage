"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const permissions_1 = require("../config/permissions");
const auditService_1 = require("../services/auditService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// List all configured government portal shortcuts
router.get('/', (0, rbac_1.requirePermission)('portals:read'), async (_req, res) => {
    const snap = await firebase_1.db.collection('governmentPortals').get();
    if (snap.empty) {
        res.json({ portals: permissions_1.DEFAULT_GOVERNMENT_PORTALS });
        return;
    }
    const portals = snap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(a.order || 99) - Number(b.order || 99));
    res.json({ portals });
});
// Add new official government portal shortcut (Admin/Manager)
router.post('/', (0, rbac_1.requirePermission)('portals:manage'), async (req, res) => {
    const { name, url, category, description, order } = req.body || {};
    if (!name || !url) {
        res.status(400).json({ error: 'name and url are required.' });
        return;
    }
    try {
        const parsed = new URL(url);
        if (!['https:', 'http:'].includes(parsed.protocol)) {
            res.status(400).json({ error: 'URL must start with https:// or http://' });
            return;
        }
    }
    catch {
        res.status(400).json({ error: 'Invalid URL format.' });
        return;
    }
    const ref = firebase_1.db.collection('governmentPortals').doc();
    const now = new Date().toISOString();
    const portal = {
        id: ref.id,
        name: name.trim(),
        url: url.trim(),
        category: category || 'General Government',
        description: description || '',
        order: Number(order || 10),
        createdAt: now,
        updatedAt: now,
        createdBy: req.employee.uid,
    };
    await ref.set(portal);
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'portal.created',
        entityType: 'government_portal',
        entityId: ref.id,
        entityLabel: portal.name,
        ipAddress: req.ip,
    });
    res.status(201).json({ portal });
});
// Update portal link
router.patch('/:id', (0, rbac_1.requirePermission)('portals:manage'), async (req, res) => {
    const { id } = req.params;
    const ref = firebase_1.db.collection('governmentPortals').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Portal not found' });
        return;
    }
    const updates = { ...req.body, updatedAt: new Date().toISOString(), updatedBy: req.employee.uid };
    delete updates.id;
    await ref.update(updates);
    res.json({ portal: (await ref.get()).data() });
});
// Delete portal link
router.delete('/:id', (0, rbac_1.requirePermission)('portals:manage'), async (req, res) => {
    const { id } = req.params;
    const ref = firebase_1.db.collection('governmentPortals').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
        res.status(404).json({ error: 'Portal not found' });
        return;
    }
    await ref.delete();
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'portal.deleted',
        entityType: 'government_portal',
        entityId: id,
        entityLabel: snap.data().name,
        ipAddress: req.ip,
    });
    res.json({ ok: true });
});
exports.default = router;
