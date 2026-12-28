import React, { useEffect, useState } from 'react';
import { Briefcase, Plus, Building } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  Badge,
  Modal,
  Skeleton,
  EmptyState,
} from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

export const JobOrdersPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [jobOrders, setJobOrders] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    jobOrderNumber: '',
    country: 'United Arab Emirates',
    employerName: '',
    employerContact: '',
    jobCategory: '',
    vacancies: '5',
    salary: '',
    currency: 'AED',
    contractPeriodMonths: '24',
    requiredQualifications: '',
    requiredExperience: '',
    expiryDate: '',
    approvedFeeLimit: '',
    slbfeApprovalRef: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [joRes, cRes] = await Promise.all([
        api.get('/job-orders'),
        api.get('/settings/countries'),
      ]);
      setJobOrders(joRes.data.jobOrders || []);
      setCountries(cRes.data.countries || []);
    } catch {
      toast.error('Failed to load job orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/job-orders', form);
      toast.success('Job order created.');
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create job order');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Job Orders & Employers</h2>
          <p className="text-xs text-slate-500">
            Manage foreign employer demands, vacancy tracking, and SLBFE-approved recruitment fee limits
          </p>
        </div>
        {hasPermission('job_orders:write') && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New Job Order
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
          ) : jobOrders.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title="No job orders configured"
              description="Create a job order to track employer vacancies and approved recruitment fees."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Job Order No</th>
                    <th className="px-4 py-3">Employer & Country</th>
                    <th className="px-4 py-3">Job Category</th>
                    <th className="px-4 py-3">Vacancies (Avail / Total)</th>
                    <th className="px-4 py-3">Salary</th>
                    <th className="px-4 py-3">Approved Fee Limit</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {jobOrders.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-blue-700">{j.jobOrderNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1">
                          <Building className="h-3.5 w-3.5 text-slate-400" /> {j.employerName}
                        </div>
                        <div className="text-[11px] text-slate-500">{j.country}</div>
                      </td>
                      <td className="px-4 py-3 font-medium">{j.jobCategory}</td>
                      <td className="px-4 py-3">
                        <Badge variant={j.availableVacancies > 0 ? 'blue' : 'slate'}>
                          {j.availableVacancies} / {j.vacancies} open
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {j.salary ? `${j.currency} ${Number(j.salary).toLocaleString()}` : '-'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {formatCurrency(j.approvedFeeLimit, j.approvedFeeCurrency || 'LKR')}
                      </td>
                      <td className="px-4 py-3">{formatDate(j.expiryDate)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={j.status === 'open' ? 'green' : 'slate'}>{j.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create New Job Order" size="lg">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div><Label>Job Order Number (leave blank for auto)</Label><Input value={form.jobOrderNumber} onChange={(e) => setForm({ ...form, jobOrderNumber: e.target.value })} /></div>
          <div>
            <Label>Destination Country *</Label>
            <Select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
              {countries.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
            </Select>
          </div>
          <div><Label>Employer Name *</Label><Input required value={form.employerName} onChange={(e) => setForm({ ...form, employerName: e.target.value })} /></div>
          <div><Label>Employer Contact</Label><Input value={form.employerContact} onChange={(e) => setForm({ ...form, employerContact: e.target.value })} /></div>
          <div><Label>Job Category *</Label><Input required value={form.jobCategory} onChange={(e) => setForm({ ...form, jobCategory: e.target.value })} /></div>
          <div><Label>Number of Vacancies *</Label><Input type="number" min={1} required value={form.vacancies} onChange={(e) => setForm({ ...form, vacancies: e.target.value })} /></div>
          <div><Label>Salary</Label><Input type="number" min={0} value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} /></div>
          <div><Label>Salary Currency</Label><Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></div>
          <div><Label>Approved Recruitment Fee Limit (LKR)</Label><Input type="number" min={0} value={form.approvedFeeLimit} onChange={(e) => setForm({ ...form, approvedFeeLimit: e.target.value })} /></div>
          <div><Label>Job Order Expiry Date</Label><Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></div>
          <div><Label>SLBFE Approval Reference</Label><Input value={form.slbfeApprovalRef} onChange={(e) => setForm({ ...form, slbfeApprovalRef: e.target.value })} /></div>
          <div><Label>Contract Period (Months)</Label><Input type="number" min={1} value={form.contractPeriodMonths} onChange={(e) => setForm({ ...form, contractPeriodMonths: e.target.value })} /></div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Job Order</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
