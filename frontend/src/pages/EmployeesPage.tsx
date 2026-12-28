import React, { useEffect, useState } from 'react';
import { UserPlus, Shield, Power } from 'lucide-react';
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
  Select,
  Modal,
  Skeleton,
} from '@/components/ui/primitives';
import { formatDateTime, getRoleLabel } from '@/lib/utils';
import { toast } from 'sonner';

export const EmployeesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [employees, setEmployees] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [allPerms, setAllPerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    designation: '',
    department: '',
    role: 'recruitment_officer',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [eRes, rRes] = await Promise.all([api.get('/employees'), api.get('/roles')]);
      setEmployees(eRes.data.employees || []);
      setRoles(rRes.data.roles || []);
      setAllPerms(rRes.data.allPermissions || []);
    } catch {
      toast.error('Failed to load employees & roles');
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
      await api.post('/employees', form);
      toast.success('Employee account created in Firebase Auth & Firestore.');
      setOpen(false);
      setForm({ fullName: '', email: '', password: '', phone: '', designation: '', department: '', role: 'recruitment_officer' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to create employee');
    }
  };

  const toggleActive = async (emp: any) => {
    try {
      await api.patch(`/employees/${emp.uid}`, { isActive: !emp.isActive });
      toast.success(`${emp.fullName} ${emp.isActive ? 'deactivated' : 'activated'}.`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Action failed');
    }
  };

  const toggleRolePermission = async (role: any, perm: string) => {
    if (role.key === 'super_admin') return;
    const has = role.permissions.includes(perm);
    const updated = has ? role.permissions.filter((p: string) => p !== perm) : [...role.permissions, perm];
    try {
      await api.put(`/roles/${role.key}`, { permissions: updated });
      toast.success(`Updated permissions for ${role.name}`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Permission update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Management & RBAC</h2>
          <p className="text-xs text-slate-500">
            Admin-provisioned internal staff accounts and configurable role permission matrix
          </p>
        </div>
        {hasPermission('employees:manage') && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <UserPlus className="h-4 w-4" /> Create Employee
          </Button>
        )}
      </div>

      <Card>
        <CardHeader><CardTitle>Authorized Office Staff ({employees.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Designation</th>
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
                      <td className="px-4 py-3"><Badge variant="blue">{getRoleLabel(e.role)}</Badge></td>
                      <td className="px-4 py-3 text-slate-600">{e.designation || '-'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={e.isActive ? 'green' : 'red'}>{e.isActive ? 'Active' : 'Deactivated'}</Badge>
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

      {/* Configurable Role Permissions Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-blue-700" /> Configurable Role Permissions Matrix
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2">Permission</th>
                {roles.map((r) => (
                  <th key={r.key} className="px-3 py-2 text-center">{r.name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {allPerms.map((perm) => (
                <tr key={perm} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-700">{perm}</td>
                  {roles.map((r) => {
                    const checked = r.permissions.includes(perm);
                    return (
                      <td key={r.key} className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={r.key === 'super_admin' || !hasPermission('roles:manage')}
                          onChange={() => toggleRolePermission(r, perm)}
                          className="h-4 w-4 accent-blue-700"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Internal Employee Account" size="md">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><Label>Full Name *</Label><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Work Email *</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Initial Password (min 8 chars) *</Label><Input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div>
            <Label>Assigned Role *</Label>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="recruitment_officer">Recruitment Officer</option>
              <option value="document_officer">Document Officer</option>
              <option value="finance_officer">Finance Officer</option>
              <option value="manager">Manager</option>
              <option value="management_viewer">Management Viewer</option>
              <option value="super_admin">Super Admin</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
