"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const notificationService_1 = require("../services/notificationService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
router.get('/', (0, rbac_1.requirePermission)('dashboard:view'), async (req, res) => {
    const unreadOnly = req.query.unreadOnly === 'true';
    let query = firebase_1.db.collection('notifications');
    if (unreadOnly)
        query = query.where('isRead', '==', false);
    const snap = await query.limit(100).get();
    const notifications = snap.docs
        .map((d) => d.data())
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    res.json({ notifications });
});
router.post('/scan', (0, rbac_1.requirePermission)('dashboard:view'), async (_req, res) => {
    const result = await (0, notificationService_1.runNotificationScan)();
    res.json(result);
});
router.patch('/:id/read', (0, rbac_1.requirePermission)('dashboard:view'), async (req, res) => {
    await firebase_1.db.collection('notifications').doc(req.params.id).update({
        isRead: true,
        readAt: new Date().toISOString(),
        readBy: req.employee.uid,
    });
    res.json({ ok: true });
});
router.post('/mark-all-read', (0, rbac_1.requirePermission)('dashboard:view'), async (req, res) => {
    const snap = await firebase_1.db.collection('notifications').where('isRead', '==', false).get();
    const batch = firebase_1.db.batch();
    const now = new Date().toISOString();
    snap.docs.forEach((d) => batch.update(d.ref, { isRead: true, readAt: now, readBy: req.employee.uid }));
    await batch.commit();
    res.json({ markedCount: snap.size });
});
exports.default = router;
