import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/firebase';
import { authenticate } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { writeAuditLog } from '../services/auditService';
import { buildSearchKeywords, generateNextSequence } from '../services/referenceService';
import { sendExcelReport, sendPdfTableReport } from '../services/exportService';
import { ApplicantRecord } from '../types';

const router = Router();
router.use(authenticate);

const applicantSchema = z.object({
  personal: z.object({
    fullName: z.string().min(2),
    nicNumber: z.string().min(5),
    dateOfBirth: z.string().min(4),
    gender: z.enum(['male', 'female', 'other']),
    nationality: z.string().default('Sri Lankan'),
    maritalStatus: z.enum(['single', 'married', 'divorced', 'widowed']).default('single'),
  }),
  contact: z.object({
    primaryPhone: z.string().min(7),
    whatsappNumber: z.string().optional(),
    email: z.string().email().optional().or(z.literal('')),
    permanentAddress: z.string().min(3),
    district: z.string().min(2),
  }),
  passport: z.object({
    number: z.string().min(4),
    issueDate: z.string().optional(),
    expiryDate: z.string().optional(),
    issuingAuthority: z.string().optional(),
  }),
  educationExperience: z
    .object({
      educationalQualifications: z.string().optional(),
      professionalQualifications: z.string().optional(),
      previousEmployment: z.string().optional(),
      workExperienceYears: z.coerce.number().min(0).optional(),
      skills: z.array(z.string()).optional(),
      languages: z.array(z.string()).optional(),
    })
    .optional(),
  employment: z.object({
    destinationCountry: z.string().min(2),
    jobCategory: z.string().min(2),
    employerId: z.string().optional(),
    employerName: z.string().optional(),
    jobOrderId: z.string().optional(),
    jobOrderNumber: z.string().optional(),
    expectedSalary: z.coerce.number().min(0).optional(),
    salaryCurrency: z.string().optional(),
    contractPeriodMonths: z.coerce.number().min(1).optional(),
    assignedOfficerId: z.string().optional(),
    assignedOfficerName: z.string().optional(),
  }),
  financial: z
    .object({
      approvedMaxCharge: z.coerce.number().min(0).default(0),
      totalPayable: z.coerce.number().min(0).default(0),
      currency: z.string().default('LKR'),
      feeSourceNote: z.string().optional(),
    })
    .optional(),
  internalNotes: z.string().optional(),
});

// Check duplicate applicant by NIC or Passport
router.get('/check-duplicate', requirePermission('applicants:read'), async (req, res) => {
  const nic = String(req.query.nic || '').trim().toUpperCase();
  const passport = String(req.query.passport || '').trim().toUpperCase();
  const excludeId = String(req.query.excludeId || '').trim();

  const duplicates: Array<{ id: string; referenceNumber: string; fullName: string; matchedOn: string }> = [];

  if (nic) {
    const snap = await db.collection('applicants').where('personal.nicNumber', '==', nic).get();
    snap.docs.forEach((d) => {
      if (d.id !== excludeId) {
        const data = d.data() as ApplicantRecord;
        duplicates.push({
          id: d.id,
          referenceNumber: data.referenceNumber,
          fullName: data.personal.fullName,
          matchedOn: 'NIC Number',
        });
      }
    });
  }

  if (passport) {
    const snap = await db.collection('applicants').where('passport.number', '==', passport).get();
    snap.docs.forEach((d) => {
      if (d.id !== excludeId && !duplicates.some((x) => x.id === d.id)) {
        const data = d.data() as ApplicantRecord;
        duplicates.push({
          id: d.id,
          referenceNumber: data.referenceNumber,
          fullName: data.personal.fullName,
          matchedOn: 'Passport Number',
        });
      }
    });
  }

  res.json({ isDuplicate: duplicates.length > 0, duplicates });
});

// List applicants with search, filters, and pagination
router.get('/', requirePermission('applicants:read'), async (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const country = String(req.query.country || '').trim();
  const stage = String(req.query.stage || '').trim();
  const officerId = String(req.query.officerId || '').trim();
  const dateFrom = String(req.query.dateFrom || '').trim();
  const dateTo = String(req.query.dateTo || '').trim();
  const includeArchived = req.query.includeArchived === 'true';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  let query: FirebaseFirestore.Query = db.collection('applicants');
  if (!includeArchived) {
    query = query.where('isArchived', '==', false);
  }

  const snap = await query.get();
  let items = snap.docs.map((d) => d.data() as ApplicantRecord);

  if (country) {
    items = items.filter((a) => a.employment?.destinationCountry === country);
  }
  if (stage) {
    items = items.filter((a) => a.currentStage === stage);
  }
  if (officerId) {
    items = items.filter(
      (a) => a.employment?.assignedOfficerId === officerId || a.assignedEmployeeId === officerId
    );
  }
  if (dateFrom) {
    items = items.filter((a) => (a.createdAt || '') >= dateFrom);
  }
  if (dateTo) {
    items = items.filter((a) => (a.createdAt || '').slice(0, 10) <= dateTo);
  }
  if (search) {
    items = items.filter((a) => {
      const hay = [
        a.referenceNumber,
        a.personal?.fullName,
        a.personal?.nicNumber,
        a.passport?.number,
        a.contact?.primaryPhone,
        a.contact?.whatsappNumber,
        a.employment?.destinationCountry,
        a.employment?.jobCategory,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(search);
    });
  }

  items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const total = items.length;
  const start = (page - 1) * limit;
  const paginated = items.slice(start, start + limit);

  res.json({
    applicants: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

// Export applicants to Excel or PDF
router.get('/export/:format', requirePermission('applicants:export'), async (req, res) => {
  const format = req.params.format;
  const snap = await db.collection('applicants').where('isArchived', '==', false).get();
  const applicants = snap.docs
    .map((d) => d.data() as ApplicantRecord)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const columns = [
    { header: 'Reference No', key: 'ref', width: 20 },
    { header: 'Full Name', key: 'fullName', width: 26 },
    { header: 'NIC', key: 'nic', width: 16 },
    { header: 'Passport', key: 'passport', width: 16 },
    { header: 'Phone', key: 'phone', width: 16 },
    { header: 'Country', key: 'country', width: 18 },
    { header: 'Job Category', key: 'category', width: 20 },
    { header: 'Stage', key: 'stage', width: 22 },
    { header: 'Paid', key: 'paid', width: 14 },
    { header: 'Balance', key: 'balance', width: 14 },
    { header: 'Registered', key: 'registered', width: 16 },
  ];

  const rows = applicants.map((a) => ({
    ref: a.referenceNumber,
    fullName: a.personal.fullName,
    nic: a.personal.nicNumber,
    passport: a.passport.number,
    phone: a.contact.primaryPhone,
    country: a.employment.destinationCountry,
    category: a.employment.jobCategory,
    stage: a.currentStage,
    paid: `${a.financial?.currency || 'LKR'} ${(a.financial?.amountPaid || 0).toLocaleString()}`,
    balance: `${a.financial?.currency || 'LKR'} ${(a.financial?.outstandingBalance || 0).toLocaleString()}`,
    registered: a.createdAt.slice(0, 10),
  }));

  await writeAuditLog({
    employee: req.employee!,
    action: `applicants.exported_${format}`,
    entityType: 'applicant',
    entityId: 'bulk',
    entityLabel: `${rows.length} applicants`,
    ipAddress: req.ip,
  });

  if (format === 'excel') {
    await sendExcelReport(res, `FEMS-Applicants-${Date.now()}.xlsx`, 'Applicants', columns, rows);
    return;
  }
  if (format === 'pdf') {
    sendPdfTableReport(
      res,
      `FEMS-Applicants-${Date.now()}.pdf`,
      'Registered Applicants Report',
      `Total Active Applicants: ${rows.length}`,
      columns,
      rows
    );
    return;
  }
  res.status(400).json({ error: 'Unsupported export format. Use excel or pdf.' });
});

// Create applicant
router.post('/', requirePermission('applicants:create'), async (req, res) => {
  const parsed = applicantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const nicUpper = data.personal.nicNumber.trim().toUpperCase();
  const passportUpper = data.passport.number.trim().toUpperCase();

  // Duplicate check unless explicitly overridden by manager/admin
  if (!req.body.allowDuplicate) {
    const [nicDup, passDup] = await Promise.all([
      db.collection('applicants').where('personal.nicNumber', '==', nicUpper).limit(1).get(),
      db.collection('applicants').where('passport.number', '==', passportUpper).limit(1).get(),
    ]);
    if (!nicDup.empty || !passDup.empty) {
      const existing = (!nicDup.empty ? nicDup.docs[0] : passDup.docs[0]).data() as ApplicantRecord;
      res.status(409).json({
        error: `Duplicate applicant detected: ${existing.personal.fullName} (${existing.referenceNumber}) already has this NIC or Passport number.`,
        existingApplicant: {
          id: existing.id,
          referenceNumber: existing.referenceNumber,
          fullName: existing.personal.fullName,
        },
      });
      return;
    }
  }

  const referenceNumber = await generateNextSequence('applicant');
  const docRef = db.collection('applicants').doc();
  const now = new Date().toISOString();

  let approvedMaxCharge = data.financial?.approvedMaxCharge || 0;
  let feeSourceNote = data.financial?.feeSourceNote || '';

  // If linked to a job order, pull approved recruitment fee limit if not explicitly set
  if (data.employment.jobOrderId) {
    const joSnap = await db.collection('jobOrders').doc(data.employment.jobOrderId).get();
    if (joSnap.exists) {
      const jo = joSnap.data()!;
      if (!approvedMaxCharge && jo.approvedFeeLimit) {
        approvedMaxCharge = Number(jo.approvedFeeLimit);
        feeSourceNote = `Job Order ${jo.jobOrderNumber} approved SLBFE limit`;
      }
    }
  }

  const totalPayable = data.financial?.totalPayable ?? approvedMaxCharge;

  const record: ApplicantRecord = {
    id: docRef.id,
    referenceNumber,
    personal: {
      ...data.personal,
      nicNumber: nicUpper,
    },
    contact: data.contact,
    passport: {
      ...data.passport,
      number: passportUpper,
    },
    educationExperience: data.educationExperience || {},
    employment: {
      ...data.employment,
      assignedOfficerId: data.employment.assignedOfficerId || req.employee!.uid,
      assignedOfficerName: data.employment.assignedOfficerName || req.employee!.fullName,
    },
    financial: {
      approvedMaxCharge,
      totalPayable,
      amountPaid: 0,
      outstandingBalance: totalPayable,
      currency: data.financial?.currency || 'LKR',
      feeSourceNote,
    },
    currentStage: 'new_applicant',
    currentStageUpdatedAt: now,
    assignedEmployeeId: data.employment.assignedOfficerId || req.employee!.uid,
    assignedEmployeeName: data.employment.assignedOfficerName || req.employee!.fullName,
    internalNotes: data.internalNotes || '',
    isArchived: false,
    searchKeywords: buildSearchKeywords([
      referenceNumber,
      data.personal.fullName,
      nicUpper,
      passportUpper,
      data.contact.primaryPhone,
      data.contact.whatsappNumber,
      data.employment.destinationCountry,
      data.employment.jobCategory,
    ]),
    createdAt: now,
    updatedAt: now,
    createdBy: req.employee!.uid,
    updatedBy: req.employee!.uid,
  };

  await docRef.set(record);

  // Record initial applicationHistory entry
  const histRef = db.collection('applicationHistory').doc();
  await histRef.set({
    id: histRef.id,
    applicantId: docRef.id,
    applicantRef: referenceNumber,
    fromStage: null,
    toStage: 'new_applicant',
    comment: 'Applicant registered in FEMS',
    changedBy: req.employee!.uid,
    changedByName: req.employee!.fullName,
    changedAt: now,
  });

  await writeAuditLog({
    employee: req.employee!,
    action: 'applicant.created',
    entityType: 'applicant',
    entityId: docRef.id,
    entityLabel: `${record.personal.fullName} (${referenceNumber})`,
    details: { destinationCountry: record.employment.destinationCountry, jobCategory: record.employment.jobCategory },
    ipAddress: req.ip,
  });

  res.status(201).json({ applicant: record });
});

// Get full applicant profile (all 10 tabs data)
router.get('/:id', requirePermission('applicants:read'), async (req, res) => {
  const { id } = req.params;
  const appSnap = await db.collection('applicants').doc(id).get();
  if (!appSnap.exists) {
    res.status(404).json({ error: 'Applicant not found' });
    return;
  }

  const [familySnap, docsSnap, historySnap, paymentsSnap, adjustmentsSnap, medicalSnap, policeSnap, fbrSnap, auditSnap] =
    await Promise.all([
      db.collection('applicantFamilyMembers').where('applicantId', '==', id).get(),
      db.collection('applicantDocuments').where('applicantId', '==', id).get(),
      db.collection('applicationHistory').where('applicantId', '==', id).get(),
      db.collection('payments').where('applicantId', '==', id).get(),
      db.collection('paymentAdjustments').where('applicantId', '==', id).get(),
      db.collection('medicalRecords').where('applicantId', '==', id).get(),
      db.collection('policeClearanceRecords').where('applicantId', '==', id).get(),
      db.collection('familyBackgroundReports').where('applicantId', '==', id).limit(1).get(),
      db.collection('auditLogs').where('entityId', '==', id).limit(50).get(),
    ]);

  res.json({
    applicant: appSnap.data(),
    familyMembers: familySnap.docs.map((d) => d.data()),
    documents: docsSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || ''))),
    stageHistory: historySnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.changedAt || '').localeCompare(String(a.changedAt || ''))),
    payments: paymentsSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.paymentDate || '').localeCompare(String(a.paymentDate || ''))),
    paymentAdjustments: adjustmentsSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    medicalRecords: medicalSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    policeRecords: policeSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    fbr: fbrSnap.empty ? null : fbrSnap.docs[0].data(),
    activityHistory: auditSnap.docs
      .map((d) => d.data())
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))),
  });
});

// Update applicant
router.patch('/:id', requirePermission('applicants:update'), async (req, res) => {
  const { id } = req.params;
  const docRef = db.collection('applicants').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    res.status(404).json({ error: 'Applicant not found' });
    return;
  }

  const existing = snap.data() as ApplicantRecord;
  const now = new Date().toISOString();
  const body = req.body || {};

  const updated: ApplicantRecord = {
    ...existing,
    personal: body.personal
      ? {
          ...existing.personal,
          ...body.personal,
          nicNumber: (body.personal.nicNumber || existing.personal.nicNumber).trim().toUpperCase(),
        }
      : existing.personal,
    contact: body.contact ? { ...existing.contact, ...body.contact } : existing.contact,
    passport: body.passport
      ? {
          ...existing.passport,
          ...body.passport,
          number: (body.passport.number || existing.passport.number).trim().toUpperCase(),
        }
      : existing.passport,
    educationExperience: body.educationExperience
      ? { ...existing.educationExperience, ...body.educationExperience }
      : existing.educationExperience,
    employment: body.employment ? { ...existing.employment, ...body.employment } : existing.employment,
    internalNotes: body.internalNotes !== undefined ? body.internalNotes : existing.internalNotes,
    updatedAt: now,
    updatedBy: req.employee!.uid,
  };

  updated.searchKeywords = buildSearchKeywords([
    updated.referenceNumber,
    updated.personal.fullName,
    updated.personal.nicNumber,
    updated.passport.number,
    updated.contact.primaryPhone,
    updated.contact.whatsappNumber,
    updated.employment.destinationCountry,
    updated.employment.jobCategory,
  ]);

  await docRef.set(updated);

  await writeAuditLog({
    employee: req.employee!,
    action: 'applicant.updated',
    entityType: 'applicant',
    entityId: id,
    entityLabel: `${updated.personal.fullName} (${updated.referenceNumber})`,
    details: { updatedSections: Object.keys(body) },
    ipAddress: req.ip,
  });

  res.json({ applicant: updated });
});

// Archive or restore applicant (soft delete for audit/compliance)
router.delete('/:id', requirePermission('applicants:delete'), async (req, res) => {
  const { id } = req.params;
  const docRef = db.collection('applicants').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    res.status(404).json({ error: 'Applicant not found' });
    return;
  }
  const existing = snap.data() as ApplicantRecord;
  const now = new Date().toISOString();
  await docRef.update({ isArchived: true, updatedAt: now, updatedBy: req.employee!.uid });

  await writeAuditLog({
    employee: req.employee!,
    action: 'applicant.archived',
    entityType: 'applicant',
    entityId: id,
    entityLabel: `${existing.personal.fullName} (${existing.referenceNumber})`,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

// Update applicant stage (workflow progression)
router.post('/:id/stage', requirePermission('workflow:update'), async (req, res) => {
  const { id } = req.params;
  const { toStage, comment } = req.body || {};
  if (!toStage || typeof toStage !== 'string') {
    res.status(400).json({ error: 'toStage is required' });
    return;
  }

  const docRef = db.collection('applicants').doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    res.status(404).json({ error: 'Applicant not found' });
    return;
  }

  const existing = snap.data() as ApplicantRecord;
  const now = new Date().toISOString();

  await docRef.update({
    currentStage: toStage,
    currentStageUpdatedAt: now,
    updatedAt: now,
    updatedBy: req.employee!.uid,
  });

  const histRef = db.collection('applicationHistory').doc();
  const entry = {
    id: histRef.id,
    applicantId: id,
    applicantRef: existing.referenceNumber,
    fromStage: existing.currentStage,
    toStage,
    comment: comment || '',
    changedBy: req.employee!.uid,
    changedByName: req.employee!.fullName,
    changedAt: now,
  };
  await histRef.set(entry);

  await writeAuditLog({
    employee: req.employee!,
    action: 'applicant.stage_changed',
    entityType: 'applicant',
    entityId: id,
    entityLabel: `${existing.personal.fullName} (${existing.referenceNumber})`,
    details: { fromStage: existing.currentStage, toStage, comment },
    ipAddress: req.ip,
  });

  res.json({ historyEntry: entry, currentStage: toStage });
});

// Family members sub-resource
router.post('/:id/family', requirePermission('applicants:update'), async (req, res) => {
  const { id } = req.params;
  const { relationship, fullName, nicNumber, dateOfBirth, phone, occupation, address, isEmergencyContact, notes } =
    req.body || {};
  if (!relationship || !fullName) {
    res.status(400).json({ error: 'relationship and fullName are required' });
    return;
  }
  const ref = db.collection('applicantFamilyMembers').doc();
  const now = new Date().toISOString();
  const member = {
    id: ref.id,
    applicantId: id,
    relationship,
    fullName,
    nicNumber: nicNumber || '',
    dateOfBirth: dateOfBirth || '',
    phone: phone || '',
    occupation: occupation || '',
    address: address || '',
    isEmergencyContact: Boolean(isEmergencyContact),
    notes: notes || '',
    createdAt: now,
    createdBy: req.employee!.uid,
  };
  await ref.set(member);
  res.status(201).json({ familyMember: member });
});

router.delete('/:id/family/:memberId', requirePermission('applicants:update'), async (req, res) => {
  await db.collection('applicantFamilyMembers').doc(req.params.memberId).delete();
  res.json({ ok: true });
});

// Medical records sub-resource
router.post('/:id/medical', requirePermission('applicants:update'), async (req, res) => {
  const { id } = req.params;
  const { medicalCenter, gamcaSlipNumber, testDate, result, expiryDate, notes } = req.body || {};
  if (!medicalCenter || !testDate) {
    res.status(400).json({ error: 'medicalCenter and testDate are required' });
    return;
  }
  const ref = db.collection('medicalRecords').doc();
  const now = new Date().toISOString();
  const record = {
    id: ref.id,
    applicantId: id,
    medicalCenter,
    gamcaSlipNumber: gamcaSlipNumber || '',
    testDate,
    result: result || 'pending',
    expiryDate: expiryDate || '',
    notes: notes || '',
    recordedBy: req.employee!.uid,
    recordedByName: req.employee!.fullName,
    createdAt: now,
  };
  await ref.set(record);
  await writeAuditLog({
    employee: req.employee!,
    action: 'medical.recorded',
    entityType: 'applicant',
    entityId: id,
    details: { medicalCenter, result: record.result },
    ipAddress: req.ip,
  });
  res.status(201).json({ medicalRecord: record });
});

// Police clearance sub-resource
router.post('/:id/police', requirePermission('applicants:update'), async (req, res) => {
  const { id } = req.params;
  const { policeStation, applicationRef, appliedDate, issuedDate, expiryDate, status, notes } = req.body || {};
  if (!policeStation) {
    res.status(400).json({ error: 'policeStation is required' });
    return;
  }
  const ref = db.collection('policeClearanceRecords').doc();
  const now = new Date().toISOString();
  const record = {
    id: ref.id,
    applicantId: id,
    policeStation,
    applicationRef: applicationRef || '',
    appliedDate: appliedDate || '',
    issuedDate: issuedDate || '',
    expiryDate: expiryDate || '',
    status: status || 'pending',
    notes: notes || '',
    recordedBy: req.employee!.uid,
    recordedByName: req.employee!.fullName,
    createdAt: now,
  };
  await ref.set(record);
  await writeAuditLog({
    employee: req.employee!,
    action: 'police_clearance.recorded',
    entityType: 'applicant',
    entityId: id,
    details: { policeStation, status: record.status },
    ipAddress: req.ip,
  });
  res.status(201).json({ policeRecord: record });
});

export default router;
