import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Eye, Download, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, Select, Badge, Button, Skeleton, EmptyState } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import { toast } from 'sonner';

export const DocumentsPage: React.FC = () => {
  const [docs, setDocs] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents', { params: { category: category || undefined } });
      setDocs(res.data.documents || []);
      setCategories(res.data.categories || []);
    } catch {
      toast.error('Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [category]);

  const now = Date.now();
  const soon = now + 30 * 24 * 60 * 60 * 1000;
  const filtered = docs.filter((d) => {
    if (expiryFilter === 'all') return true;
    if (!d.expiryDate) return false;
    const t = new Date(d.expiryDate).getTime();
    if (expiryFilter === 'expired') return t < now;
    return t >= now && t <= soon;
  });

  const openSigned = async (id: string, download = false) => {
    try {
      const res = await api.get(`/documents/${id}/signed-url`, { params: { download: download ? 'true' : 'false' } });
      window.open(res.data.url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Unable to open document');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Document Management Center</h2>
        <p className="text-xs text-slate-500">
          Private Firebase Storage repository with version control and expiry tracking
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-wrap gap-3 p-4">
          <Select className="w-64" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All 18 Document Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <Select className="w-56" value={expiryFilter} onChange={(e) => setExpiryFilter(e.target.value as any)}>
            <option value="all">All Expiry Statuses</option>
            <option value="expiring">Expiring Within 30 Days</option>
            <option value="expired">Expired Only</option>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No documents match"
              description="Upload documents from an individual applicant's digital file to manage them here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Version</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Uploaded By</th>
                    <th className="px-4 py-3 text-right">Secure Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((d) => {
                    const expTs = d.expiryDate ? new Date(d.expiryDate).getTime() : null;
                    const isExp = expTs !== null && expTs < now;
                    const isSoon = expTs !== null && expTs >= now && expTs <= soon;
                    return (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <Link to={`/applicants/${d.applicantId}`} className="font-semibold text-blue-700 hover:underline">
                            {d.applicantName}
                          </Link>
                          <div className="font-mono text-[11px] text-slate-500">{d.applicantRef}</div>
                        </td>
                        <td className="px-4 py-3 font-medium">{d.category}</td>
                        <td className="px-4 py-3">{d.fileName}</td>
                        <td className="px-4 py-3"><Badge variant="blue">v{d.version}</Badge></td>
                        <td className="px-4 py-3">
                          {d.expiryDate ? (
                            <Badge variant={isExp ? 'red' : isSoon ? 'amber' : 'green'}>
                              {(isExp || isSoon) && <AlertTriangle className="mr-1 h-3 w-3" />}
                              {formatDate(d.expiryDate)}
                            </Badge>
                          ) : '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{d.uploadedByName}</td>
                        <td className="px-4 py-3 text-right space-x-1">
                          <Button size="sm" variant="outline" onClick={() => openSigned(d.id, false)}>
                            <Eye className="h-3.5 w-3.5" /> Preview
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openSigned(d.id, true)}>
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
