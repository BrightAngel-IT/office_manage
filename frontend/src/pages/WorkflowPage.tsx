import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, Badge, Button, Skeleton } from '@/components/ui/primitives';
import { toast } from 'sonner';

export const WorkflowPage: React.FC = () => {
  const [stages, setStages] = useState<any[]>([]);
  const [pipeline, setPipeline] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/workflow/pipeline');
      setStages(res.data.stages || []);
      setPipeline(res.data.pipeline || {});
    } catch {
      toast.error('Failed to load recruitment pipeline');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Recruitment Process Pipeline</h2>
          <p className="text-xs text-slate-500">
            16-stage configurable workflow with SLA overdue monitoring
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Pipeline
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-48 w-full" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {stages.map((s) => {
            const items = pipeline[s.key] || [];
            const overdueCount = items.filter((i) => i.isOverdue).length;
            return (
              <Card key={s.key} className="flex flex-col">
                <CardHeader className="border-b border-slate-100 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-xs font-bold text-slate-900">
                      {s.order}. {s.name}
                    </CardTitle>
                    <Badge variant={items.length > 0 ? 'blue' : 'slate'}>{items.length}</Badge>
                  </div>
                  {overdueCount > 0 && (
                    <span className="text-[11px] font-medium text-rose-600">
                      {overdueCount} overdue (&gt;{s.slaDays}d SLA)
                    </span>
                  )}
                </CardHeader>
                <CardContent className="flex-1 space-y-2 pt-3 max-h-72 overflow-y-auto">
                  {items.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">No applicants</p>
                  ) : (
                    items.map((a) => (
                      <Link
                        key={a.id}
                        to={`/applicants/${a.id}`}
                        className={`block rounded-lg border p-2.5 text-xs transition-colors hover:border-blue-400 ${
                          a.isOverdue ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="font-semibold text-slate-900">{a.fullName}</div>
                        <div className="font-mono text-[10px] text-blue-700">{a.referenceNumber}</div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>{a.destinationCountry}</span>
                          <span className={`inline-flex items-center gap-0.5 ${a.isOverdue ? 'font-bold text-rose-600' : ''}`}>
                            <Clock className="h-3 w-3" /> {a.daysInStage}d
                          </span>
                        </div>
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
