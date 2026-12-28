import React, { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { api, downloadBlobFromApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, Button, Skeleton } from '@/components/ui/primitives';
import { toast } from 'sonner';

const REPORT_TYPES = [
  { key: 'total_applicants', label: 'Total Applicants' },
  { key: 'country_wise', label: 'Country-wise Applicants' },
  { key: 'job_category', label: 'Job Category Statistics' },
  { key: 'application_status', label: 'Application Status' },
  { key: 'departed', label: 'Departed Applicants' },
  { key: 'pending_applications', label: 'Pending Applications' },
  { key: 'missing_documents', label: 'Missing Documents' },
  { key: 'expired_documents', label: 'Expired / Expiring Documents' },
  { key: 'payment_collection', label: 'Payment Collections' },
  { key: 'outstanding_payments', label: 'Outstanding Payments' },
  { key: 'employee_performance', label: 'Employee Performance' },
  { key: 'job_orders', label: 'Job Orders Summary' },
];

export const ReportsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [selected, setSelected] = useState('country_wise');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/reports/${selected}`)
      .then((res) => setReport(res.data))
      .catch(() => toast.error('Failed to generate report'))
      .finally(() => setLoading(false));
  }, [selected]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Reports & Analytics</h2>
          <p className="text-xs text-slate-500">
            Generate live compliance, operational, and financial reports with Excel & PDF exports
          </p>
        </div>
        {hasPermission('reports:export') && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadBlobFromApi(`/reports/${selected}/export/excel`, `FEMS-${selected}.xlsx`)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export Excel
            </Button>
            <Button
              size="sm"
              onClick={() => downloadBlobFromApi(`/reports/${selected}/export/pdf`, `FEMS-${selected}.pdf`)}
            >
              <Download className="h-3.5 w-3.5" /> Export PDF
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {REPORT_TYPES.map((r) => (
          <button
            key={r.key}
            onClick={() => setSelected(r.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              selected === r.key
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-700" />
            {report?.title || 'Loading Report...'}
          </CardTitle>
          {report?.subtitle && <p className="text-xs text-slate-500">{report.subtitle}</p>}
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : !report?.rows?.length ? (
            <p className="py-10 text-center text-xs text-slate-400">No records matched this report.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    {report.columns.map((c: any) => (
                      <th key={c.key} className="px-4 py-3 font-semibold">{c.header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {report.rows.map((row: any, i: number) => (
                    <tr key={i} className="hover:bg-slate-50">
                      {report.columns.map((c: any) => (
                        <td key={c.key} className="px-4 py-2.5 text-slate-800">
                          {row[c.key] ?? '-'}
                        </td>
                      ))}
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
