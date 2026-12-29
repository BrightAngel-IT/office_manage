import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Upload, Eye, Download, Trash2, Plus, AlertTriangle, CheckCircle2, Copy, FileText, Receipt, } from 'lucide-react';
import { api, downloadBlobFromApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea, Badge, Modal, Skeleton, } from '@/components/ui/primitives';
import { calculateAge, formatCurrency, formatDate, formatDateTime, formatStageLabel, getStageBadgeStyle, } from '@/lib/utils';
import { toast } from 'sonner';
const TABS = [
    'Overview',
    'Personal Details',
    'Family Details',
    'Documents',
    'Employment',
    'Application Progress',
    'Payments',
    'Medical and Police',
    'Family Background',
    'Activity History',
];
const DOCUMENT_CATEGORIES = [
    'Personal Documents',
    'NIC Documents',
    'Passport Documents',
    'Birth Certificates',
    'Marriage Certificates',
    'Family Documents',
    'Education Certificates',
    'Experience Letters',
    'Medical Reports',
    'Police Clearance Reports',
    'Job Offer Letters',
    'Employment Contracts',
    'Work Permits',
    'Visa Documents',
    'SLBFE Documents',
    'Travel Documents',
    'Payment Receipts',
    'Other Documents',
];
const REQUIRED_DOCS = [
    'NIC Documents',
    'Passport Documents',
    'Birth Certificates',
    'Medical Reports',
    'Police Clearance Reports',
    'Employment Contracts',
    'Visa Documents',
    'SLBFE Documents',
];
export const ApplicantProfilePage = () => {
    const { id } = useParams();
    const { hasPermission } = useAuth();
    const [activeTab, setActiveTab] = useState('Overview');
    const [profile, setProfile] = useState(null);
    const [stages, setStages] = useState([]);
    const [loading, setLoading] = useState(true);
    // Modals & forms
    const [uploadOpen, setUploadOpen] = useState(false);
    const [uploadFiles, setUploadFiles] = useState([]);
    const [uploadCategory, setUploadCategory] = useState('Passport Documents');
    const [uploading, setUploading] = useState(false);
    const [previewDoc, setPreviewDoc] = useState(null);
    const [stageForm, setStageForm] = useState({ toStage: '', comment: '' });
    const [paymentModal, setPaymentModal] = useState(false);
    const [payForm, setPayForm] = useState({
        amount: '',
        paymentMethod: 'cash',
        transactionReference: '',
        milestone: 'Installment Payment',
        notes: '',
    });
    const [limitWarning, setLimitWarning] = useState(null);
    const [familyForm, setFamilyForm] = useState({
        relationship: 'Spouse',
        fullName: '',
        nicNumber: '',
        phone: '',
        isEmergencyContact: false,
    });
    const [medForm, setMedForm] = useState({
        medicalCenter: '',
        gamcaSlipNumber: '',
        testDate: '',
        result: 'pending',
        expiryDate: '',
    });
    const [policeForm, setPoliceForm] = useState({
        policeStation: '',
        applicationRef: '',
        appliedDate: '',
        issuedDate: '',
        expiryDate: '',
        status: 'pending',
    });
    const [fbrForm, setFbrForm] = useState({
        isApplicable: false,
        childrenCount: '0',
        youngestChildAge: '',
        childCarePlan: '',
        guardianName: '',
        submissionDate: '',
        referenceNumber: '',
        reportReceivedDate: '',
    });
    const loadProfile = useCallback(async () => {
        if (!id)
            return;
        setLoading(true);
        try {
            const [pRes, sRes] = await Promise.all([
                api.get(`/applicants/${id}`),
                api.get('/workflow/stages'),
            ]);
            setProfile(pRes.data);
            setStages(sRes.data.stages || []);
            setStageForm((sf) => ({ ...sf, toStage: pRes.data.applicant.currentStage }));
            if (pRes.data.fbr) {
                const f = pRes.data.fbr;
                setFbrForm({
                    isApplicable: Boolean(f.isApplicable),
                    childrenCount: String(f.childrenCount || 0),
                    youngestChildAge: f.youngestChildAge ?? '',
                    childCarePlan: f.childCarePlan || '',
                    guardianName: f.guardianName || '',
                    submissionDate: f.submissionDate || '',
                    referenceNumber: f.referenceNumber || '',
                    reportReceivedDate: f.reportReceivedDate || '',
                });
            }
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Failed to load applicant file');
        }
        finally {
            setLoading(false);
        }
    }, [id]);
    useEffect(() => {
        loadProfile();
    }, [loadProfile]);
    const copyText = (label, val) => {
        navigator.clipboard.writeText(val);
        toast.success(`Copied ${label}: ${val}`);
    };
    const handleUploadDoc = async (e) => {
        e.preventDefault();
        if (!uploadFiles.length || !id)
            return;
        setUploading(true);
        try {
            const fd = new FormData();
            uploadFiles.forEach((f) => fd.append('files', f));
            fd.append('applicantId', id);
            fd.append('category', uploadCategory);
            const res = await api.post('/documents/upload', fd);
            const count = res.data?.uploadedCount || uploadFiles.length;
            toast.success(`${count} document${count > 1 ? 's' : ''} securely uploaded.`);
            setUploadOpen(false);
            setUploadFiles([]);
            loadProfile();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Upload failed');
        }
        finally {
            setUploading(false);
        }
    };
    const openSignedDoc = async (docId, download = false) => {
        try {
            const res = await api.get(`/documents/${docId}/signed-url`, {
                params: { download: download ? 'true' : 'false' },
            });
            if (download) {
                window.open(res.data.url, '_blank', 'noopener,noreferrer');
            }
            else {
                setPreviewDoc({
                    url: res.data.url,
                    fileName: res.data.fileName,
                    mimeType: res.data.mimeType,
                    docId,
                });
            }
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Unable to generate secure document link');
        }
    };
    const deleteDoc = async (docId) => {
        try {
            await api.delete(`/documents/${docId}`);
            toast.success('Document deleted.');
            loadProfile();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Delete failed');
        }
    };
    const handleStageUpdate = async (e) => {
        e.preventDefault();
        try {
            await api.post(`/applicants/${id}/stage`, stageForm);
            toast.success('Application stage updated.');
            setStageForm((s) => ({ ...s, comment: '' }));
            loadProfile();
        }
        catch (err) {
            toast.error(err?.response?.data?.error || 'Stage update failed');
        }
    };
    const handlePaymentSubmit = async (e, acknowledgeLimitWarning = false) => {
        e.preventDefault();
        try {
            await api.post('/payments', {
                applicantId: id,
                amount: Number(payForm.amount),
                paymentMethod: payForm.paymentMethod,
                transactionReference: payForm.transactionReference,
                milestone: payForm.milestone,
                notes: payForm.notes,
                acknowledgeLimitWarning,
            });
            toast.success('Payment recorded and official receipt issued.');
            setPaymentModal(false);
            setLimitWarning(null);
            setPayForm({ amount: '', paymentMethod: 'cash', transactionReference: '', milestone: 'Installment Payment', notes: '' });
            loadProfile();
        }
        catch (err) {
            if (err?.response?.data?.code === 'EXCEEDS_APPROVED_LIMIT') {
                setLimitWarning(err.response.data.warning);
            }
            else {
                toast.error(err?.response?.data?.error || 'Payment failed');
            }
        }
    };
    if (loading || !profile) {
        return (<div className="space-y-4">
        <Skeleton className="h-24 w-full"/>
        <Skeleton className="h-96 w-full"/>
      </div>);
    }
    const a = profile.applicant;
    const latestDocs = (profile.documents || []).filter((d) => d.isLatest);
    const uploadedCats = new Set(latestDocs.map((d) => d.category));
    const missingDocs = REQUIRED_DOCS.filter((c) => !uploadedCats.has(c));
    return (<div className="space-y-5">
      {a.isArchived && (<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          <div>
            <span className="font-bold">Archived / Withdrawn Record:</span>{' '}
            {a.archiveReason || 'Removed from active applicants'}
            {a.archivedByName && (<span className="ml-2 text-rose-700">
                (by {a.archivedByName} on {formatDateTime(a.archivedAt)})
              </span>)}
          </div>
        </div>)}
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="space-y-1">
          <Link to="/applicants" className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5"/> Back to Applicants
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-900">{a.personal.fullName}</h2>
            {calculateAge(a.personal.dateOfBirth) !== null && (<span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Age: {calculateAge(a.personal.dateOfBirth)} yrs
              </span>)}
            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStageBadgeStyle(a.currentStage)}`}>
              {formatStageLabel(a.currentStage)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <button onClick={() => copyText('Reference No', a.referenceNumber)} className="inline-flex items-center gap-1 font-mono font-semibold text-blue-700 hover:underline">
              {a.referenceNumber} <Copy className="h-3 w-3"/>
            </button>
            <span>&bull;</span>
            <button onClick={() => copyText('NIC', a.personal.nicNumber)} className="inline-flex items-center gap-1 hover:text-slate-800">
              NIC: {a.personal.nicNumber} <Copy className="h-3 w-3"/>
            </button>
            <span>&bull;</span>
            <button onClick={() => copyText('Passport', a.passport.number)} className="inline-flex items-center gap-1 hover:text-slate-800">
              Passport: {a.passport.number} <Copy className="h-3 w-3"/>
            </button>
            <span>&bull;</span>
            <span>
              {a.employment.destinationCountry} ({a.employment.jobCategory})
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('documents:upload') && (<Button size="sm" variant="outline" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5"/> Upload Document
            </Button>)}
          {hasPermission('payments:create') && (<Button size="sm" onClick={() => setPaymentModal(true)}>
              <Plus className="h-3.5 w-3.5"/> Record Payment
            </Button>)}
        </div>
      </div>

      {/* 10 Tabs Navigation */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-px">
        {TABS.map((tab) => (<button key={tab} onClick={() => setActiveTab(tab)} className={`shrink-0 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${activeTab === tab
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'}`}>
            {tab}
          </button>))}
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'Overview' && (<div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Financial Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Approved Max Charge</span>
                <span className="font-semibold">{formatCurrency(a.financial?.approvedMaxCharge, a.financial?.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Payable</span>
                <span className="font-semibold">{formatCurrency(a.financial?.totalPayable, a.financial?.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-semibold text-emerald-700">{formatCurrency(a.financial?.amountPaid, a.financial?.currency)}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-semibold text-slate-700">Outstanding Balance</span>
                <span className="font-bold text-amber-700">{formatCurrency(a.financial?.outstandingBalance, a.financial?.currency)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Digital File Checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Uploaded Latest Documents</span>
                <Badge variant="blue">{latestDocs.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Missing Required Documents</span>
                <Badge variant={missingDocs.length > 0 ? 'amber' : 'green'}>{missingDocs.length}</Badge>
              </div>
              {missingDocs.length > 0 && (<div className="mt-2 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-800">
                  Missing: {missingDocs.join(', ')}
                </div>)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Assignment & Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div>
                <span className="text-slate-500">Assigned Officer: </span>
                <span className="font-semibold text-slate-900">{a.employment?.assignedOfficerName || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">Registered: </span>
                <span>{formatDate(a.createdAt)}</span>
              </div>
              <div>
                <span className="text-slate-500">Last Updated: </span>
                <span>{formatDateTime(a.updatedAt)}</span>
              </div>
              {a.internalNotes && (<div className="rounded-lg bg-slate-50 p-2.5 text-slate-700">{a.internalNotes}</div>)}
            </CardContent>
          </Card>
        </div>)}

      {/* TAB 2: Personal Details */}
      {activeTab === 'Personal Details' && (<Card>
          <CardHeader>
            <CardTitle>Personal, Contact & Passport Information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
            <div><span className="text-slate-500 block">Full Name</span><span className="font-semibold">{a.personal.fullName}</span></div>
            <div><span className="text-slate-500 block">NIC Number</span><span className="font-mono font-semibold">{a.personal.nicNumber}</span></div>
            <div>
              <span className="text-slate-500 block">Date of Birth & Age</span>
              <span>
                {formatDate(a.personal.dateOfBirth)}
                {calculateAge(a.personal.dateOfBirth) !== null && (<span className="ml-1.5 font-semibold text-blue-700">
                    ({calculateAge(a.personal.dateOfBirth)} years)
                  </span>)}
              </span>
            </div>
            <div><span className="text-slate-500 block">Gender</span><span className="capitalize">{a.personal.gender}</span></div>
            <div><span className="text-slate-500 block">Marital Status</span><span className="capitalize">{a.personal.maritalStatus}</span></div>
            <div><span className="text-slate-500 block">Nationality</span><span>{a.personal.nationality}</span></div>
            <div><span className="text-slate-500 block">Primary Phone</span><span>{a.contact.primaryPhone}</span></div>
            <div><span className="text-slate-500 block">WhatsApp</span><span>{a.contact.whatsappNumber || '-'}</span></div>
            <div><span className="text-slate-500 block">Email</span><span>{a.contact.email || '-'}</span></div>
            <div className="md:col-span-2"><span className="text-slate-500 block">Permanent Address</span><span>{a.contact.permanentAddress}</span></div>
            <div><span className="text-slate-500 block">District</span><span>{a.contact.district}</span></div>
            <div><span className="text-slate-500 block">Passport Number</span><span className="font-mono font-semibold">{a.passport.number}</span></div>
            <div><span className="text-slate-500 block">Passport Issue Date</span><span>{formatDate(a.passport.issueDate)}</span></div>
            <div><span className="text-slate-500 block">Passport Expiry Date</span><span>{formatDate(a.passport.expiryDate)}</span></div>
          </CardContent>
        </Card>)}

      {/* TAB 3: Family Details */}
      {activeTab === 'Family Details' && (<div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Recorded Family Members & Emergency Contacts</CardTitle></CardHeader>
            <CardContent>
              {profile.familyMembers.length === 0 ? (<p className="py-6 text-center text-xs text-slate-400">No family members recorded yet.</p>) : (<div className="space-y-2">
                  {profile.familyMembers.map((m) => (<div key={m.id} className="flex items-center justify-between rounded-lg border p-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {m.fullName} <Badge variant="slate" className="ml-1">{m.relationship}</Badge>
                          {m.isEmergencyContact && <Badge variant="red" className="ml-1">Emergency Contact</Badge>}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          NIC: {m.nicNumber || '-'} &bull; Phone: {m.phone || '-'}
                        </div>
                      </div>
                      {hasPermission('applicants:update') && (<Button variant="ghost" size="icon" onClick={async () => {
                            await api.delete(`/applicants/${id}/family/${m.id}`);
                            toast.success('Removed family member');
                            loadProfile();
                        }}>
                          <Trash2 className="h-4 w-4 text-rose-500"/>
                        </Button>)}
                    </div>))}
                </div>)}
            </CardContent>
          </Card>

          {hasPermission('applicants:update') && (<Card>
              <CardHeader><CardTitle>Add Family Member</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-3" onSubmit={async (e) => {
                    e.preventDefault();
                    await api.post(`/applicants/${id}/family`, familyForm);
                    toast.success('Family member added.');
                    setFamilyForm({ relationship: 'Spouse', fullName: '', nicNumber: '', phone: '', isEmergencyContact: false });
                    loadProfile();
                }}>
                  <div>
                    <Label>Relationship</Label>
                    <Select value={familyForm.relationship} onChange={(e) => setFamilyForm({ ...familyForm, relationship: e.target.value })}>
                      <option>Spouse</option><option>Child</option><option>Father</option><option>Mother</option><option>Sibling</option><option>Guardian</option>
                    </Select>
                  </div>
                  <div><Label>Full Name *</Label><Input required value={familyForm.fullName} onChange={(e) => setFamilyForm({ ...familyForm, fullName: e.target.value })}/></div>
                  <div><Label>NIC Number</Label><Input value={familyForm.nicNumber} onChange={(e) => setFamilyForm({ ...familyForm, nicNumber: e.target.value })}/></div>
                  <div><Label>Phone</Label><Input value={familyForm.phone} onChange={(e) => setFamilyForm({ ...familyForm, phone: e.target.value })}/></div>
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={familyForm.isEmergencyContact} onChange={(e) => setFamilyForm({ ...familyForm, isEmergencyContact: e.target.checked })}/>
                    Emergency Contact
                  </label>
                  <Button type="submit" size="sm" className="w-full">Add Member</Button>
                </form>
              </CardContent>
            </Card>)}
        </div>)}

      {/* TAB 4: Documents */}
      {activeTab === 'Documents' && (<Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Private Digital File (Firebase Storage)</CardTitle>
              <p className="text-xs text-slate-500">All files are stored privately and accessed via short-lived signed URLs.</p>
            </div>
            {hasPermission('documents:upload') && (<Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-3.5 w-3.5"/> Upload / Replace
              </Button>)}
          </CardHeader>
          <CardContent>
            {profile.documents.length === 0 ? (<p className="py-8 text-center text-xs text-slate-400">No documents uploaded for this applicant yet.</p>) : (<div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">File Name</th>
                      <th className="px-3 py-2.5">Version</th>
                      <th className="px-3 py-2.5">Expiry Date</th>
                      <th className="px-3 py-2.5">Uploaded By</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {profile.documents.map((d) => {
                    const expired = d.expiryDate && new Date(d.expiryDate).getTime() < Date.now();
                    return (<tr key={d.id} className={!d.isLatest ? 'opacity-60 bg-slate-50/50' : ''}>
                          <td className="px-3 py-2.5 font-medium">{d.category}</td>
                          <td className="px-3 py-2.5 flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-blue-600"/> {d.fileName}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={d.isLatest ? 'blue' : 'slate'}>v{d.version}{d.isLatest ? ' (Latest)' : ''}</Badge>
                          </td>
                          <td className="px-3 py-2.5">
                            {d.expiryDate ? (<Badge variant={expired ? 'red' : 'green'}>{formatDate(d.expiryDate)}</Badge>) : ('-')}
                          </td>
                          <td className="px-3 py-2.5 text-slate-500">
                            {d.uploadedByName} ({formatDate(d.uploadedAt)})
                          </td>
                          <td className="px-3 py-2.5 text-right space-x-1">
                            <Button size="sm" variant="outline" onClick={() => openSignedDoc(d.id, false)}>
                              <Eye className="h-3.5 w-3.5"/> Preview
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openSignedDoc(d.id, true)}>
                              <Download className="h-3.5 w-3.5"/>
                            </Button>
                            {hasPermission('documents:delete') && (<Button size="sm" variant="ghost" onClick={() => deleteDoc(d.id)}>
                                <Trash2 className="h-3.5 w-3.5 text-rose-500"/>
                              </Button>)}
                          </td>
                        </tr>);
                })}
                  </tbody>
                </table>
              </div>)}
          </CardContent>
        </Card>)}

      {/* TAB 5: Employment */}
      {activeTab === 'Employment' && (<Card>
          <CardHeader><CardTitle>Employment, Job Order & Qualifications</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
            <div><span className="text-slate-500 block">Destination Country</span><span className="font-semibold">{a.employment.destinationCountry}</span></div>
            <div><span className="text-slate-500 block">Job Category</span><span className="font-semibold">{a.employment.jobCategory}</span></div>
            <div><span className="text-slate-500 block">Employer</span><span>{a.employment.employerName || '-'}</span></div>
            <div><span className="text-slate-500 block">Job Order No</span><span className="font-mono">{a.employment.jobOrderNumber || '-'}</span></div>
            <div><span className="text-slate-500 block">Expected Salary</span><span>{a.employment.expectedSalary ? `${a.employment.salaryCurrency || ''} ${a.employment.expectedSalary}` : '-'}</span></div>
            <div><span className="text-slate-500 block">Contract Period</span><span>{a.employment.contractPeriodMonths ? `${a.employment.contractPeriodMonths} months` : '-'}</span></div>
            <div className="md:col-span-3 border-t pt-3">
              <span className="text-slate-500 block">Education & Professional Qualifications</span>
              <span>{a.educationExperience?.educationalQualifications || '-'} {a.educationExperience?.professionalQualifications ? `| ${a.educationExperience.professionalQualifications}` : ''}</span>
            </div>
          </CardContent>
        </Card>)}

      {/* TAB 6: Application Progress */}
      {activeTab === 'Application Progress' && (<div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {hasPermission('workflow:update') && (<Card>
              <CardHeader><CardTitle>Update Recruitment Stage</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={handleStageUpdate} className="space-y-3">
                  <div>
                    <Label>Next Stage</Label>
                    <Select value={stageForm.toStage} onChange={(e) => setStageForm({ ...stageForm, toStage: e.target.value })}>
                      {stages.map((s) => (<option key={s.key} value={s.key}>{s.order}. {s.name}</option>))}
                    </Select>
                  </div>
                  <div>
                    <Label>Internal Comment</Label>
                    <Textarea value={stageForm.comment} onChange={(e) => setStageForm({ ...stageForm, comment: e.target.value })} placeholder="Reason or verification note..."/>
                  </div>
                  <Button type="submit" size="sm" className="w-full">Save Stage Change</Button>
                </form>
              </CardContent>
            </Card>)}
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Complete Status History</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {profile.stageHistory.map((h) => (<div key={h.id} className="flex items-start justify-between border-l-2 border-blue-600 pl-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {h.fromStage ? `${formatStageLabel(h.fromStage)} → ` : ''}{formatStageLabel(h.toStage)}
                    </div>
                    {h.comment && <p className="text-slate-600 mt-0.5">{h.comment}</p>}
                    <div className="text-[11px] text-slate-400 mt-0.5">Updated by {h.changedByName}</div>
                  </div>
                  <span className="text-[11px] text-slate-400">{formatDateTime(h.changedAt)}</span>
                </div>))}
            </CardContent>
          </Card>
        </div>)}

      {/* TAB 7: Payments */}
      {activeTab === 'Payments' && (<Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Applicant Payment Ledger (Immutable)</CardTitle>
              <p className="text-xs text-slate-500">
                Approved Limit: {formatCurrency(a.financial?.approvedMaxCharge, a.financial?.currency)} &bull; Paid: {formatCurrency(a.financial?.amountPaid, a.financial?.currency)} &bull; Balance: {formatCurrency(a.financial?.outstandingBalance, a.financial?.currency)}
              </p>
            </div>
            {hasPermission('payments:create') && (<Button size="sm" onClick={() => setPaymentModal(true)}>
                <Plus className="h-3.5 w-3.5"/> Record Payment
              </Button>)}
          </CardHeader>
          <CardContent>
            {profile.payments.length === 0 ? (<p className="py-6 text-center text-xs text-slate-400">No payments recorded yet.</p>) : (<table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Receipt No</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Milestone</th>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Collected By</th>
                    <th className="px-3 py-2 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {profile.payments.map((p) => (<tr key={p.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-blue-700">{p.receiptNumber}</td>
                      <td className="px-3 py-2">{formatDate(p.paymentDate)}</td>
                      <td className="px-3 py-2">{p.milestone}</td>
                      <td className="px-3 py-2 uppercase">{p.paymentMethod}</td>
                      <td className="px-3 py-2 font-semibold text-emerald-700">{formatCurrency(p.amount, p.currency)}</td>
                      <td className="px-3 py-2">{p.collectedByName}</td>
                      <td className="px-3 py-2 text-right">
                        <Button size="sm" variant="outline" onClick={() => downloadBlobFromApi(`/payments/${p.id}/receipt`, `${p.receiptNumber}.pdf`)}>
                          <Receipt className="h-3.5 w-3.5"/> Receipt
                        </Button>
                      </td>
                    </tr>))}
                </tbody>
              </table>)}
          </CardContent>
        </Card>)}

      {/* TAB 8: Medical and Police */}
      {activeTab === 'Medical and Police' && (<div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Medical Examination Records</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {profile.medicalRecords.map((m) => (<div key={m.id} className="rounded-lg border p-3 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{m.medicalCenter}</span>
                    <Badge variant={m.result === 'fit' ? 'green' : m.result === 'unfit' ? 'red' : 'amber'}>{m.result}</Badge>
                  </div>
                  <div className="text-slate-500 mt-1">Test: {formatDate(m.testDate)} &bull; Expiry: {formatDate(m.expiryDate)} &bull; Slip: {m.gamcaSlipNumber || '-'}</div>
                </div>))}
              {hasPermission('applicants:update') && (<form className="space-y-2 border-t pt-3" onSubmit={async (e) => {
                    e.preventDefault();
                    await api.post(`/applicants/${id}/medical`, medForm);
                    toast.success('Medical record saved.');
                    setMedForm({ medicalCenter: '', gamcaSlipNumber: '', testDate: '', result: 'pending', expiryDate: '' });
                    loadProfile();
                }}>
                  <Label>Add Medical Record</Label>
                  <Input required placeholder="Medical Center Name" value={medForm.medicalCenter} onChange={(e) => setMedForm({ ...medForm, medicalCenter: e.target.value })}/>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" required value={medForm.testDate} onChange={(e) => setMedForm({ ...medForm, testDate: e.target.value })}/>
                    <Input type="date" value={medForm.expiryDate} onChange={(e) => setMedForm({ ...medForm, expiryDate: e.target.value })}/>
                  </div>
                  <Select value={medForm.result} onChange={(e) => setMedForm({ ...medForm, result: e.target.value })}>
                    <option value="pending">Pending</option><option value="fit">Fit</option><option value="unfit">Unfit</option><option value="referred">Referred</option>
                  </Select>
                  <Button type="submit" size="sm">Save Medical Record</Button>
                </form>)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Police Clearance Records</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {profile.policeRecords.map((p) => (<div key={p.id} className="rounded-lg border p-3 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{p.policeStation}</span>
                    <Badge variant={p.status === 'cleared' ? 'green' : 'amber'}>{p.status}</Badge>
                  </div>
                  <div className="text-slate-500 mt-1">Ref: {p.applicationRef || '-'} &bull; Issued: {formatDate(p.issuedDate)} &bull; Expiry: {formatDate(p.expiryDate)}</div>
                </div>))}
              {hasPermission('applicants:update') && (<form className="space-y-2 border-t pt-3" onSubmit={async (e) => {
                    e.preventDefault();
                    await api.post(`/applicants/${id}/police`, policeForm);
                    toast.success('Police clearance record saved.');
                    setPoliceForm({ policeStation: '', applicationRef: '', appliedDate: '', issuedDate: '', expiryDate: '', status: 'pending' });
                    loadProfile();
                }}>
                  <Label>Add Police Clearance Record</Label>
                  <Input required placeholder="Police Station / Division" value={policeForm.policeStation} onChange={(e) => setPoliceForm({ ...policeForm, policeStation: e.target.value })}/>
                  <Input placeholder="Application Reference" value={policeForm.applicationRef} onChange={(e) => setPoliceForm({ ...policeForm, applicationRef: e.target.value })}/>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={policeForm.issuedDate} onChange={(e) => setPoliceForm({ ...policeForm, issuedDate: e.target.value })}/>
                    <Input type="date" value={policeForm.expiryDate} onChange={(e) => setPoliceForm({ ...policeForm, expiryDate: e.target.value })}/>
                  </div>
                  <Select value={policeForm.status} onChange={(e) => setPoliceForm({ ...policeForm, status: e.target.value })}>
                    <option value="pending">Pending</option><option value="submitted">Submitted</option><option value="cleared">Cleared</option><option value="rejected">Rejected</option>
                  </Select>
                  <Button type="submit" size="sm">Save Police Clearance</Button>
                </form>)}
            </CardContent>
          </Card>
        </div>)}

      {/* TAB 9: Family Background (FBR) */}
      {activeTab === 'Family Background' && (<Card>
          <CardHeader>
            <CardTitle>Family Background Report (FBR)</CardTitle>
            <p className="text-xs text-slate-500">
              Current Verification Status:{' '}
              <Badge variant={profile.fbr?.verificationStatus === 'verified_approved' ? 'green' : 'amber'}>
                {profile.fbr?.verificationStatus || 'not_assessed'}
              </Badge>
            </p>
          </CardHeader>
          <CardContent>
            <form className="grid grid-cols-1 gap-3 md:grid-cols-2" onSubmit={async (e) => {
                e.preventDefault();
                await api.post('/fbr', { applicantId: id, ...fbrForm });
                toast.success('FBR details saved. Authorized verification is still required for approval.');
                loadProfile();
            }}>
              <label className="md:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-800">
                <input type="checkbox" checked={fbrForm.isApplicable} onChange={(e) => setFbrForm({ ...fbrForm, isApplicable: e.target.checked })}/>
                Family Background Report (FBR) is applicable for this applicant
              </label>
              <div><Label>Children Count</Label><Input type="number" min={0} value={fbrForm.childrenCount} onChange={(e) => setFbrForm({ ...fbrForm, childrenCount: e.target.value })}/></div>
              <div><Label>Youngest Child Age (Years)</Label><Input type="number" min={0} value={fbrForm.youngestChildAge} onChange={(e) => setFbrForm({ ...fbrForm, youngestChildAge: e.target.value })}/></div>
              <div><Label>Guardian Name</Label><Input value={fbrForm.guardianName} onChange={(e) => setFbrForm({ ...fbrForm, guardianName: e.target.value })}/></div>
              <div><Label>FBR Reference Number</Label><Input value={fbrForm.referenceNumber} onChange={(e) => setFbrForm({ ...fbrForm, referenceNumber: e.target.value })}/></div>
              <div><Label>Submission Date</Label><Input type="date" value={fbrForm.submissionDate} onChange={(e) => setFbrForm({ ...fbrForm, submissionDate: e.target.value })}/></div>
              <div><Label>Report Received Date</Label><Input type="date" value={fbrForm.reportReceivedDate} onChange={(e) => setFbrForm({ ...fbrForm, reportReceivedDate: e.target.value })}/></div>
              <div className="md:col-span-2"><Label>Child Care Plan Details</Label><Textarea value={fbrForm.childCarePlan} onChange={(e) => setFbrForm({ ...fbrForm, childCarePlan: e.target.value })}/></div>
              <div className="md:col-span-2 flex gap-2">
                {hasPermission('fbr:write') && <Button type="submit" size="sm">Save FBR Record</Button>}
                {hasPermission('fbr:verify') && profile.fbr && profile.fbr.isApplicable && (<Button type="button" size="sm" variant="outline" onClick={async () => {
                    await api.post(`/fbr/${profile.fbr.id}/verify`, {
                        verificationStatus: 'verified_approved',
                        verificationNotes: 'Verified by authorized officer',
                    });
                    toast.success('FBR officially verified & approved.');
                    loadProfile();
                }}>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600"/> Verify & Approve FBR
                  </Button>)}
              </div>
            </form>
          </CardContent>
        </Card>)}

      {/* TAB 10: Activity History */}
      {activeTab === 'Activity History' && (<Card>
          <CardHeader><CardTitle>Applicant Audit & Activity Trail</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {profile.activityHistory.length === 0 ? (<p className="py-6 text-center text-xs text-slate-400">No audit entries found.</p>) : (profile.activityHistory.map((log) => (<div key={log.id} className="flex items-center justify-between rounded-lg border p-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{log.employeeName}</span>{' '}
                    <span className="font-mono text-blue-700">{log.action}</span>
                  </div>
                  <span className="text-slate-400">{formatDateTime(log.timestamp)}</span>
                </div>)))}
          </CardContent>
        </Card>)}

      {/* Upload Document Modal */}
      <Modal open={uploadOpen} onClose={() => { setUploadOpen(false); setUploadFiles([]); }} title="Upload Private Documents" description="You can select multiple images or PDFs at once (e.g. NIC front & back)." size="md">
        <form onSubmit={handleUploadDoc} className="space-y-3">
          <div>
            <Label>Document Category *</Label>
            <Select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
              {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
          <div>
            <Label>Files (PDF, JPG, JPEG, PNG — Multiple allowed, Max 15MB each) *</Label>
            <Input type="file" accept=".pdf,.jpg,.jpeg,.png" multiple onChange={(e) => {
            const picked = Array.from(e.target.files || []);
            if (picked.length > 0) {
                setUploadFiles((prev) => [...prev, ...picked]);
            }
            e.target.value = '';
        }}/>
          </div>
          {uploadFiles.length > 0 && (<div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[11px] font-semibold text-slate-600">
                Selected Files ({uploadFiles.length})
              </div>
              {uploadFiles.map((f, idx) => (<div key={`${f.name}-${idx}`} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs border border-slate-100">
                  <span className="truncate font-medium text-slate-800">{f.name}</span>
                  <button type="button" onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 hover:underline text-[11px] shrink-0">
                    Remove
                  </button>
                </div>))}
            </div>)}
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => { setUploadOpen(false); setUploadFiles([]); }}>Cancel</Button>
            <Button type="submit" disabled={uploading || uploadFiles.length === 0}>
              {uploading ? 'Uploading...' : `Upload ${uploadFiles.length > 1 ? `${uploadFiles.length} Files` : 'Securely'}`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* In-App Document Preview Modal with Close Button */}
      <Modal open={Boolean(previewDoc)} onClose={() => setPreviewDoc(null)} title={previewDoc?.fileName || 'Document Preview'} description="Private document preview (15-minute signed access)" size="xl">
        {previewDoc && (<div className="space-y-4">
            <div className="flex items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-900/5 min-h-[360px]">
              {previewDoc.mimeType === 'application/pdf' ? (<iframe src={previewDoc.url} title={previewDoc.fileName} className="h-[70vh] w-full"/>) : (<img src={previewDoc.url} alt={previewDoc.fileName} className="max-h-[70vh] w-auto object-contain"/>)}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <Button variant="outline" size="sm" onClick={() => openSignedDoc(previewDoc.docId, true)}>
                <Download className="h-3.5 w-3.5"/> Download
              </Button>
              <Button size="sm" onClick={() => setPreviewDoc(null)}>
                Close
              </Button>
            </div>
          </div>)}
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={paymentModal} onClose={() => { setPaymentModal(false); setLimitWarning(null); }} title="Record Applicant Payment" size="md">
        {limitWarning && (<div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <div className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5"/>
              <div>
                Approved Recruitment Fee Limit Warning
                <p className="mt-1 font-normal">{limitWarning}</p>
              </div>
            </div>
            <Button size="sm" variant="destructive" className="mt-3" onClick={(e) => handlePaymentSubmit(e, true)}>
              Confirm & Log Exceeding Limit
            </Button>
          </div>)}
        <form onSubmit={(e) => handlePaymentSubmit(e, false)} className="space-y-3">
          <div><Label>Amount ({a.financial?.currency || 'LKR'}) *</Label><Input type="number" min={1} required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}/></div>
          <div>
            <Label>Payment Method *</Label>
            <Select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card Payment</option>
              <option value="installment">Installment</option>
            </Select>
          </div>
          <div><Label>Milestone / Purpose</Label><Input value={payForm.milestone} onChange={(e) => setPayForm({ ...payForm, milestone: e.target.value })}/></div>
          <div><Label>Transaction Reference</Label><Input value={payForm.transactionReference} onChange={(e) => setPayForm({ ...payForm, transactionReference: e.target.value })}/></div>
          <div><Label>Notes</Label><Textarea rows={2} value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}/></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPaymentModal(false)}>Cancel</Button>
            <Button type="submit">Record Immutable Payment</Button>
          </div>
        </form>
      </Modal>
    </div>);
};
