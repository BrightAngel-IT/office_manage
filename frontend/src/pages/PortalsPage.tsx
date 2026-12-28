import React, { useEffect, useState } from 'react';
import { Globe, ExternalLink, Plus, Trash2, Copy, Search } from 'lucide-react';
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
  Textarea,
  Modal,
  Skeleton,
} from '@/components/ui/primitives';
import { toast } from 'sonner';

export const PortalsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [portals, setPortals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', url: 'https://', category: 'Employment & Licensing', description: '' });

  // Quick applicant reference helper for manual government portal verification
  const [quickSearch, setQuickSearch] = useState('');
  const [quickApplicants, setQuickApplicants] = useState<any[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/portals');
      setPortals(res.data.portals || []);
    } catch {
      toast.error('Failed to load government portals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const searchApplicant = async () => {
    if (!quickSearch.trim()) return;
    try {
      const res = await api.get('/applicants', { params: { search: quickSearch, limit: 5 } });
      setQuickApplicants(res.data.applicants || []);
    } catch {
      // ignore
    }
  };

  const copy = (label: string, val: string) => {
    navigator.clipboard.writeText(val);
    toast.success(`Copied ${label}: ${val}`);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/portals', form);
      toast.success('Official portal link added.');
      setOpen(false);
      setForm({ name: '', url: 'https://', category: 'Employment & Licensing', description: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to add portal');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Government Website Portal Center</h2>
          <p className="text-xs text-slate-500">
            Authorized external shortcuts for manual verification on official Sri Lankan government portals
          </p>
        </div>
        {hasPermission('portals:manage') && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Add Portal Link
          </Button>
        )}
      </div>

      {/* Quick Copy Applicant Reference Utility */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Quick-lookup applicant to copy NIC, Passport, or Ref No before opening a portal..."
                className="pl-9"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchApplicant()}
              />
            </div>
            <Button variant="outline" size="sm" onClick={searchApplicant}>
              Lookup
            </Button>
          </div>
          {quickApplicants.length > 0 && (
            <div className="mt-3 space-y-2">
              {quickApplicants.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-900">{a.personal.fullName}</span>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => copy('Ref No', a.referenceNumber)}>
                      <Copy className="h-3 w-3" /> {a.referenceNumber}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copy('NIC', a.personal.nicNumber)}>
                      <Copy className="h-3 w-3" /> NIC: {a.personal.nicNumber}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => copy('Passport', a.passport.number)}>
                      <Copy className="h-3 w-3" /> PP: {a.passport.number}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Portal Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-40 w-full" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {portals.map((p) => (
            <Card key={p.id || p.url} className="flex flex-col justify-between hover:border-blue-300 transition-colors">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <Globe className="h-5 w-5" />
                  </div>
                  <Badge variant="slate">{p.category}</Badge>
                </div>
                <CardTitle className="mt-2 text-sm">{p.name}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-4">
                <p className="text-xs text-slate-600">{p.description}</p>
                <div className="flex items-center justify-between gap-2 border-t pt-3">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Open Official Portal <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  {hasPermission('portals:manage') && p.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => {
                        await api.delete(`/portals/${p.id}`);
                        toast.success('Portal link removed');
                        load();
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-slate-400 hover:text-rose-600" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Official Government Portal" size="md">
        <form onSubmit={handleAdd} className="space-y-3">
          <div><Label>Portal Name *</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><Label>Official URL *</Label><Input type="url" required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></div>
          <div><Label>Category</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
          <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Add Portal</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
