import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserPlus,
  Clock,
  FileWarning,
  Stethoscope,
  ShieldAlert,
  Stamp,
  PlaneTakeoff,
  CheckCircle2,
  XCircle,
  Wallet,
  CreditCard,
  CalendarClock,
  Bell,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { api } from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Badge,
  Button,
  Skeleton,
} from '@/components/ui/primitives';
import { formatCurrency, formatDate, formatStageLabel, getStageBadgeStyle } from '@/lib/utils';
import { toast } from 'sonner';

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard');
      setData(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleRunAlertsScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/notifications/scan');
      toast.success(`Alerts scan complete (${res.data.created} new alert(s) generated).`);
      await loadDashboard();
    } catch {
      toast.error('Failed to scan alerts');
    } finally {
      setScanning(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  const k = data.kpis;
  const statCards = [
    { label: 'Total Applicants', value: k.totalApplicants, icon: Users, color: 'text-blue-700 bg-blue-50' },
    { label: 'New Applicants', value: k.newApplicants, icon: UserPlus, color: 'text-sky-700 bg-sky-50' },
    { label: 'Currently Processing', value: k.processingApplicants, icon: Clock, color: 'text-indigo-700 bg-indigo-50' },
    { label: 'Awaiting Documents', value: k.awaitingDocuments, icon: FileWarning, color: 'text-amber-700 bg-amber-50' },
    { label: 'Awaiting Medical', value: k.awaitingMedical, icon: Stethoscope, color: 'text-amber-700 bg-amber-50' },
    { label: 'Awaiting Police Clearance', value: k.awaitingPolice, icon: ShieldAlert, color: 'text-amber-700 bg-amber-50' },
    { label: 'Awaiting Visa Approval', value: k.awaitingVisa, icon: Stamp, color: 'text-indigo-700 bg-indigo-50' },
    { label: 'Ready for Departure', value: k.readyForDeparture, icon: PlaneTakeoff, color: 'text-blue-700 bg-blue-50' },
    { label: 'Successfully Departed', value: k.departedApplicants, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50' },
    { label: 'Cancelled Applications', value: k.cancelledApplications, icon: XCircle, color: 'text-rose-700 bg-rose-50' },
    {
      label: 'Pending Payments',
      value: `${formatCurrency(k.pendingPaymentsAmount)} (${k.pendingPaymentsCount})`,
      icon: Wallet,
      color: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Total Collected Payments',
      value: formatCurrency(k.totalCollectedPayments),
      icon: CreditCard,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Upcoming Doc Expirations',
      value: k.upcomingDocumentExpirations,
      icon: CalendarClock,
      color: 'text-rose-700 bg-rose-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Executive Management Dashboard</h2>
          <p className="text-xs text-slate-500">
            Live operational overview from Cloud Firestore records
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRunAlertsScan} disabled={scanning}>
            <Bell className="h-3.5 w-3.5" />
            {scanning ? 'Scanning...' : 'Scan Expiry Alerts'}
          </Button>
          <Button variant="outline" size="sm" onClick={loadDashboard}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="hover:border-blue-200 transition-colors">
              <CardContent className="flex items-center justify-between p-4">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-slate-500">{s.label}</p>
                  <p className="mt-1 truncate text-lg font-bold text-slate-900">{s.value}</p>
                </div>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${s.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Country-wise Applicants</CardTitle>
            <CardDescription>Distribution of active applicants by destination country</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {data.countryChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No applicant data yet. Register applicants to populate this chart.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.countryChart} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="country" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Applicants" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Recruitment Statistics</CardTitle>
            <CardDescription>Registrations vs. Departed placements over the last 6 months</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyStats} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="registered"
                  name="Registered"
                  stroke="#1d4ed8"
                  fill="#dbeafe"
                />
                <Area
                  type="monotone"
                  dataKey="departed"
                  name="Departed"
                  stroke="#059669"
                  fill="#d1fae5"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Status Breakdown + Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Applicant Registrations</CardTitle>
              <CardDescription>Latest applicants entered into FEMS</CardDescription>
            </div>
            <Link to="/applicants" className="text-xs font-medium text-blue-700 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentApplicants.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No applicants registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="pb-2 font-medium">Reference</th>
                      <th className="pb-2 font-medium">Applicant Name</th>
                      <th className="pb-2 font-medium">Destination</th>
                      <th className="pb-2 font-medium">Stage</th>
                      <th className="pb-2 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentApplicants.map((a: any) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="py-2.5 font-mono font-medium text-blue-700">
                          <Link to={`/applicants/${a.id}`} className="hover:underline">
                            {a.referenceNumber}
                          </Link>
                        </td>
                        <td className="py-2.5 font-medium text-slate-900">{a.fullName}</td>
                        <td className="py-2.5 text-slate-600">{a.destinationCountry}</td>
                        <td className="py-2.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStageBadgeStyle(a.currentStage)}`}>
                            {formatStageLabel(a.currentStage)}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-500">{formatDate(a.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Important Notifications</CardTitle>
              <CardDescription>Expirations & overdue reminders</CardDescription>
            </div>
            <Link to="/notifications" className="text-xs font-medium text-blue-700 hover:underline">
              All Alerts
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No unread alerts.</p>
            ) : (
              data.notifications.map((n: any) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{n.title}</span>
                    <Badge variant={n.severity === 'critical' ? 'red' : n.severity === 'warning' ? 'amber' : 'blue'}>
                      {n.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{n.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Payments + Employee Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Payments</CardTitle>
              <CardDescription>Latest recorded applicant fee transactions</CardDescription>
            </div>
            <Link to="/payments" className="text-xs font-medium text-blue-700 hover:underline">
              Finance Ledger
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentPayments.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No payments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {data.recentPayments.map((p: any) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {p.applicantName}{' '}
                        <span className="font-mono text-[11px] text-slate-500">({p.receiptNumber})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.paymentMethod} &bull; {formatDate(p.paymentDate)} &bull; by {p.collectedByName}
                      </div>
                    </div>
                    <div className="font-bold text-emerald-700">
                      {formatCurrency(p.amount, p.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Employee Activities</CardTitle>
              <CardDescription>Live immutable office audit stream</CardDescription>
            </div>
            <Link to="/audit-logs" className="text-xs font-medium text-blue-700 hover:underline">
              Audit Logs
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentActivities.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No activity logs yet.</p>
            ) : (
              <div className="space-y-2">
                {data.recentActivities.slice(0, 6).map((log: any) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{log.employeeName}</span>{' '}
                      <span className="text-slate-600">{log.action}</span>
                      {log.entityLabel && (
                        <span className="text-blue-700"> &mdash; {log.entityLabel}</span>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatDate(log.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
