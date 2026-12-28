import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

let initialized = false;

export function initFirebase(): admin.app.App {
  if (initialized && admin.apps.length > 0) {
    return admin.app();
  }

  let credential: admin.credential.Credential;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
    const jsonStr = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(jsonStr);
    credential = admin.credential.cert(serviceAccount);
  } else {
    const relPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      '../management-6fc0c-firebase-adminsdk-fbsvc-cb1212b06a.json';
    const resolvedPath = path.isAbsolute(relPath) ? relPath : path.resolve(process.cwd(), relPath);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(
        `Firebase service account file not found at ${resolvedPath}. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.`
      );
    }

    const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
    credential = admin.credential.cert(serviceAccount);
  }

  const app = admin.initializeApp({
    credential,
    projectId: process.env.FIREBASE_PROJECT_ID || 'management-6fc0c',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'management-6fc0c.firebasestorage.app',
  });

  initialized = true;
  return app;
}

initFirebase();

export const firebaseAuth = admin.auth();
export const db = admin.firestore();
export const storage = admin.storage();
export const messaging = admin.messaging();

db.settings({ ignoreUndefinedProperties: true });
