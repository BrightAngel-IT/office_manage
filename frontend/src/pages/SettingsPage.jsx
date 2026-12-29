import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, Button, Input, Label, Skeleton } from '@/components/ui/primitives';
import { toast } from 'sonner';
export const SettingsPage = () => {
    const [settings, setSettings] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        api
            .get('/settings/general')
            .then((res) => setSettings(res.data.settings))
            .catch(() => toast.error('Failed to load settings'))
            .finally(() => setLoading(false));
    }, []);
    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.put('/settings/general', settings);
            toast.success('System settings saved.');
        }
        catch {
            toast.error('Failed to save settings');
        }
        finally {
            setSaving(false);
        }
    };
    if (loading || !settings)
        return <Skeleton className="h-64 w-full"/>;
    return (<div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">System & Compliance Settings</h2>
        <p className="text-xs text-slate-500">
          Agency profile, SLBFE license metadata, and Sri Lanka PDPA data retention policy
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle>Agency Configuration</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label>Agency Legal Name</Label>
              <Input value={settings.agencyName || ''} onChange={(e) => setSettings({ ...settings, agencyName: e.target.value })}/>
            </div>
            <div>
              <Label>SLBFE License Number</Label>
              <Input value={settings.slbfeLicenseNumber || ''} onChange={(e) => setSettings({ ...settings, slbfeLicenseNumber: e.target.value })}/>
            </div>
            <div>
              <Label>Applicant Reference Prefix</Label>
              <Input value={settings.referencePrefix || 'TE-FE'} onChange={(e) => setSettings({ ...settings, referencePrefix: e.target.value })}/>
            </div>
            <div>
              <Label>Office Phone</Label>
              <Input value={settings.phone || ''} onChange={(e) => setSettings({ ...settings, phone: e.target.value })}/>
            </div>
            <div>
              <Label>Office Email</Label>
              <Input value={settings.email || ''} onChange={(e) => setSettings({ ...settings, email: e.target.value })}/>
            </div>
            <div className="md:col-span-2">
              <Label>Office Address</Label>
              <Input value={settings.address || ''} onChange={(e) => setSettings({ ...settings, address: e.target.value })}/>
            </div>
            <div>
              <Label>PDPA Data Retention Period (Years)</Label>
              <Input type="number" min={1} max={25} value={settings.dataRetentionYears || 7} onChange={(e) => setSettings({ ...settings, dataRetentionYears: Number(e.target.value) })}/>
            </div>
            <div className="md:col-span-2 pt-2">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4"/> {saving ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>);
};
