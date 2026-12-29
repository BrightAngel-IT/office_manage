import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, RefreshCw, Eye, ExternalLink, Clock, User, FileText } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, Badge, Button, Input, Modal, Skeleton, EmptyState } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';

function formatKeyLabel(key) {
  return String(key)
    .replace(/([A-Z])/g, ' $1')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function formatDetailValue(val) {
  if (val === null || val === undefined || val === '') return '-';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val)) return val.length ? val.join(', ') : '-';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

function getEntityRoute(log) {
  if (!log) return null;
  switch (log.entityType) {
    case 'applicant':
      return log.entityId && log.entityId !== 'bulk' ? `/applicants/${log.entityId}` : '/applicants';
    case 'job_order':
    case 'employer':
      return '/job-orders';
    case 'employee':
    case 'role':
      return '/employees';
    case 'government_portal':
      return '/portals';
    case 'workflow':
      return '/workflow';
    case 'settings':
      return '/settings';
    default:
      return null;
  }
}

export const AuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/audit-logs', {
        params: { action: actionFilter || undefined, limit: 150 },
      });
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

  const detailEntries = selected?.details ? Object.entries(selected.details) : [];
  const entityRoute = getEntityRoute(selected);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Activity & Audit Logs</h2>
          <p className="text-xs text-slate-500">
            Immutable security and operational audit trail — click any row to inspect full details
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
            <div className="p-5 space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="h-6 w-6" />}
              title="No audit logs found"
              description="All employee actions are automatically logged here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Details Summary</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {logs.map((l) => {
                    const summaryKeys = l.details ? Object.keys(l.details) : [];
                    return (
                      <tr
                        key={l.id}
                        onClick={() => setSelected(l)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/40"
                      >
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {formatDateTime(l.timestamp)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{l.employeeName}</div>
                          <div className="text-[10px] text-slate-500">{l.employeeEmail}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge variant="blue">{l.action}</Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="capitalize text-slate-500">
                            {String(l.entityType || '').replace(/_/g, ' ')}:
                          </span>{' '}
                          <span className="font-medium text-slate-900">
                            {l.entityLabel || l.entityId}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-slate-600 max-w-xs truncate">
                          {summaryKeys.length > 0
                            ? summaryKeys
                                .slice(0, 3)
                                .map((k) => `${formatKeyLabel(k)}: ${formatDetailValue(l.details[k])}`)
                                .join(' • ')
                            : 'Click to view event metadata'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(l);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" /> View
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

      {/* Full Audit Event Details Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Audit Event Details"
        description={selected ? `Log ID: ${selected.id}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-5 text-xs">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <User className="h-3.5 w-3.5 text-blue-700" /> Performed By
                </div>
                <div className="font-semibold text-slate-900">{selected.employeeName}</div>
                <div className="text-slate-500">{selected.employeeEmail}</div>
                {selected.ipAddress && (
                  <div className="font-mono text-[10px] text-slate-400">IP: {selected.ipAddress}</div>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-blue-700" /> Action & Time
                </div>
                <div>
                  <Badge variant="blue">{selected.action}</Badge>
                </div>
                <div className="text-slate-700">{formatDateTime(selected.timestamp)}</div>
                <div className="text-slate-500">
                  Record:{' '}
                  <span className="font-medium text-slate-800">
                    {String(selected.entityType || '').replace(/_/g, ' ')} —{' '}
                    {selected.entityLabel || selected.entityId}
                  </span>
                </div>
              </div>
            </div>

            {/* Full Change Details Table */}
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                <FileText className="h-3.5 w-3.5 text-blue-700" /> Recorded Activity Details
              </div>
              {detailEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-500">
                  No additional payload fields were attached to this event (standard {selected.action} event).
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-slate-50 text-slate-600">
                      <tr>
                        <th className="w-1/3 px-3 py-2 font-semibold">Field</th>
                        <th className="px-3 py-2 font-semibold">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailEntries.map(([key, val]) => (
                        <tr key={key}>
                          <td className="px-3 py-2 font-medium text-slate-700 align-top">
                            {formatKeyLabel(key)}
                          </td>
                          <td className="px-3 py-2 text-slate-900 whitespace-pre-wrap break-words font-mono text-[11px]">
                            {formatDetailValue(val)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              {entityRoute ? (
                <Link to={entityRoute} onClick={() => setSelected(null)}>
                  <Button size="sm" variant="outline">
                    <ExternalLink className="h-3.5 w-3.5" /> Open Related Record
                  </Button>
                </Link>
              ) : (
                <div />
              )}
              <Button size="sm" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
