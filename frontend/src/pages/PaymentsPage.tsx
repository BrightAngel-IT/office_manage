import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Receipt, RotateCcw } from 'lucide-react';
import { api, downloadBlobFromApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Badge,
  Button,
  Select,
  Input,
  Label,
  Textarea,
  Modal,
  Skeleton,
  EmptyState,
} from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

export const PaymentsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [period, setPeriod] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [adjTarget, setAdjTarget] = useState<any>(null);
  const [adjForm, setAdjForm] = useState({ adjustmentType: 'refund', amount: '', reason: '' });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/payments', { params: { period } });
      setData(res.data);
    } catch {
      toast.error('Failed to load financial records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [period]);

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjTarget) return;
    try {
      await api.post('/payments/adjustments', {
        applicantId: adjTarget.applicantId,
        originalPaymentId: adjTarget.id,
        adjustmentType: adjForm.adjustmentType,
        amount: Number(adjForm.amount),
        reason: adjForm.reason,
      });
      toast.success('Immutable reversal/refund adjustment recorded.');
      setAdjTarget(null);
      setAdjForm({ adjustmentType: 'refund', amount: '', reason: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Adjustment failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Payments & Financial Management</h2>
          <p className="text-xs text-slate-500">
            Immutable transaction ledger, SLBFE fee limit compliance, receipts, and adjustment trail
          </p>
        </div>
        <Select className="w-48" value={period} onChange={(e) => setPeriod(e.target.value as any)}>
          <option value="all">All Time</option>
          <option value="daily">Daily (Last 24h)</option>
          <option value="weekly">Weekly (Last 7d)</option>
          <option value="monthly">Monthly (Last 30d)</option>
        </Select>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Gross Collected</div><div className="mt-1 text-lg font-bold text-emerald-700">{formatCurrency(data.summary.totalCollected)}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Refunds / Reversals</div><div className="mt-1 text-lg font-bold text-rose-700">{formatCurrency(data.summary.totalRefundedOrReversed)}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Net Collected</div><div className="mt-1 text-lg font-bold text-blue-800">{formatCurrency(data.summary.netCollected)}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Transactions</div><div className="mt-1 text-lg font-bold text-slate-900">{data.summary.transactionCount}</div></CardContent></Card>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Immutable Payment Transactions</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : !data?.payments?.length ? (
            <EmptyState
              icon={<CreditCard className="h-6 w-6" />}
              title="No payments recorded in this period"
              description="Open an applicant profile to record payments against their configured recruitment fee."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Receipt No</th>
                    <th className="px-4 py-3">Applicant</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Method & Ref</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Collected By</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-blue-700">
                        {p.receiptNumber}
                        {p.exceededApprovedLimit && (
                          <Badge variant="amber" className="ml-1.5">Limit Alert</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Link to={`/applicants/${p.applicantId}`} className="font-semibold text-slate-900 hover:underline">
                          {p.applicantName}
                        </Link>
                        <div className="font-mono text-[11px] text-slate-500">{p.applicantRef}</div>
                      </td>
                      <td className="px-4 py-3">{formatDate(p.paymentDate)}</td>
                      <td className="px-4 py-3">
                        <span className="uppercase font-medium">{p.paymentMethod}</span>
                        {p.transactionReference && <div className="text-[11px] text-slate-500">{p.transactionReference}</div>}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700">{formatCurrency(p.amount, p.currency)}</td>
                      <td className="px-4 py-3 text-slate-600">{p.collectedByName}</td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => downloadBlobFromApi(`/payments/${p.id}/receipt`, `${p.receiptNumber}.pdf`)}
                        >
                          <Receipt className="h-3.5 w-3.5" /> Receipt
                        </Button>
                        {hasPermission('payments:adjust') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setAdjTarget(p);
                              setAdjForm({ adjustmentType: 'refund', amount: String(p.amount), reason: '' });
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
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

      <Modal
        open={Boolean(adjTarget)}
        onClose={() => setAdjTarget(null)}
        title="Record Refund / Reversal Adjustment"
        description="Original payment records are never modified or deleted. Corrections are logged as separate adjustment transactions."
        size="md"
      >
        <form onSubmit={handleAdjustment} className="space-y-3">
          <div>
            <Label>Adjustment Type</Label>
            <Select value={adjForm.adjustmentType} onChange={(e) => setAdjForm({ ...adjForm, adjustmentType: e.target.value })}>
              <option value="refund">Applicant Refund</option>
              <option value="reversal">Payment Reversal (Entry Correction)</option>
              <option value="fee_waiver">Fee Waiver</option>
            </Select>
          </div>
          <div><Label>Amount *</Label><Input type="number" min={1} required value={adjForm.amount} onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })} /></div>
          <div><Label>Mandatory Audit Reason *</Label><Textarea required value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAdjTarget(null)}>Cancel</Button>
            <Button type="submit">Log Adjustment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
