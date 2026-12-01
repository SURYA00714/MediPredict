import { Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, EmptyState, ErrorState, HeroMetricCard, MetricCard } from '@/components/ui/Primitives';
import { apiRequest } from '@/lib/api';
import type { AnalyticsResponse } from '@/types';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXTS = ['.csv', '.xlsx', '.xls', '.xlsm'];
const BAR_COLORS = ['#0A58CA', '#10B981', '#6366F1', '#F59E0B', '#EF4444'];

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [selectedMed, setSelectedMed] = useState('Paracetamol');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [switchingModel, setSwitchingModel] = useState(false);

  async function handleModelSwitch(modelName: string) {
    setSwitchingModel(true);
    setUploadStatus(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/analytics/select-model', {
        method: 'POST',
        body: JSON.stringify({ model_name: modelName }),
      });
      setUploadStatus({ ok: true, text: res.message });
      await load();
    } catch (err) {
      setUploadStatus({ ok: false, text: err instanceof Error ? err.message : 'Failed to switch model' });
    } finally {
      setSwitchingModel(false);
    }
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AnalyticsResponse>('/api/analytics');
      setData(res);
      if (res.medicines.length && !res.medicines.includes(selectedMed)) {
        setSelectedMed(res.medicines[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load model benchmarks');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleRetrain() {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!validExt || file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setUploadStatus({
        ok: false,
        text: 'Please select a valid .csv, .xlsx, .xls, or .xlsm file under 50 MB.',
      });
      return;
    }
    setRetraining(true);
    setUploadStatus(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ message: string }>('/api/retrain', {
        method: 'POST',
        body: form,
      });
      setUploadStatus({ ok: true, text: res.message });
      await load();
    } catch (err) {
      setUploadStatus({ ok: false, text: err instanceof Error ? err.message : 'Retrain failed' });
    } finally {
      setRetraining(false);
    }
  }

  const backtestRows = data?.test_eval.filter((r) => r.medicine === selectedMed) ?? [];

  const seasonalRows = (() => {
    if (!data?.seasonal.length) return { rows: [], meds: [] as string[] };
    const meds = Array.from(new Set(data.seasonal.map((s) => s.medicine)));
    const bySeason = new Map<string, Record<string, string | number>>();
    for (const s of data.seasonal) {
      const row = bySeason.get(s.season) ?? { season: s.season };
      row[s.medicine] = s.quantity_sold;
      bySeason.set(s.season, row);
    }
    return { rows: Array.from(bySeason.values()), meds };
  })();

  const bestMetric = data?.metrics[0];
  const baselineMetric = data?.metrics.find((m) => m.Model.toLowerCase().includes('naive'));
  const improvementPct =
    bestMetric && baselineMetric && baselineMetric.RMSE > 0
      ? Math.round(((baselineMetric.RMSE - bestMetric.RMSE) / baselineMetric.RMSE) * 100)
      : null;

  return (
    <AppLayout
      title="ML Models & Training"
      subtitle="Dedicated model comparison, holdout accuracy backtests, and CSV dataset retraining."
    >
      {loading && <div className="bg-white rounded-2xl border border-slate-200 p-10 animate-pulse h-64" />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <div className="space-y-6">
          {/* Top Model Summary Cards + Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <HeroMetricCard
              label="Active Production Model"
              value={data.model_name}
              sub="Switchable below across trained algorithms"
            />
            <MetricCard
              label="Average Mistake (MAE)"
              value={`±${bestMetric?.MAE ?? '-'} units`}
              sub="Typical daily error per medicine"
            />
            <MetricCard
              label="Peak Error Penalty (RMSE)"
              value={`±${data.rmse.toFixed(2)} units`}
              sub="Evaluated on last 4 months"
              tone="positive"
            />
          </div>

          {data.available_models && data.available_models.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Switch Active Forecasting Model</h2>
                <p className="text-xs text-slate-500">Choose which trained algorithm powers Demand Forecast &amp; Reorder.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.available_models.map((mName) => (
                  <Button
                    key={mName}
                    variant={mName === data.model_name ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={switchingModel}
                    onClick={() => void handleModelSwitch(mName)}
                  >
                    {mName}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Recommended Model Guidance */}
          {bestMetric && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">Recommended ML Model</div>
                <div className="text-base font-bold text-slate-900 mt-0.5">
                  {bestMetric.Model} (RMSE: ±{bestMetric.RMSE} units/day)
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  {improvementPct !== null
                    ? `Outperforms the Naive Baseline by ${improvementPct}% on holdout RMSE by capturing non-linear seasonal curves, weekday demand, and holiday shifts.`
                    : 'Lowest holdout RMSE across all evaluated forecasting algorithms.'}
                </p>
              </div>
              {data.model_name !== bestMetric.Model && data.available_models?.includes(bestMetric.Model) && (
                <Button size="sm" isLoading={switchingModel} onClick={() => void handleModelSwitch(bestMetric.Model)}>
                  Use Recommended
                </Button>
              )}
            </div>
          )}

          {/* Model Comparison Table + Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900">Forecasting Model Comparison (4-Month Holdout)</h2>
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {data.metrics.map((m, idx) => (
                  <div key={m.Model} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{m.Model}</div>
                      <div className="text-xs text-slate-600 mt-0.5">MAE: ±{m.MAE} • RMSE: ±{m.RMSE}</div>
                    </div>
                    {m.Model === data.model_name ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-[#0A58CA]">Active</span>
                    ) : idx === 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Recommended</span>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs font-bold uppercase text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Algorithm</th>
                      <th className="py-2.5 px-3">MAE</th>
                      <th className="py-2.5 px-3">RMSE</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.metrics.map((m, idx) => (
                      <tr key={m.Model} className={m.Model === data.model_name ? 'bg-sky-50/60 font-semibold' : ''}>
                        <td className="py-2.5 px-3">
                          {m.Model}
                          {idx === 0 && (
                            <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Recommended
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">±{m.MAE}</td>
                        <td className="py-2.5 px-3">±{m.RMSE}</td>
                        <td className="py-2.5 px-3">
                          {m.Model === data.model_name ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-[#0A58CA]">
                              Active
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Benchmark</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-3">Error Comparison (Lower is Better)</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.metrics} layout="vertical" margin={{ left: 25, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="Model" width={125} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="MAE" name="MAE" fill="#10B981" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="RMSE" name="RMSE" fill="#0A58CA" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Backtest Actual vs Predicted */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Actual Sales vs. Model Prediction</h2>
              <select
                aria-label="Select medicine for backtest"
                value={selectedMed}
                onChange={(e) => setSelectedMed(e.target.value)}
                className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white"
              >
                {data.medicines.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            {backtestRows.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                <strong>{selectedMed}</strong> is a newly added product with fewer than 30 days of historical sales. Once more daily sales accumulate (or a full CSV is uploaded), its 4-month holdout backtest will appear here.
              </div>
            ) : (
              <div className="h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={backtestRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={20} />
                    <YAxis tick={{ fontSize: 11 }} label={{ value: 'Units Sold', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="quantity_sold" name="Actual Units Sold" stroke="#475569" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="predicted" name={`Predicted (${data.model_name})`} stroke="#0A58CA" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-3">Average Daily Units by Season</h2>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seasonalRows.rows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="season" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    {seasonalRows.meds.map((med, idx) => (
                      <Bar key={med} dataKey={med} fill={BAR_COLORS[idx % BAR_COLORS.length]} radius={[4, 4, 0, 0]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-3">What Drives the Forecast (Drivers)</h2>
              {data.feature_importance.length === 0 ? (
                <EmptyState
                  title="No driver weights available"
                  description="Switch to a tree-based or linear model, or retrain the dataset to compute feature drivers."
                />
              ) : (
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.feature_importance} layout="vertical" margin={{ left: 24, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="feature" width={125} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="importance" fill="#0A58CA" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Dataset Retrain */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Upload New Sales Dataset (CSV / Excel) &amp; Retrain</h2>
            <p className="text-xs text-slate-500">
              Upload a <code>.csv</code>, <code>.xlsx</code>, <code>.xls</code>, or <code>.xlsm</code> file (max 50 MB) with{' '}
              <code>date</code>, <code>medicine</code>, and <code>quantity_sold</code> columns. Uploading replaces the previous dataset completely.
            </p>
            {uploadStatus && (
              <div
                role="alert"
                className={`p-3 rounded-xl text-xs font-medium border ${
                  uploadStatus.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {uploadStatus.text}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".csv,.xlsx,.xls,.xlsm"
                aria-label="Upload pharmacy sales CSV or Excel dataset"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="text-sm text-slate-600"
              />
              <Button onClick={handleRetrain} isLoading={retraining} disabled={!file}>
                <Upload className="h-4 w-4" /> Replace Dataset &amp; Retrain
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
