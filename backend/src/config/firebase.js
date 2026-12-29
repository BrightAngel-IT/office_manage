"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.messaging = exports.storage = exports.db = exports.firebaseAuth = void 0;
exports.initFirebase = initFirebase;
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
let initialized = false;
function initFirebase() {
    if (initialized && firebase_admin_1.default.apps.length > 0) {
        return firebase_admin_1.default.app();
    }
    let credential;
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
        const jsonStr = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
        const serviceAccount = JSON.parse(jsonStr);
        credential = firebase_admin_1.default.credential.cert(serviceAccount);
    }
    else {
        const relPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
            '../management-6fc0c-firebase-adminsdk-fbsvc-cb1212b06a.json';
        const resolvedPath = path_1.default.isAbsolute(relPath) ? relPath : path_1.default.resolve(process.cwd(), relPath);
        if (!fs_1.default.existsSync(resolvedPath)) {
            throw new Error(`Firebase service account file not found at ${resolvedPath}. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.`);
        }
        const serviceAccount = JSON.parse(fs_1.default.readFileSync(resolvedPath, 'utf8'));
        credential = firebase_admin_1.default.credential.cert(serviceAccount);
    }
    const app = firebase_admin_1.default.initializeApp({
        credential,
        projectId: process.env.FIREBASE_PROJECT_ID || 'management-6fc0c',
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'management-6fc0c.firebasestorage.app',
    });
    initialized = true;
    return app;
}
initFirebase();
exports.firebaseAuth = firebase_admin_1.default.auth();
exports.db = firebase_admin_1.default.firestore();
exports.storage = firebase_admin_1.default.storage();
exports.messaging = firebase_admin_1.default.messaging();
exports.db.settings({ ignoreUndefinedProperties: true });
