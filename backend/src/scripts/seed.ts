import dotenv from 'dotenv';
dotenv.config();

import { db, firebaseAuth } from '../config/firebase';
import {
  DEFAULT_APPLICATION_STAGES,
  DEFAULT_COUNTRIES,
  DEFAULT_GOVERNMENT_PORTALS,
  DEFAULT_ROLES,
} from '../config/permissions';
import { RoleKey } from '../types';

async function seed() {
  console.log('--- Seeding FEMS Firestore Defaults & Initial Super Admin ---');
  const now = new Date().toISOString();

  // 1. Seed Roles
  const roleBatch = db.batch();
  (Object.keys(DEFAULT_ROLES) as RoleKey[]).forEach((key) => {
    const def = DEFAULT_ROLES[key];
    roleBatch.set(
      db.collection('roles').doc(key),
      { ...def, updatedAt: now },
      { merge: true }
    );
  });
  await roleBatch.commit();
  console.log('✓ Seeded 6 RBAC roles');

  // 2. Seed Default Application Stages (if empty)
  const existingStages = await db.collection('applicationStages').limit(1).get();
  if (existingStages.empty) {
    const stageBatch = db.batch();
    DEFAULT_APPLICATION_STAGES.forEach((s) => {
      const ref = db.collection('applicationStages').doc(`default_${s.key}`);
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
  const existingPortals = await db.collection('governmentPortals').limit(1).get();
  if (existingPortals.empty) {
    const portalBatch = db.batch();
    DEFAULT_GOVERNMENT_PORTALS.forEach((p, idx) => {
      const ref = db.collection('governmentPortals').doc(`portal_${idx + 1}`);
      portalBatch.set(ref, { id: ref.id, ...p, createdAt: now, updatedAt: now });
    });
    await portalBatch.commit();
    console.log('✓ Seeded 5 Sri Lankan official government portals');
  }

  // 4. Seed Countries (if empty)
  const existingCountries = await db.collection('countries').limit(1).get();
  if (existingCountries.empty) {
    const countryBatch = db.batch();
    DEFAULT_COUNTRIES.forEach((c) => {
      countryBatch.set(db.collection('countries').doc(c.code), c, { merge: true });
    });
    await countryBatch.commit();
    console.log('✓ Seeded default destination countries');
  }

  // 5. Seed Initial Super Admin (configurable via env vars)
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@brightangle.lk';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@FEMS2026!';
  const adminName = process.env.SEED_ADMIN_NAME || 'System Super Admin';

  let uid: string;
  try {
    const existingUser = await firebaseAuth.getUserByEmail(adminEmail);
    uid = existingUser.uid;
    console.log(`ℹ Firebase Auth user ${adminEmail} already exists (${uid})`);
  } catch {
    const created = await firebaseAuth.createUser({
      email: adminEmail,
      password: adminPassword,
      displayName: adminName,
    });
    uid = created.uid;
    console.log(`✓ Created Firebase Auth Super Admin: ${adminEmail} / ${adminPassword}`);
  }

  await firebaseAuth.setCustomUserClaims(uid, { role: 'super_admin', internalEmployee: true });
  await db.collection('employees').doc(uid).set(
    {
      uid,
      email: adminEmail,
      fullName: adminName,
      designation: 'Managing Director',
      department: 'Executive Management',
      role: 'super_admin',
      isActive: true,
      twoFactorEnabled: false,
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );
  console.log(`✓ Synced Super Admin employee profile in Firestore (${uid})`);
  console.log('--- Seed complete! ---');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
