"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateNextSequence = generateNextSequence;
exports.buildSearchKeywords = buildSearchKeywords;
const firebase_1 = require("../config/firebase");
async function generateNextSequence(counterKey) {
    const year = new Date().getFullYear();
    const counterDocRef = firebase_1.db.collection('systemSettings').doc('counters');
    const fieldKey = `${counterKey}_${year}`;
    const nextVal = await firebase_1.db.runTransaction(async (tx) => {
        const snap = await tx.get(counterDocRef);
        const data = snap.exists ? snap.data() || {} : {};
        const current = typeof data[fieldKey] === 'number' ? data[fieldKey] : 0;
        const next = current + 1;
        tx.set(counterDocRef, { [fieldKey]: next, updatedAt: new Date().toISOString() }, { merge: true });
        return next;
    });
    const padded = String(nextVal).padStart(5, '0');
    const prefix = process.env.AGENCY_PREFIX || 'TE-FE';
    switch (counterKey) {
        case 'applicant':
            return `${prefix}-${year}-${padded}`;
        case 'receipt':
            return `RCP-${year}-${padded}`;
        case 'invoice':
            return `INV-${year}-${padded}`;
        case 'jobOrder':
            return `JO-${year}-${padded}`;
    }
}
function buildSearchKeywords(parts) {
    const set = new Set();
    for (const part of parts) {
        if (!part)
            continue;
        const cleaned = part.toLowerCase().trim();
        if (!cleaned)
            continue;
        set.add(cleaned);
        for (const token of cleaned.split(/[\s\-_/]+/)) {
            if (token.length >= 2)
                set.add(token);
        }
    }
    return Array.from(set);
}
