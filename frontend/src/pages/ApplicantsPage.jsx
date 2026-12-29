import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Download, FileSpreadsheet, Users, Eye, Archive, RotateCcw, AlertTriangle, } from 'lucide-react';
import { api, downloadBlobFromApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, CardContent, Input, Label, Select, Textarea, Modal, ConfirmDialog, EmptyState, Skeleton, } from '@/components/ui/primitives';
import { calculateAge, formatDate, formatStageLabel, getStageBadgeStyle } from '@/lib/utils';
import { toast } from 'sonner';
const INITIAL_FORM = {
    fullName: '',
    nicNumber: '',
    dateOfBirth: '',
    gender: 'male',
    nationality: 'Sri Lankan',
    maritalStatus: 'single',
    primaryPhone: '',
    whatsappNumber: '',
    email: '',
    permanentAddress: '',
    district: '',
    passportNumber: '',
    passportIssueDate: '',
    passportExpiryDate: '',
    passportAuthority: 'Department of Immigration and Emigration, Sri Lanka',
    destinationCountry: 'United Arab Emirates',
    jobCategory: '',
    employerName: '',
    jobOrderId: '',
    expectedSalary: '',
    salaryCurrency: 'AED',
    contractPeriodMonths: '24',
    assignedOfficerId: '',
    educationalQualifications: '',
    professionalQualifications: '',
    workExperienceYears: '',
    approvedMaxCharge: '',
    totalPayable: '',
    internalNotes: '',
};
export const ApplicantsPage = () => {
    const { hasPermission } = useAuth();
    const [applicants, setApplicants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [countryFilter, setCountryFilter] = useState('');
    const [stageFilter, setStageFilter] = useState('');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);
    const [countries, setCountries] = useState([]);
    const [stages, setStages] = useState([]);
    const [officers, setOfficers] = useState([]);
    const [jobOrders, setJobOrders] = useState([]);
    const [createOpen, setCreateOpen] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [saving, setSaving] = useState(false);
    const [dupWarning, setDupWarning] = useState(null);
    const [archiveTarget, setArchiveTarget] = useState(null);
    const [archiveReason, setArchiveReason] = useState('');
    const [archiving, setArchiving] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const loadApplicants = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/applicants', {
                params: {
                    search: search || undefined,
                    country: countryFilter || undefined,
                    stage: stageFilter || undefined,
                    archivedOnly: showArchived ? 'true' : undefined,
                    page,
                    limit: 15,
                },
            });
            setApplicants(res.data.applicants || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
            setTotal(res.data.pagination?.total || 0);
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Failed to load applicants');
        }
        finally {
            setLoading(false);
        }
    }, [search, countryFilter, stageFilter, showArchived, page]);
    useEffect(() => {
        loadApplicants();
    }, [loadApplicants]);
    useEffect(() => {
        Promise.all([
            api.get('/settings/countries').catch(() => ({ data: { countries: [] } })),
            api.get('/workflow/stages').catch(() => ({ data: { stages: [] } })),
            api.get('/employees').catch(() => ({ data: { employees: [] } })),
            api.get('/job-orders', { params: { status: 'open' } }).catch(() => ({ data: { jobOrders: [] } })),
        ]).then(([c, s, e, j]) => {
            setCountries(c.data.countries || []);
            setStages(s.data.stages || []);
            setOfficers(e.data.employees || []);
            setJobOrders(j.data.jobOrders || []);
        });
    }, []);
    useEffect(() => {
        if (createOpen) {
            api.get('/job-orders', { params: { status: 'open' } })
                .then((j) => setJobOrders(j.data.jobOrders || []))
                .catch(() => { });
        }
    }, [createOpen]);
    const checkDuplicate = async (nic, passport) => {
        if (!nic && !passport) {
            setDupWarning(null);
            return;
        }
        try {
            const res = await api.get('/applicants/check-duplicate', { params: { nic, passport } });
            if (res.data.isDuplicate) {
                const d = res.data.duplicates[0];
                setDupWarning(`Duplicate detected on ${d.matchedOn}: ${d.fullName} (${d.referenceNumber})`);
            }
            else {
                setDupWarning(null);
            }
        }
        catch {
            // ignore
        }
    };
    const handleJobOrderSelect = (joId) => {
        const jo = jobOrders.find((j) => j.id === joId);
        if (!jo) {
            setForm((f) => ({ ...f, jobOrderId: '' }));
            return;
        }
        setForm((f) => ({
            ...f,
            jobOrderId: jo.id,
            destinationCountry: jo.country,
            jobCategory: jo.jobCategory,
            employerName: jo.employerName,
            expectedSalary: String(jo.salary || ''),
            salaryCurrency: jo.currency || 'USD',
            contractPeriodMonths: String(jo.contractPeriodMonths || 24),
            approvedMaxCharge: String(jo.approvedFeeLimit || ''),
            totalPayable: String(jo.approvedFeeLimit || ''),
        }));
    };
    const handleCreate = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const officer = officers.find((o) => o.uid === form.assignedOfficerId);
            const jo = jobOrders.find((j) => j.id === form.jobOrderId);
            const res = await api.post('/applicants', {
                personal: {
                    fullName: form.fullName,
                    nicNumber: form.nicNumber,
                    dateOfBirth: form.dateOfBirth,
                    gender: form.gender,
                    nationality: form.nationality,
                    maritalStatus: form.maritalStatus,
                },
                contact: {
                    primaryPhone: form.primaryPhone,
                    whatsappNumber: form.whatsappNumber,
                    email: form.email,
                    permanentAddress: form.permanentAddress,
                    district: form.district,
                },
                passport: {
                    number: form.passportNumber,
                    issueDate: form.passportIssueDate,
                    expiryDate: form.passportExpiryDate,
                    issuingAuthority: form.passportAuthority,
                },
                educationExperience: {
                    educationalQualifications: form.educationalQualifications,
                    professionalQualifications: form.professionalQualifications,
                    workExperienceYears: form.workExperienceYears ? Number(form.workExperienceYears) : 0,
                },
                employment: {
                    destinationCountry: form.destinationCountry,
                    jobCategory: form.jobCategory,
                    employerName: form.employerName,
                    jobOrderId: form.jobOrderId || undefined,
                    jobOrderNumber: jo?.jobOrderNumber || undefined,
                    expectedSalary: form.expectedSalary ? Number(form.expectedSalary) : 0,
                    salaryCurrency: form.salaryCurrency,
                    contractPeriodMonths: Number(form.contractPeriodMonths || 24),
                    assignedOfficerId: officer?.uid,
                    assignedOfficerName: officer?.fullName,
                },
                financial: {
                    approvedMaxCharge: form.approvedMaxCharge ? Number(form.approvedMaxCharge) : 0,
                    totalPayable: form.totalPayable ? Number(form.totalPayable) : 0,
                    currency: 'LKR',
                },
                internalNotes: form.internalNotes,
            });
            toast.success(`Applicant registered: ${res.data.applicant.referenceNumber}`);
            setCreateOpen(false);
            setForm(INITIAL_FORM);
            setDupWarning(null);
            loadApplicants();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Failed to register applicant');
        }
        finally {
            setSaving(false);
        }
    };
    const handleArchive = async (e) => {
        if (e?.preventDefault)
            e.preventDefault();
        if (!archiveTarget)
            return;
        if (archiveReason.trim().length < 3) {
            toast.error('Please enter a reason before removing this applicant.');
            return;
        }
        setArchiving(true);
        try {
            await api.delete(`/applicants/${archiveTarget.id}`, {
                data: { reason: archiveReason.trim() },
            });
            toast.success(`Archived ${archiveTarget.referenceNumber} (record & reason preserved).`);
            setArchiveTarget(null);
            setArchiveReason('');
            loadApplicants();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Failed to archive applicant');
        }
        finally {
            setArchiving(false);
        }
    };
    const handleRestore = async (applicant) => {
        try {
            await api.post(`/applicants/${applicant.id}/restore`);
            toast.success(`Restored ${applicant.referenceNumber} back to Active Applicants.`);
            loadApplicants();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Failed to restore applicant');
        }
    };
    return (<div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Applicant Management</h2>
          <p className="text-xs text-slate-500">
            Centralized digital registry ({total} {showArchived ? 'archived' : 'active'} applicant{total === 1 ? '' : 's'})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
            <button type="button" onClick={() => { setShowArchived(false); setPage(1); }} className={`rounded px-2.5 py-1 font-medium transition-colors ${!showArchived ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
              Active
            </button>
            <button type="button" onClick={() => { setShowArchived(true); setPage(1); }} className={`rounded px-2.5 py-1 font-medium transition-colors ${showArchived ? 'bg-slate-800 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
              Archived
            </button>
          </div>
          {hasPermission('applicants:export') && (<>
              <Button variant="outline" size="sm" onClick={() => downloadBlobFromApi('/applicants/export/excel', 'FEMS-Applicants.xlsx')}>
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600"/>
                Export Excel
              </Button>
              <Button variant="outline" size="sm" onClick={() => downloadBlobFromApi('/applicants/export/pdf', 'FEMS-Applicants.pdf')}>
                <Download className="h-3.5 w-3.5 text-blue-700"/>
                Export PDF
              </Button>
            </>)}
          {hasPermission('applicants:create') && (<Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4"/>
              Register Applicant
            </Button>)}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/>
            <Input placeholder="Search by Ref No, Name, NIC, Passport, or Phone..." className="pl-9" value={search} onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
        }}/>
          </div>
          <Select value={countryFilter} onChange={(e) => {
            setCountryFilter(e.target.value);
            setPage(1);
        }}>
            <option value="">All Destination Countries</option>
            {countries.map((c) => (<option key={c.code} value={c.name}>
                {c.name}
              </option>))}
          </Select>
          <Select value={stageFilter} onChange={(e) => {
            setStageFilter(e.target.value);
            setPage(1);
        }}>
            <option value="">All Workflow Stages</option>
            {stages.map((s) => (<option key={s.key} value={s.key}>
                {s.name}
              </option>))}
          </Select>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (<div className="space-y-3 p-5">
              {Array.from({ length: 6 }).map((_, i) => (<Skeleton key={i} className="h-10 w-full"/>))}
            </div>) : applicants.length === 0 ? (<EmptyState icon={<Users className="h-6 w-6"/>} title="No applicants found" description="Adjust your search/filters or register a new foreign employment applicant." action={hasPermission('applicants:create') && (<Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4"/> Register First Applicant
                  </Button>)}/>) : (<div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reference No</th>
                    <th className="px-4 py-3 font-semibold">Applicant</th>
                    <th className="px-4 py-3 font-semibold">NIC / Passport</th>
                    <th className="px-4 py-3 font-semibold">Destination & Job</th>
                    <th className="px-4 py-3 font-semibold">Current Stage</th>
                    <th className="px-4 py-3 font-semibold">Officer</th>
                    <th className="px-4 py-3 font-semibold">Registered</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applicants.map((a) => (<tr key={a.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3 font-mono font-semibold text-blue-700">
                        <Link to={`/applicants/${a.id}`} className="hover:underline">
                          {a.referenceNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">
                          {a.personal.fullName}
                          {calculateAge(a.personal.dateOfBirth) !== null && (<span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {calculateAge(a.personal.dateOfBirth)} yrs
                            </span>)}
                        </div>
                        <div className="text-[11px] text-slate-500">{a.contact.primaryPhone}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                        <div>NIC: {a.personal.nicNumber}</div>
                        <div className="text-slate-500">PP: {a.passport.number}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{a.employment.destinationCountry}</div>
                        <div className="text-[11px] text-slate-500">{a.employment.jobCategory}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getStageBadgeStyle(a.currentStage)}`}>
                          {formatStageLabel(a.currentStage)}
                        </span>
                        {showArchived && a.archiveReason && (<div className="mt-1 max-w-[220px] text-[11px] text-rose-700">
                            <span className="font-semibold">Reason:</span> {a.archiveReason}
                          </div>)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {a.employment.assignedOfficerName || '-'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(a.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link to={`/applicants/${a.id}`}>
                            <Button variant="outline" size="sm">
                              <Eye className="h-3.5 w-3.5"/>
                              Open File
                            </Button>
                          </Link>
                          {hasPermission('applicants:delete') && (showArchived ? (<Button variant="outline" size="sm" onClick={() => handleRestore(a)} className="border-emerald-300 text-emerald-700 hover:bg-emerald-50">
                              <RotateCcw className="h-3.5 w-3.5"/>
                              Restore
                            </Button>) : (<Button variant="ghost" size="icon" title="Archive applicant" onClick={() => setArchiveTarget(a)}>
                              <Archive className="h-4 w-4 text-slate-400 hover:text-rose-600"/>
                            </Button>))}
                        </div>
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>)}

          {totalPages > 1 && (<div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
              <span className="text-slate-500">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>)}
        </CardContent>
      </Card>

      {/* Register Applicant Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register New Foreign Employment Applicant" description="A unique FEMS reference number (e.g. TE-FE-2026-00001) will be automatically assigned." size="xl">
        {dupWarning && (<div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600"/>
            {dupWarning}
          </div>)}

        <form onSubmit={handleCreate} className="space-y-5">
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-800">
              1. Personal Information
            </h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <Label>Full Name *</Label>
                <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })}/>
              </div>
              <div>
                <Label>NIC Number *</Label>
                <Input required value={form.nicNumber} onChange={(e) => setForm({ ...form, nicNumber: e.target.value })} onBlur={() => checkDuplicate(form.nicNumber, form.passportNumber)}/>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <Label>Date of Birth *</Label>
                <Input type="date" required value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}/>
              </div>
              <div>
                <Label>Age (Auto)</Label>
                <Input readOnly tabIndex={-1} placeholder="Auto-calculated" value={calculateAge(form.dateOfBirth) !== null ? `${calculateAge(form.dateOfBirth)} years` : ''} className={`bg-slate-50 font-semibold ${calculateAge(form.dateOfBirth) !== null && calculateAge(form.dateOfBirth) < 18 ? 'border-rose-300 text-rose-600' : 'text-blue-700'}`}/>
              </div>
              <div>
                <Label>Gender *</Label>
                <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </Select>
              </div>
              <div>
                <Label>Marital Status</Label>
                <Select value={form.maritalStatus} onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}>
                  <option value="single">Single</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                </Select>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-800">
              2. Contact & Passport Details
            </h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <Label>Primary Phone *</Label>
                <Input required value={form.primaryPhone} onChange={(e) => setForm({ ...form, primaryPhone: e.target.value })}/>
              </div>
              <div>
                <Label>WhatsApp Number</Label>
                <Input value={form.whatsappNumber} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}/>
              </div>
              <div>
                <Label>District *</Label>
                <Input required placeholder="e.g. Colombo, Kandy, Kurunegala" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })}/>
              </div>
              <div className="md:col-span-2">
                <Label>Permanent Address *</Label>
                <Input required value={form.permanentAddress} onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}/>
              </div>
              <div>
                <Label>Email Address</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/>
              </div>
              <div>
                <Label>Passport Number *</Label>
                <Input required value={form.passportNumber} onChange={(e) => setForm({ ...form, passportNumber: e.target.value })} onBlur={() => checkDuplicate(form.nicNumber, form.passportNumber)}/>
              </div>
              <div>
                <Label>Passport Issue Date</Label>
                <Input type="date" value={form.passportIssueDate} onChange={(e) => setForm({ ...form, passportIssueDate: e.target.value })}/>
              </div>
              <div>
                <Label>Passport Expiry Date</Label>
                <Input type="date" value={form.passportExpiryDate} onChange={(e) => setForm({ ...form, passportExpiryDate: e.target.value })}/>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-800">
              3. Employment, Job Order & Fee Configuration
            </h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <Label>Link to Open Job Order (Optional)</Label>
                <Select value={form.jobOrderId} onChange={(e) => handleJobOrderSelect(e.target.value)}>
                  <option value="">-- Manual Entry --</option>
                  {jobOrders.map((j) => (<option key={j.id} value={j.id}>
                      {j.jobOrderNumber} — {j.country} ({j.jobCategory})
                    </option>))}
                </Select>
              </div>
              <div>
                <Label>Destination Country *</Label>
                <Select required value={form.destinationCountry} onChange={(e) => setForm({ ...form, destinationCountry: e.target.value })}>
                  {countries.map((c) => (<option key={c.code} value={c.name}>
                      {c.name}
                    </option>))}
                </Select>
              </div>
              <div>
                <Label>Job Category *</Label>
                <Input required placeholder="e.g. Heavy Driver, Caregiver, Mason" value={form.jobCategory} onChange={(e) => setForm({ ...form, jobCategory: e.target.value })}/>
              </div>
              <div>
                <Label>Employer Name</Label>
                <Input value={form.employerName} onChange={(e) => setForm({ ...form, employerName: e.target.value })}/>
              </div>
              <div>
                <Label>Assigned Recruitment Officer</Label>
                <Select value={form.assignedOfficerId} onChange={(e) => setForm({ ...form, assignedOfficerId: e.target.value })}>
                  <option value="">Assign to Me</option>
                  {officers
            .filter((o) => o.isActive)
            .map((o) => (<option key={o.uid} value={o.uid}>
                        {o.fullName}
                      </option>))}
                </Select>
              </div>
              <div>
                <Label>Approved Max Charge (LKR)</Label>
                <Input type="number" min={0} placeholder="Per SLBFE / Job Order" value={form.approvedMaxCharge} onChange={(e) => setForm({
            ...form,
            approvedMaxCharge: e.target.value,
            totalPayable: form.totalPayable || e.target.value,
        })}/>
              </div>
            </div>
          </div>

          <div>
            <Label>Internal Office Notes</Label>
            <Textarea rows={2} value={form.internalNotes} onChange={(e) => setForm({ ...form, internalNotes: e.target.value })}/>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Registering...' : 'Register Applicant'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(archiveTarget)} onClose={() => { setArchiveTarget(null); setArchiveReason(''); }} title="Remove / Archive Applicant" description={archiveTarget ? `${archiveTarget.personal.fullName} (${archiveTarget.referenceNumber})` : ''} size="md">
        <form onSubmit={handleArchive} className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            This applicant will be removed from the <strong>Active</strong> list, and their job order vacancy (if assigned) will be freed. Their full record, documents, payments, and this reason will remain safely preserved under <strong>Archived</strong> and <strong>Audit Logs</strong>.
          </div>
          <div>
            <Label>Quick Reason (optional)</Label>
            <div className="flex flex-wrap gap-1.5">
              {[
            'Applicant withdrew — no longer wants to travel',
            'Family objection / personal reason',
            'Medical unfit',
            'Visa rejected',
            'Joined another agency',
        ].map((preset) => (<button key={preset} type="button" onClick={() => setArchiveReason(preset)} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">
                  {preset}
                </button>))}
            </div>
          </div>
          <div>
            <Label>Reason for Withdrawal / Removal *</Label>
            <Textarea required rows={3} placeholder="Explain why this applicant is being removed (e.g. Applicant decided not to travel abroad)..." value={archiveReason} onChange={(e) => setArchiveReason(e.target.value)}/>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <Button type="button" variant="outline" onClick={() => { setArchiveTarget(null); setArchiveReason(''); }}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={archiving || archiveReason.trim().length < 3}>
              {archiving ? 'Saving...' : 'Save Reason & Remove'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>);
};
