import React, { useEffect, useState } from 'react';
import { UserPlus, Power, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Input,
  Label,
  Modal,
  Skeleton,
} from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';

export const EmployeesPage = () => {
  const { hasPermission } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    designation: '',
    department: '',
    role: 'office_staff',
  });

  const load = async () => {
    setLoading(true);
    try {
      const eRes = await api.get('/employees');
      setEmployees(eRes.data.employees || []);
    } catch {
      toast.error('Failed to load office staff');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/employees', { ...form, role: 'office_staff' });
      toast.success('Office staff account created in Firebase Auth & Firestore.');
      setOpen(false);
      setForm({
        fullName: '',
        email: '',
        password: '',
        phone: '',
        designation: '',
        department: '',
        role: 'office_staff',
      });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to create staff account');
    }
  };

  const toggleActive = async (emp) => {
    try {
      await api.patch(`/employees/${emp.uid}`, { isActive: !emp.isActive });
      toast.success(`${emp.fullName} ${emp.isActive ? 'deactivated' : 'activated'}.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Office Staff Management</h2>
          <p className="text-xs text-slate-500">
            Internal staff accounts — all active employees share the unified Office Staff role with full access
          </p>
        </div>
        {hasPermission('employees:manage') && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add Staff Member
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-blue-700" />
        <span>
          <strong>Unified Office Role:</strong> Every active staff member can manage applicants, documents, workflow stages, FBR, job orders, payments, and reports. Every action is logged individually in Audit Logs.
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authorized Office Staff ({employees.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Designation</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {employees.map((e) => (
                    <tr key={e.uid} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{e.fullName}</div>
                        <div className="text-[11px] text-slate-500">{e.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="blue">Office Staff</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{e.designation || '-'}</td>
                      <td className="px-4 py-3 text-slate-600">{e.phone || '-'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={e.isActive ? 'green' : 'red'}>
                          {e.isActive ? 'Active' : 'Deactivated'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(e.lastLoginAt)}</td>
                      <td className="px-4 py-3 text-right">
                        {hasPermission('employees:manage') && (
                          <Button size="sm" variant="outline" onClick={() => toggleActive(e)}>
                            <Power className="h-3.5 w-3.5" /> {e.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Office Staff Account" size="md">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <Label>Full Name *</Label>
            <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <Label>Work Email *</Label>
            <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <Label>Initial Password (min 8 chars) *</Label>
            <Input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Designation</Label>
              <Input placeholder="e.g. Office Coordinator" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Staff Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
