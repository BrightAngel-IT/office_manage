import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Select,
  Skeleton,
  EmptyState,
} from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import { toast } from 'sonner';

export const FbrPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [records, setRecords] = useState<any[]>([]);
  const [rules, setRules] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/fbr', { params: { status: statusFilter || undefined } });
      setRecords(res.data.records || []);
      setRules(res.data.rules || null);
    } catch {
      toast.error('Failed to load FBR records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleVerify = async (id: string, verificationStatus: string) => {
    try {
      await api.post(`/fbr/${id}/verify`, {
        verificationStatus,
        verificationNotes: `Marked ${verificationStatus} via FBR module`,
      });
      toast.success('FBR verification status updated.');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Verification failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Family Background Reports (FBR)</h2>
          <p className="text-xs text-slate-500">
            Configurable FBR eligibility assessment, Child Care Plans, and authorized officer verification
          </p>
        </div>
        <Select className="w-56" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Verification Statuses</option>
          <option value="pending">Pending</option>
          <option value="submitted">Submitted</option>
          <option value="verified_approved">Verified & Approved</option>
          <option value="requires_revision">Requires Revision</option>
          <option value="rejected">Rejected</option>
          <option value="not_applicable">Not Applicable</option>
        </Select>
      </div>

      {rules && (
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
          <div>
            <span className="font-semibold">Configured Eligibility Policy: </span>
            {rules.description}
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>FBR Registry</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : records.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-6 w-6" />}
              title="No FBR assessments yet"
              description="Open an applicant's profile and use the Family Background tab to assess FBR applicability."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Applicable</th>
                    <th className="px-4 py-3">Children / Care Plan</th>
                    <th className="px-4 py-3">FBR Ref & Dates</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Responsible Officer</th>
                    <th className="px-4 py-3 text-right">Authorized Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link to={`/applicants/${r.applicantId}`} className="font-semibold text-blue-700 hover:underline">
                          {r.applicantName}
                        </Link>
                        <div className="font-mono text-[11px] text-slate-500">{r.applicantRef}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.isApplicable ? 'blue' : 'slate'}>
                          {r.isApplicable ? 'Required' : 'Not Applicable'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div>Children: {r.childrenCount || 0}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {r.childCarePlan || 'No child care plan entered'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        <div className="font-mono">{r.referenceNumber || '-'}</div>
                        <div className="text-slate-500">Submitted: {formatDate(r.submissionDate)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            r.verificationStatus === 'verified_approved'
                              ? 'green'
                              : r.verificationStatus === 'rejected'
                                ? 'red'
                                : 'amber'
                          }
                        >
                          {r.verificationStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{r.officerResponsibleName || '-'}</td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {hasPermission('fbr:verify') && r.isApplicable && r.verificationStatus !== 'verified_approved' && (
                          <Button size="sm" variant="outline" onClick={() => handleVerify(r.id, 'verified_approved')}>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Verify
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
    </div>
  );
};
