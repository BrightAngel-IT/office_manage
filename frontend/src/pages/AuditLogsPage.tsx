import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, Badge, Button, Input, Skeleton, EmptyState } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/audit-logs', { params: { action: actionFilter || undefined, limit: 150 } });
      setLogs(res.data.logs || []);
    } catch {
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Activity & Audit Logs</h2>
          <p className="text-xs text-slate-500">
            Immutable security and operational audit trail (read-only; cannot be edited or deleted)
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="Filter by action (e.g. payment, document)..."
            className="w-64"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="h-3.5 w-3.5" /> Filter
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : logs.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title="No audit logs found" description="All employee actions are automatically logged here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(l.timestamp)}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{l.employeeName}</div>
                        <div className="text-[10px] text-slate-500">{l.employeeEmail}</div>
                      </td>
                      <td className="px-4 py-2.5"><Badge variant="blue">{l.action}</Badge></td>
                      <td className="px-4 py-2.5">
                        <span className="capitalize text-slate-500">{l.entityType}:</span>{' '}
                        <span className="font-medium text-slate-900">{l.entityLabel || l.entityId}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500 max-w-xs truncate">
                        {l.details ? JSON.stringify(l.details) : '-'}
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
