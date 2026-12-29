import React, { useEffect, useState } from 'react';
import { Briefcase, Plus, Building, ArrowLeftRight } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  Badge,
  Modal,
  Skeleton,
  EmptyState,
} from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

// Approximate fallback rates (1 unit of foreign currency = X LKR)
const DEFAULT_LKR_RATES = {
  USD: 298,
  AED: 81.1,
  SAR: 79.4,
  QAR: 81.8,
  KWD: 970,
  OMR: 774,
  BHD: 790,
  JOD: 420,
  ILS: 81,
  EUR: 320,
  GBP: 378,
  JPY: 1.95,
  KRW: 0.21,
  SGD: 222,
  LKR: 1,
};

const INITIAL_FORM = {
  jobOrderNumber: '',
  country: 'United Arab Emirates',
  employerName: '',
  employerContact: '',
  jobCategory: '',
  vacancies: '5',
  salary: '',
  salaryLkr: '',
  currency: 'AED',
  exchangeRate: String(DEFAULT_LKR_RATES.AED),
  contractPeriodMonths: '24',
  requiredQualifications: '',
  requiredExperience: '',
  expiryDate: '',
  approvedFeeLimit: '',
  slbfeApprovalRef: '',
};

export const JobOrdersPage = () => {
  const { hasPermission } = useAuth();
  const [jobOrders, setJobOrders] = useState([]);
  const [countries, setCountries] = useState([]);
  const [ratesToLkr, setRatesToLkr] = useState(DEFAULT_LKR_RATES);
  const [ratesSource, setRatesSource] = useState('default');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);

  const load = async () => {
    setLoading(true);
    try {
      const [joRes, cRes] = await Promise.all([
        api.get('/job-orders'),
        api.get('/settings/countries'),
      ]);
      setJobOrders(joRes.data.jobOrders || []);
      setCountries(cRes.data.countries || []);
    } catch {
      toast.error('Failed to load job orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Fetch live LKR exchange rates (non-blocking, falls back cleanly to defaults)
    fetch('https://open.er-api.com/v6/latest/LKR')
      .then((r) => r.json())
      .then((data) => {
        if (data?.result === 'success' && data.rates) {
          const computed = { ...DEFAULT_LKR_RATES };
          Object.keys(data.rates).forEach((cur) => {
            const perLkr = Number(data.rates[cur]);
            if (perLkr > 0) {
              const rawRate = 1 / perLkr;
              computed[cur] = Number(rawRate.toFixed(rawRate < 10 ? 4 : 2));
            }
          });
          computed.LKR = 1;
          setRatesToLkr(computed);
          setRatesSource('live');
          setForm((prev) => {
            const newRate = computed[prev.currency] || DEFAULT_LKR_RATES[prev.currency] || 1;
            return { ...prev, exchangeRate: String(newRate) };
          });
        }
      })
      .catch(() => {});
  }, []);

  const getRateFor = (cur) => {
    const code = (cur || 'USD').toUpperCase();
    return ratesToLkr[code] || DEFAULT_LKR_RATES[code] || 1;
  };

  const handleCountryChange = (countryName) => {
    const match = countries.find((c) => c.name === countryName);
    const nextCurrency = (match?.currency || 'USD').toUpperCase();
    const nextRate = getRateFor(nextCurrency);

    setForm((prev) => {
      let nextSalary = prev.salary;
      let nextSalaryLkr = prev.salaryLkr;
      if (prev.salary && Number(prev.salary) > 0) {
        nextSalaryLkr = String(Math.round(Number(prev.salary) * nextRate));
      } else if (prev.salaryLkr && Number(prev.salaryLkr) > 0 && nextRate > 0) {
        nextSalary = String(Number((Number(prev.salaryLkr) / nextRate).toFixed(2)));
      }
      return {
        ...prev,
        country: countryName,
        currency: nextCurrency,
        exchangeRate: String(nextRate),
        salary: nextSalary,
        salaryLkr: nextSalaryLkr,
      };
    });
  };

  const handleCurrencyChange = (val) => {
    const cur = val.toUpperCase();
    const rate = getRateFor(cur);
    setForm((prev) => ({
      ...prev,
      currency: cur,
      exchangeRate: String(rate),
      salaryLkr: prev.salary && Number(prev.salary) > 0 ? String(Math.round(Number(prev.salary) * rate)) : prev.salaryLkr,
    }));
  };

  const handleForeignSalaryChange = (val) => {
    const rate = Number(form.exchangeRate) || 1;
    const num = Number(val);
    setForm((prev) => ({
      ...prev,
      salary: val,
      salaryLkr: val !== '' && !Number.isNaN(num) ? String(Math.round(num * rate)) : '',
    }));
  };

  const handleLkrSalaryChange = (val) => {
    const rate = Number(form.exchangeRate) || 1;
    const num = Number(val);
    setForm((prev) => ({
      ...prev,
      salaryLkr: val,
      salary: val !== '' && !Number.isNaN(num) && rate > 0 ? String(Number((num / rate).toFixed(2))) : '',
    }));
  };

  const handleRateChange = (val) => {
    const rate = Number(val);
    setForm((prev) => {
      if (!rate || rate <= 0) return { ...prev, exchangeRate: val };
      if (prev.salary && Number(prev.salary) > 0) {
        return { ...prev, exchangeRate: val, salaryLkr: String(Math.round(Number(prev.salary) * rate)) };
      }
      if (prev.salaryLkr && Number(prev.salaryLkr) > 0) {
        return { ...prev, exchangeRate: val, salary: String(Number((Number(prev.salaryLkr) / rate).toFixed(2))) };
      }
      return { ...prev, exchangeRate: val };
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/job-orders', form);
      toast.success('Job order created.');
      setOpen(false);
      setForm({
        ...INITIAL_FORM,
        exchangeRate: String(getRateFor(INITIAL_FORM.currency)),
      });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to create job order');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Job Orders & Employers</h2>
          <p className="text-xs text-slate-500">
            Manage foreign employer demands, vacancy tracking, and SLBFE-approved recruitment fee limits
          </p>
        </div>
        {hasPermission('job_orders:write') && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New Job Order
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : jobOrders.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title="No job orders configured"
              description="Create a job order to track employer vacancies and approved recruitment fees."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Job Order No</th>
                    <th className="px-4 py-3">Employer & Country</th>
                    <th className="px-4 py-3">Job Category</th>
                    <th className="px-4 py-3">Vacancies (Avail / Total)</th>
                    <th className="px-4 py-3">Salary</th>
                    <th className="px-4 py-3">Approved Fee Limit</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {jobOrders.map((j) => {
                    const approxLkr =
                      j.salary && j.currency && j.currency !== 'LKR'
                        ? Math.round(Number(j.salary) * getRateFor(j.currency))
                        : null;
                    return (
                      <tr key={j.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-blue-700">{j.jobOrderNumber}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 flex items-center gap-1">
                            <Building className="h-3.5 w-3.5 text-slate-400" /> {j.employerName}
                          </div>
                          <div className="text-[11px] text-slate-500">{j.country}</div>
                        </td>
                        <td className="px-4 py-3 font-medium">{j.jobCategory}</td>
                        <td className="px-4 py-3">
                          <Badge variant={j.availableVacancies > 0 ? 'blue' : 'slate'}>
                            {j.availableVacancies} / {j.vacancies} open
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {j.salary ? (
                            <div>
                              <div className="font-semibold text-slate-900">
                                {j.currency} {Number(j.salary).toLocaleString()}
                              </div>
                              {approxLkr && (
                                <div className="text-[11px] text-slate-500">
                                  &approx; LKR {approxLkr.toLocaleString()}
                                </div>
                              )}
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {formatCurrency(j.approvedFeeLimit, j.approvedFeeCurrency || 'LKR')}
                        </td>
                        <td className="px-4 py-3">{formatDate(j.expiryDate)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={j.status === 'open' ? 'green' : 'slate'}>{j.status}</Badge>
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

      <Modal open={open} onClose={() => setOpen(false)} title="Create New Job Order" size="lg">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <Label>Job Order Number (leave blank for auto)</Label>
            <Input
              value={form.jobOrderNumber}
              onChange={(e) => setForm({ ...form, jobOrderNumber: e.target.value })}
            />
          </div>
          <div>
            <Label>Destination Country *</Label>
            <Select value={form.country} onChange={(e) => handleCountryChange(e.target.value)}>
              {countries.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.name} ({c.currency})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Employer Name *</Label>
            <Input
              required
              value={form.employerName}
              onChange={(e) => setForm({ ...form, employerName: e.target.value })}
            />
          </div>
          <div>
            <Label>Employer Contact</Label>
            <Input
              value={form.employerContact}
              onChange={(e) => setForm({ ...form, employerContact: e.target.value })}
            />
          </div>
          <div>
            <Label>Job Category *</Label>
            <Input
              required
              value={form.jobCategory}
              onChange={(e) => setForm({ ...form, jobCategory: e.target.value })}
            />
          </div>
          <div>
            <Label>Number of Vacancies *</Label>
            <Input
              type="number"
              min={1}
              required
              value={form.vacancies}
              onChange={(e) => setForm({ ...form, vacancies: e.target.value })}
            />
          </div>

          {/* Auto Currency & Two-Way Salary Converter */}
          <div className="md:col-span-2 rounded-lg border border-blue-100 bg-blue-50/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-blue-800 flex items-center gap-1.5">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Salary Converter ({form.currency} &harr; LKR)
              </span>
              <span className="text-slate-500">
                1 {form.currency} = LKR {form.exchangeRate} ({ratesSource === 'live' ? 'Live rate' : 'Est. rate'})
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <Label>Currency (Auto)</Label>
                <Input
                  value={form.currency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="font-semibold uppercase"
                />
              </div>
              <div>
                <Label>Salary ({form.currency})</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  placeholder={`e.g. 1500`}
                  value={form.salary}
                  onChange={(e) => handleForeignSalaryChange(e.target.value)}
                />
              </div>
              <div>
                <Label>Salary in LKR (Rs.)</Label>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="e.g. 150000"
                  value={form.salaryLkr}
                  onChange={(e) => handleLkrSalaryChange(e.target.value)}
                />
              </div>
              <div>
                <Label>Rate (1 {form.currency} &rarr; LKR)</Label>
                <Input
                  type="number"
                  min={0.01}
                  step="any"
                  value={form.exchangeRate}
                  onChange={(e) => handleRateChange(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            <Label>Approved Recruitment Fee Limit (LKR)</Label>
            <Input
              type="number"
              min={0}
              value={form.approvedFeeLimit}
              onChange={(e) => setForm({ ...form, approvedFeeLimit: e.target.value })}
            />
          </div>
          <div>
            <Label>Job Order Expiry Date</Label>
            <Input
              type="date"
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
            />
          </div>
          <div>
            <Label>SLBFE Approval Reference</Label>
            <Input
              value={form.slbfeApprovalRef}
              onChange={(e) => setForm({ ...form, slbfeApprovalRef: e.target.value })}
            />
          </div>
          <div>
            <Label>Contract Period (Months)</Label>
            <Input
              type="number"
              min={1}
              value={form.contractPeriodMonths}
              onChange={(e) => setForm({ ...form, contractPeriodMonths: e.target.value })}
            />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2 pt-3 border-t">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Job Order</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
