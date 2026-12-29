import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'management-6fc0c.firebaseapp.com',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'management-6fc0c',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'management-6fc0c.firebasestorage.app',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};
export const isFirebaseWebConfigured = Boolean(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('REPLACE_WITH_'));
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
