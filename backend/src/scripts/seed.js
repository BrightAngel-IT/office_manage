"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const firebase_1 = require("../config/firebase");
const permissions_1 = require("../config/permissions");
async function seed() {
    console.log('--- Seeding FEMS Firestore Defaults & Initial Super Admin ---');
    const now = new Date().toISOString();
    // 1. Seed Roles
    const roleBatch = firebase_1.db.batch();
    Object.keys(permissions_1.DEFAULT_ROLES).forEach((key) => {
        const def = permissions_1.DEFAULT_ROLES[key];
        roleBatch.set(firebase_1.db.collection('roles').doc(key), { ...def, updatedAt: now }, { merge: true });
    });
    await roleBatch.commit();
    console.log('✓ Seeded 6 RBAC roles');
    // 2. Seed Default Application Stages (if empty)
    const existingStages = await firebase_1.db.collection('applicationStages').limit(1).get();
    if (existingStages.empty) {
        const stageBatch = firebase_1.db.batch();
        permissions_1.DEFAULT_APPLICATION_STAGES.forEach((s) => {
            const ref = firebase_1.db.collection('applicationStages').doc(`default_${s.key}`);
            stageBatch.set(ref, {
                id: ref.id,
                ...s,
                country: 'default',
                jobCategory: 'default',
                updatedAt: now,
            });
        });
        await stageBatch.commit();
        console.log('✓ Seeded 16 default application workflow stages');
    }
    // 3. Seed Government Portals (if empty)
    const existingPortals = await firebase_1.db.collection('governmentPortals').limit(1).get();
    if (existingPortals.empty) {
        const portalBatch = firebase_1.db.batch();
        permissions_1.DEFAULT_GOVERNMENT_PORTALS.forEach((p, idx) => {
            const ref = firebase_1.db.collection('governmentPortals').doc(`portal_${idx + 1}`);
            portalBatch.set(ref, { id: ref.id, ...p, createdAt: now, updatedAt: now });
        });
        await portalBatch.commit();
        console.log('✓ Seeded 5 Sri Lankan official government portals');
    }
    // 4. Seed Countries (if empty)
    const existingCountries = await firebase_1.db.collection('countries').limit(1).get();
    if (existingCountries.empty) {
        const countryBatch = firebase_1.db.batch();
        permissions_1.DEFAULT_COUNTRIES.forEach((c) => {
            countryBatch.set(firebase_1.db.collection('countries').doc(c.code), c, { merge: true });
        });
        await countryBatch.commit();
        console.log('✓ Seeded default destination countries');
    }
    // 5. Seed Initial Super Admin (configurable via env vars)
    const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@brightangle.lk';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@FEMS2026!';
    const adminName = process.env.SEED_ADMIN_NAME || 'System Super Admin';
    let uid;
    try {
        const existingUser = await firebase_1.firebaseAuth.getUserByEmail(adminEmail);
        uid = existingUser.uid;
        console.log(`ℹ Firebase Auth user ${adminEmail} already exists (${uid})`);
    }
    catch {
        const created = await firebase_1.firebaseAuth.createUser({
            email: adminEmail,
            password: adminPassword,
            displayName: adminName,
        });
        uid = created.uid;
        console.log(`✓ Created Firebase Auth Super Admin: ${adminEmail} / ${adminPassword}`);
    }
    await firebase_1.firebaseAuth.setCustomUserClaims(uid, { role: 'office_staff', internalEmployee: true });
    await firebase_1.db.collection('employees').doc(uid).set({
        uid,
        email: adminEmail,
        fullName: adminName,
        designation: 'Office Administrator',
        department: 'Office Operations',
        role: 'office_staff',
        isActive: true,
        twoFactorEnabled: false,
        createdAt: now,
        updatedAt: now,
    }, { merge: true });
    console.log(`✓ Synced Super Admin employee profile in Firestore (${uid})`);
    console.log('--- Seed complete! ---');
    process.exit(0);
}
seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
