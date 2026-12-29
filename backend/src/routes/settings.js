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
// Get countries list
router.get('/countries', (0, rbac_1.requirePermission)('dashboard:view'), async (_req, res) => {
    const snap = await firebase_1.db.collection('countries').get();
    if (snap.empty) {
        res.json({ countries: permissions_1.DEFAULT_COUNTRIES });
        return;
    }
    const countries = snap.docs
        .map((d) => d.data())
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    res.json({ countries });
});
router.post('/countries', (0, rbac_1.requirePermission)('settings:manage'), async (req, res) => {
    const { code, name, currency, region } = req.body || {};
    if (!code || !name) {
        res.status(400).json({ error: 'code and name are required' });
        return;
    }
    const id = String(code).trim().toUpperCase();
    const payload = { code: id, name: name.trim(), currency: currency || 'USD', region: region || 'Other' };
    await firebase_1.db.collection('countries').doc(id).set(payload, { merge: true });
    res.status(201).json({ country: payload });
});
// Get general agency settings & data retention policies
router.get('/general', (0, rbac_1.requirePermission)('dashboard:view'), async (_req, res) => {
    const snap = await firebase_1.db.collection('systemSettings').doc('general').get();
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
router.put('/general', (0, rbac_1.requirePermission)('settings:manage'), async (req, res) => {
    const payload = {
        ...req.body,
        updatedAt: new Date().toISOString(),
        updatedBy: req.employee.uid,
    };
    await firebase_1.db.collection('systemSettings').doc('general').set(payload, { merge: true });
    await (0, auditService_1.writeAuditLog)({
        employee: req.employee,
        action: 'settings.general_updated',
        entityType: 'settings',
        entityId: 'general',
        entityLabel: payload.agencyName || 'General Settings',
        details: req.body || {},
        ipAddress: req.ip,
    });
    res.json({ settings: payload });
});
exports.default = router;
