"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
const auth_1 = require("../middleware/auth");
const rbac_1 = require("../middleware/rbac");
const permissions_1 = require("../config/permissions");
const exportService_1 = require("../services/exportService");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
async function buildReportData(reportType) {
    const [appsSnap, docsSnap, paySnap, joSnap, empSnap] = await Promise.all([
        firebase_1.db.collection('applicants').where('isArchived', '==', false).get(),
        firebase_1.db.collection('applicantDocuments').where('isLatest', '==', true).get(),
        firebase_1.db.collection('payments').get(),
        firebase_1.db.collection('jobOrders').get(),
        firebase_1.db.collection('employees').get(),
    ]);
    const applicants = appsSnap.docs.map((d) => d.data());
    const documents = docsSnap.docs.map((d) => d.data());
    const payments = paySnap.docs.map((d) => d.data());
    const jobOrders = joSnap.docs.map((d) => d.data());
    const employees = empSnap.docs.map((d) => d.data());
    switch (reportType) {
        case 'country_wise': {
            const map = new Map();
            for (const a of applicants) {
                const c = a.employment?.destinationCountry || 'Unassigned';
                const cur = map.get(c) || { total: 0, processing: 0, departed: 0, cancelled: 0 };
                cur.total++;
                if (a.currentStage === 'departed' || a.currentStage === 'post_departure_followup')
                    cur.departed++;
                else if (a.currentStage === 'rejected_cancelled')
                    cur.cancelled++;
                else
                    cur.processing++;
                map.set(c, cur);
            }
            return {
                title: 'Country-wise Applicants Report',
                subtitle: `Total Countries: ${map.size}`,
                columns: [
                    { header: 'Destination Country', key: 'country', width: 24 },
                    { header: 'Total Applicants', key: 'total', width: 18 },
                    { header: 'In Processing', key: 'processing', width: 18 },
                    { header: 'Departed', key: 'departed', width: 16 },
                    { header: 'Cancelled', key: 'cancelled', width: 16 },
                ],
                rows: Array.from(map.entries()).map(([country, v]) => ({ country, ...v })),
            };
        }
        case 'job_category': {
            const map = new Map();
            applicants.forEach((a) => {
                const cat = a.employment?.jobCategory || 'Unspecified';
                map.set(cat, (map.get(cat) || 0) + 1);
            });
            return {
                title: 'Job Category Statistics Report',
                subtitle: `Total Categories: ${map.size}`,
                columns: [
                    { header: 'Job Category', key: 'category', width: 28 },
                    { header: 'Applicant Count', key: 'count', width: 20 },
                ],
                rows: Array.from(map.entries())
                    .map(([category, count]) => ({ category, count }))
                    .sort((a, b) => b.count - a.count),
            };
        }
        case 'application_status': {
            const map = new Map();
            applicants.forEach((a) => map.set(a.currentStage, (map.get(a.currentStage) || 0) + 1));
            return {
                title: 'Application Status Summary Report',
                subtitle: `Total Active Applicants: ${applicants.length}`,
                columns: [
                    { header: 'Workflow Stage', key: 'stage', width: 32 },
                    { header: 'Applicant Count', key: 'count', width: 20 },
                ],
                rows: Array.from(map.entries()).map(([stage, count]) => ({ stage, count })),
            };
        }
        case 'departed': {
            const filtered = applicants.filter((a) => a.currentStage === 'departed' || a.currentStage === 'post_departure_followup');
            return {
                title: 'Departed Applicants Report',
                subtitle: `Total Departed: ${filtered.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Full Name', key: 'name', width: 26 },
                    { header: 'Passport', key: 'passport', width: 16 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Job Category', key: 'category', width: 20 },
                    { header: 'Employer', key: 'employer', width: 22 },
                    { header: 'Updated', key: 'updated', width: 16 },
                ],
                rows: filtered.map((a) => ({
                    ref: a.referenceNumber,
                    name: a.personal.fullName,
                    passport: a.passport.number,
                    country: a.employment.destinationCountry,
                    category: a.employment.jobCategory,
                    employer: a.employment.employerName || '-',
                    updated: a.currentStageUpdatedAt.slice(0, 10),
                })),
            };
        }
        case 'pending_applications': {
            const filtered = applicants.filter((a) => a.currentStage !== 'departed' && a.currentStage !== 'rejected_cancelled');
            return {
                title: 'Pending Applications Report',
                subtitle: `Total Pending: ${filtered.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Full Name', key: 'name', width: 24 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Current Stage', key: 'stage', width: 24 },
                    { header: 'Assigned Officer', key: 'officer', width: 22 },
                    { header: 'Last Updated', key: 'updated', width: 16 },
                ],
                rows: filtered.map((a) => ({
                    ref: a.referenceNumber,
                    name: a.personal.fullName,
                    country: a.employment.destinationCountry,
                    stage: a.currentStage,
                    officer: a.employment.assignedOfficerName || '-',
                    updated: a.updatedAt.slice(0, 10),
                })),
            };
        }
        case 'missing_documents': {
            const docsByApp = new Map();
            documents.forEach((d) => {
                const s = docsByApp.get(d.applicantId) || new Set();
                s.add(d.category);
                docsByApp.set(d.applicantId, s);
            });
            const rows = [];
            for (const a of applicants) {
                if (a.currentStage === 'departed' || a.currentStage === 'rejected_cancelled')
                    continue;
                const have = docsByApp.get(a.id) || new Set();
                const missing = permissions_1.REQUIRED_DOCUMENT_CATEGORIES.filter((c) => !have.has(c));
                if (missing.length > 0) {
                    rows.push({
                        ref: a.referenceNumber,
                        name: a.personal.fullName,
                        country: a.employment.destinationCountry,
                        missingCount: missing.length,
                        missingList: missing.join(', '),
                    });
                }
            }
            return {
                title: 'Missing Required Documents Report',
                subtitle: `Applicants With Missing Documents: ${rows.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Applicant Name', key: 'name', width: 24 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Missing Count', key: 'missingCount', width: 15 },
                    { header: 'Missing Categories', key: 'missingList', width: 48 },
                ],
                rows,
            };
        }
        case 'expired_documents': {
            const now = Date.now();
            const soon = now + 30 * 24 * 60 * 60 * 1000;
            const rows = documents
                .filter((d) => d.expiryDate && new Date(d.expiryDate).getTime() <= soon)
                .map((d) => ({
                ref: d.applicantRef || '-',
                name: d.applicantName || '-',
                category: d.category,
                fileName: d.fileName,
                expiryDate: d.expiryDate,
                status: new Date(d.expiryDate).getTime() <= now ? 'EXPIRED' : 'EXPIRING SOON',
            }));
            return {
                title: 'Expired & Expiring Documents Report',
                subtitle: `Total Flagged Documents (<=30 days): ${rows.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Applicant', key: 'name', width: 24 },
                    { header: 'Category', key: 'category', width: 22 },
                    { header: 'File', key: 'fileName', width: 24 },
                    { header: 'Expiry Date', key: 'expiryDate', width: 16 },
                    { header: 'Status', key: 'status', width: 16 },
                ],
                rows,
            };
        }
        case 'payment_collection': {
            return {
                title: 'Payment Collection Report',
                subtitle: `Total Transactions: ${payments.length}`,
                columns: [
                    { header: 'Receipt No', key: 'receipt', width: 18 },
                    { header: 'Date', key: 'date', width: 14 },
                    { header: 'Applicant Ref', key: 'ref', width: 18 },
                    { header: 'Applicant Name', key: 'name', width: 24 },
                    { header: 'Method', key: 'method', width: 15 },
                    { header: 'Amount', key: 'amount', width: 18 },
                    { header: 'Collected By', key: 'collectedBy', width: 20 },
                ],
                rows: payments.map((p) => ({
                    receipt: p.receiptNumber,
                    date: String(p.paymentDate || '').slice(0, 10),
                    ref: p.applicantRef,
                    name: p.applicantName,
                    method: p.paymentMethod,
                    amount: `${p.currency || 'LKR'} ${Number(p.amount || 0).toLocaleString()}`,
                    collectedBy: p.collectedByName,
                })),
            };
        }
        case 'outstanding_payments': {
            const filtered = applicants.filter((a) => (a.financial?.outstandingBalance || 0) > 0 && a.currentStage !== 'rejected_cancelled');
            return {
                title: 'Outstanding Payments Report',
                subtitle: `Applicants With Balance Due: ${filtered.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Applicant Name', key: 'name', width: 24 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Payable', key: 'payable', width: 16 },
                    { header: 'Paid', key: 'paid', width: 16 },
                    { header: 'Outstanding', key: 'balance', width: 16 },
                ],
                rows: filtered.map((a) => ({
                    ref: a.referenceNumber,
                    name: a.personal.fullName,
                    country: a.employment.destinationCountry,
                    payable: `${a.financial.currency} ${a.financial.totalPayable.toLocaleString()}`,
                    paid: `${a.financial.currency} ${a.financial.amountPaid.toLocaleString()}`,
                    balance: `${a.financial.currency} ${a.financial.outstandingBalance.toLocaleString()}`,
                })),
            };
        }
        case 'employee_performance': {
            const rows = employees.map((e) => {
                const assigned = applicants.filter((a) => a.employment?.assignedOfficerId === e.uid);
                const departed = assigned.filter((a) => a.currentStage === 'departed' || a.currentStage === 'post_departure_followup');
                const collected = payments
                    .filter((p) => p.collectedBy === e.uid)
                    .reduce((s, p) => s + Number(p.amount || 0), 0);
                return {
                    name: e.fullName,
                    role: e.role,
                    assignedCount: assigned.length,
                    departedCount: departed.length,
                    paymentsCollected: collected.toLocaleString(),
                    status: e.isActive ? 'Active' : 'Inactive',
                };
            });
            return {
                title: 'Employee Performance Report',
                subtitle: `Total Employees: ${rows.length}`,
                columns: [
                    { header: 'Employee Name', key: 'name', width: 24 },
                    { header: 'Role', key: 'role', width: 20 },
                    { header: 'Assigned Applicants', key: 'assignedCount', width: 20 },
                    { header: 'Departed Placements', key: 'departedCount', width: 20 },
                    { header: 'Payments Collected', key: 'paymentsCollected', width: 20 },
                    { header: 'Status', key: 'status', width: 14 },
                ],
                rows,
            };
        }
        case 'job_orders': {
            return {
                title: 'Job Orders Summary Report',
                subtitle: `Total Job Orders: ${jobOrders.length}`,
                columns: [
                    { header: 'Job Order No', key: 'code', width: 18 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Employer', key: 'employer', width: 24 },
                    { header: 'Category', key: 'category', width: 20 },
                    { header: 'Vacancies', key: 'vacancies', width: 12 },
                    { header: 'Approved Fee Limit', key: 'feeLimit', width: 20 },
                    { header: 'Expiry', key: 'expiry', width: 14 },
                    { header: 'Status', key: 'status', width: 14 },
                ],
                rows: jobOrders.map((j) => ({
                    code: j.jobOrderNumber,
                    country: j.country,
                    employer: j.employerName,
                    category: j.jobCategory,
                    vacancies: j.vacancies,
                    feeLimit: `${j.approvedFeeCurrency || 'LKR'} ${Number(j.approvedFeeLimit || 0).toLocaleString()}`,
                    expiry: j.expiryDate || '-',
                    status: j.status,
                })),
            };
        }
        case 'total_applicants':
        default: {
            return {
                title: 'Total Applicants Register',
                subtitle: `Total Active Applicants: ${applicants.length}`,
                columns: [
                    { header: 'Ref No', key: 'ref', width: 20 },
                    { header: 'Full Name', key: 'name', width: 24 },
                    { header: 'NIC', key: 'nic', width: 16 },
                    { header: 'Passport', key: 'passport', width: 16 },
                    { header: 'Country', key: 'country', width: 18 },
                    { header: 'Category', key: 'category', width: 20 },
                    { header: 'Stage', key: 'stage', width: 22 },
                    { header: 'Registered', key: 'registered', width: 14 },
                ],
                rows: applicants.map((a) => ({
                    ref: a.referenceNumber,
                    name: a.personal.fullName,
                    nic: a.personal.nicNumber,
                    passport: a.passport.number,
                    country: a.employment.destinationCountry,
                    category: a.employment.jobCategory,
                    stage: a.currentStage,
                    registered: a.createdAt.slice(0, 10),
                })),
            };
        }
    }
}
router.get('/:type', (0, rbac_1.requirePermission)('reports:view'), async (req, res) => {
    const report = await buildReportData(req.params.type);
    res.json(report);
});
router.get('/:type/export/:format', (0, rbac_1.requirePermission)('reports:export'), async (req, res) => {
    const { type, format } = req.params;
    const report = await buildReportData(type);
    if (format === 'excel') {
        await (0, exportService_1.sendExcelReport)(res, `FEMS-Report-${type}-${Date.now()}.xlsx`, report.title, report.columns, report.rows);
        return;
    }
    if (format === 'pdf') {
        (0, exportService_1.sendPdfTableReport)(res, `FEMS-Report-${type}-${Date.now()}.pdf`, report.title, report.subtitle, report.columns, report.rows);
        return;
    }
    res.status(400).json({ error: 'Use excel or pdf format.' });
});
exports.default = router;
