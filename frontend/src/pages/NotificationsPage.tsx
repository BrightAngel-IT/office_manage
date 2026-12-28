import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, Badge, Button, Skeleton, EmptyState } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';
import { toast } from 'sonner';

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/notifications');
      setItems(res.data.notifications || []);
    } catch {
      toast.error('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runScan = async () => {
    const res = await api.post('/notifications/scan');
    toast.success(`Scan finished: ${res.data.created} new notification(s).`);
    load();
  };

  const markAllRead = async () => {
    await api.post('/notifications/mark-all-read');
    toast.success('All notifications marked as read.');
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Notifications & Reminders Center</h2>
          <p className="text-xs text-slate-500">
            Expiring passports, medicals, police clearances, missing docs, pending FBR/visas, and stalled files
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={runScan}>
            <RefreshCw className="h-3.5 w-3.5" /> Run Alert Scan
          </Button>
          <Button size="sm" variant="outline" onClick={markAllRead}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="divide-y p-0">
          {loading ? (
            <div className="p-5 space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="All clear!"
              description="No active system notifications. Run an alert scan anytime to check for expirations or overdue items."
            />
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 p-4 text-xs ${n.isRead ? 'opacity-60' : 'bg-blue-50/20'}`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{n.title}</span>
                    <Badge variant={n.severity === 'critical' ? 'red' : n.severity === 'warning' ? 'amber' : 'blue'}>
                      {n.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.isRead && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.patch(`/notifications/${n.id}/read`);
                      load();
                    }}
                  >
                    Mark Read
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
