"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runNotificationScan = runNotificationScan;
const firebase_1 = require("../config/firebase");
const permissions_1 = require("../config/permissions");
function daysUntil(dateStr) {
    if (!dateStr)
        return null;
    const target = new Date(dateStr).getTime();
    if (Number.isNaN(target))
        return null;
    return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}
async function runNotificationScan() {
    const now = new Date().toISOString();
    const candidates = [];
    const [applicantsSnap, docsSnap, fbrSnap, jobOrdersSnap, existingSnap] = await Promise.all([
        firebase_1.db.collection('applicants').where('isArchived', '==', false).get(),
        firebase_1.db.collection('applicantDocuments').where('isLatest', '==', true).get(),
        firebase_1.db.collection('familyBackgroundReports').get(),
        firebase_1.db.collection('jobOrders').where('status', '==', 'open').get(),
        firebase_1.db.collection('notifications').where('isRead', '==', false).get(),
    ]);
    const existingKeys = new Set(existingSnap.docs.map((d) => String(d.data().dedupeKey || '')));
    const docsByApplicant = new Map();
    for (const d of docsSnap.docs) {
        const data = d.data();
        const list = docsByApplicant.get(data.applicantId) || [];
        list.push(data);
        docsByApplicant.set(data.applicantId, list);
        const rem = daysUntil(data.expiryDate);
        if (rem !== null && rem <= 30) {
            const type = data.category === 'Medical Reports'
                ? 'medical_expiring'
                : data.category === 'Police Clearance Reports'
                    ? 'police_expiring'
                    : data.category === 'Passport Documents'
                        ? 'passport_expiring'
                        : 'document_expiring';
            candidates.push({
                type,
                severity: rem <= 0 ? 'critical' : rem <= 14 ? 'warning' : 'info',
                title: rem <= 0 ? `${data.category} Expired` : `${data.category} Expiring Soon`,
                message: `${data.applicantName || data.applicantId}: ${data.fileName} ${rem <= 0 ? `expired ${Math.abs(rem)} day(s) ago` : `expires in ${rem} day(s)`}.`,
                entityType: 'applicant',
                entityId: data.applicantId,
                entityLabel: data.applicantRef || data.applicantId,
                dedupeKey: `doc_${data.id}_${rem <= 0 ? 'expired' : 'soon'}`,
            });
        }
    }
    for (const aDoc of applicantsSnap.docs) {
        const a = aDoc.data();
        const active = a.currentStage !== 'departed' && a.currentStage !== 'rejected_cancelled';
        if (!active)
            continue;
        // 1. Passport expiry (within 180 days)
        const pDays = daysUntil(a.passport?.expiryDate);
        if (pDays !== null && pDays <= 180) {
            candidates.push({
                type: 'passport_expiring',
                severity: pDays <= 30 ? 'critical' : 'warning',
                title: pDays <= 0 ? 'Passport Expired' : 'Passport Expiring Within 6 Months',
                message: `${a.personal.fullName} (${a.referenceNumber}) passport ${a.passport.number} ${pDays <= 0 ? 'has expired' : `expires in ${pDays} days`}.`,
                entityType: 'applicant',
                entityId: a.id,
                entityLabel: a.referenceNumber,
                dedupeKey: `passport_${a.id}_${pDays <= 0 ? 'exp' : '6m'}`,
            });
        }
        // 2. Pending payments
        if ((a.financial?.outstandingBalance || 0) > 0) {
            candidates.push({
                type: 'pending_payment',
                severity: 'info',
                title: 'Outstanding Payment Balance',
                message: `${a.personal.fullName} (${a.referenceNumber}) has an outstanding balance of ${a.financial.currency} ${a.financial.outstandingBalance.toLocaleString()}.`,
                entityType: 'applicant',
                entityId: a.id,
                entityLabel: a.referenceNumber,
                dedupeKey: `payment_${a.id}_${a.financial.outstandingBalance}`,
            });
        }
        // 3. Pending visa
        if (a.currentStage === 'visa_processing') {
            const stageAge = Math.floor((Date.now() - new Date(a.currentStageUpdatedAt || a.updatedAt).getTime()) / (1000 * 60 * 60 * 24));
            if (stageAge >= 14) {
                candidates.push({
                    type: 'pending_visa',
                    severity: 'warning',
                    title: 'Visa Processing Delayed',
                    message: `${a.personal.fullName} (${a.referenceNumber}) has been in Visa Processing for ${stageAge} days.`,
                    entityType: 'applicant',
                    entityId: a.id,
                    entityLabel: a.referenceNumber,
                    dedupeKey: `visa_delay_${a.id}`,
                });
            }
        }
        // 4. Stalled application (>21 days no update)
        const lastUpdDays = Math.floor((Date.now() - new Date(a.updatedAt).getTime()) / (1000 * 60 * 60 * 24));
        if (lastUpdDays >= 21) {
            candidates.push({
                type: 'stalled_application',
                severity: 'warning',
                title: 'Application With No Recent Progress',
                message: `${a.personal.fullName} (${a.referenceNumber}) has had no activity for ${lastUpdDays} days.`,
                entityType: 'applicant',
                entityId: a.id,
                entityLabel: a.referenceNumber,
                dedupeKey: `stalled_${a.id}`,
            });
        }
        // 5. Missing core documents (after initial registration)
        if (a.currentStage !== 'new_applicant' && a.currentStage !== 'initial_registration') {
            const uploadedCats = new Set((docsByApplicant.get(a.id) || []).map((d) => d.category));
            const missing = permissions_1.REQUIRED_DOCUMENT_CATEGORIES.filter((cat) => !uploadedCats.has(cat));
            if (missing.length > 0) {
                candidates.push({
                    type: 'missing_documents',
                    severity: 'info',
                    title: 'Missing Required Documents',
                    message: `${a.personal.fullName} (${a.referenceNumber}) is missing ${missing.length} required document(s): ${missing.slice(0, 3).join(', ')}.`,
                    entityType: 'applicant',
                    entityId: a.id,
                    entityLabel: a.referenceNumber,
                    dedupeKey: `missing_docs_${a.id}_${missing.length}`,
                });
            }
        }
    }
    // 6. Pending FBR
    for (const fDoc of fbrSnap.docs) {
        const f = fDoc.data();
        if (f.isApplicable && (f.verificationStatus === 'pending' || f.verificationStatus === 'submitted')) {
            candidates.push({
                type: 'pending_fbr',
                severity: 'warning',
                title: 'Pending Family Background Report',
                message: `FBR for ${f.applicantName || f.applicantId} (${f.applicantRef || ''}) is currently ${f.verificationStatus}.`,
                entityType: 'fbr',
                entityId: f.applicantId,
                entityLabel: f.applicantRef || f.id,
                dedupeKey: `fbr_${f.id}_${f.verificationStatus}`,
            });
        }
    }
    // 7. Job order expiry
    for (const joDoc of jobOrdersSnap.docs) {
        const jo = joDoc.data();
        const rem = daysUntil(jo.expiryDate);
        if (rem !== null && rem <= 30) {
            candidates.push({
                type: 'job_order_expiring',
                severity: rem <= 7 ? 'critical' : 'warning',
                title: rem <= 0 ? 'Job Order Expired' : 'Job Order Expiring Soon',
                message: `Job Order ${jo.jobOrderNumber} (${jo.employerName} - ${jo.country}) ${rem <= 0 ? 'has expired' : `expires in ${rem} day(s)`}.`,
                entityType: 'job_order',
                entityId: jo.id,
                entityLabel: jo.jobOrderNumber,
                dedupeKey: `jo_${jo.id}_${rem <= 0 ? 'exp' : 'soon'}`,
            });
        }
    }
    let created = 0;
    const batch = firebase_1.db.batch();
    for (const c of candidates) {
        if (existingKeys.has(c.dedupeKey))
            continue;
        const ref = firebase_1.db.collection('notifications').doc();
        batch.set(ref, {
            ...c,
            id: ref.id,
            isRead: false,
            createdAt: now,
        });
        existingKeys.add(c.dedupeKey);
        created++;
        if (created >= 400)
            break;
    }
    if (created > 0) {
        await batch.commit();
    }
    return { created, totalActive: existingKeys.size };
}
