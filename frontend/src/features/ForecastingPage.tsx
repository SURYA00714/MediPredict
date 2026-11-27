import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, ErrorState, HeroMetricCard, MetricCard } from '@/components/ui/Primitives';
import { apiRequest, downloadCsv } from '@/lib/api';
import type { ForecastResponse, InventoryItem } from '@/types';

export function ForecastingPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [medicine, setMedicine] = useState('Paracetamol');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [horizon, setHorizon] = useState(7);
  const [leadTime, setLeadTime] = useState(2);
  const [stock, setStock] = useState(100);
  const [shelfCap, setShelfCap] = useState(0);

  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ items: InventoryItem[] }>('/api/inventory')
      .then((res) => {
        setItems(res.items);
        const first = res.items.find((i) => i.Medicine === 'Paracetamol') ?? res.items[0];
        if (first) {
          setMedicine(first.Medicine);
          setStock(first['Usable Stock']);
          setLeadTime(first['Lead Time (d)']);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load medicines'));
  }, []);

  async function runForecast(medName = medicine, stDate = startDate, hz = horizon, lt = leadTime, st = stock, cap = shelfCap) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ForecastResponse>('/api/forecast', {
        method: 'POST',
        body: JSON.stringify({
          medicine: medName,
          start_date: stDate,
          horizon_days: hz,
          lead_time_days: lt,
          current_stock: st,
          shelf_life_cap: cap,
        }),
      });
      setForecast(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Forecast failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runForecast();
  }, [medicine, startDate, horizon, leadTime, stock, shelfCap]);

  function handleMedicineChange(nextMed: string) {
    setMedicine(nextMed);
    const found = items.find((i) => i.Medicine === nextMed);
    if (found) {
      setStock(found['Usable Stock']);
      setLeadTime(found['Lead Time (d)']);
    }
  }

  const combinedSeries = (() => {
    if (!forecast) return [];
    const histPts = forecast.history.map((h) => ({
      date: h.date,
      actual: h.quantity_sold,
      predicted: null as number | null,
      band: null as [number, number] | null,
    }));
    const fcPts = forecast.schedule.map((s) => ({
      date: s.date,
      actual: null as number | null,
      predicted: s.predicted,
      band: [s.lower, s.upper] as [number, number],
    }));
    return [...histPts, ...fcPts];
  })();

  return (
    <AppLayout
      title="Demand Forecast & Reorder"
      subtitle="Predict daily medicine units needed and calculate exact supplier order quantities."
    >
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div>
            <label htmlFor="fc-med" className="block text-xs font-bold uppercase text-slate-600 mb-1">Medicine</label>
            <select
              id="fc-med"
              value={medicine}
              onChange={(e) => handleMedicineChange(e.target.value)}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            >
              {(items.length ? items.map((i) => i.Medicine) : ['Paracetamol', 'Cough Syrup', 'Antacid', 'Antibiotic', 'Vitamin C']).map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fc-date" className="block text-xs font-bold uppercase text-slate-600 mb-1">Start Date</label>
            <input
              id="fc-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div>
            <label htmlFor="fc-horizon" className="block text-xs font-bold uppercase text-slate-600 mb-1">Forecast Period</label>
            <select
              id="fc-horizon"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            >
              {[7, 14, 21, 30].map((d) => (
                <option key={d} value={d}>{d} Days</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fc-lead" className="block text-xs font-bold uppercase text-slate-600 mb-1">Delivery Lead Time (Days)</label>
            <input
              id="fc-lead"
              type="number"
              min={0}
              max={45}
              value={leadTime}
              onChange={(e) => setLeadTime(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div>
            <label htmlFor="fc-stock" className="block text-xs font-bold uppercase text-slate-600 mb-1">Current Stock (Units)</label>
            <input
              id="fc-stock"
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div>
            <label htmlFor="fc-cap" className="block text-xs font-bold uppercase text-slate-600 mb-1">Max Shelf Life (Days, 0=Off)</label>
            <input
              id="fc-cap"
              type="number"
              min={0}
              max={365}
              value={shelfCap}
              onChange={(e) => setShelfCap(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200 bg-white"
            />
          </div>
        </div>

        {error && <ErrorState message={error} onRetry={() => void runForecast()} />}

        {forecast && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                label="Predicted Total Demand"
                value={`${forecast.summary.total_demand} units`}
                sub={`${forecast.summary.daily_avg} units per day`}
              />
              <MetricCard
                label="Safety Buffer (95%)"
                value={`${forecast.summary.safety_stock} units`}
                sub={`Covers ${forecast.summary.lead_demand} lead-time units`}
              />
              <MetricCard
                label="Forecast Accuracy"
                value={`±${forecast.summary.rmse.toFixed(1)} units`}
                sub={`Per day average error`}
              />
              <HeroMetricCard
                label="Suggested Order Quantity"
                value={`${forecast.summary.suggested_order} units`}
                sub={forecast.summary.expiry_capped ? 'Capped by shelf life' : forecast.summary.suggested_order === 0 ? 'Current stock is enough' : 'Recommended purchase'}
              />
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm" role="region" aria-label="Demand Forecast Chart">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-slate-900">
                  {medicine} — Past 30 Days vs. Next {horizon} Days
                </h2>
                {loading && <span className="text-xs text-slate-500">Updating…</span>}
              </div>
              <div className="h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={combinedSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={20} />
                    <YAxis tick={{ fontSize: 11 }} label={{ value: 'Units', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="band"
                      name="Expected Range (95%)"
                      fill="rgba(10, 88, 202, 0.12)"
                      stroke="none"
                    />
                    <Line type="monotone" dataKey="actual" name="Past Sales (Units)" stroke="#64748B" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="predicted" name="Predicted Demand (Units)" stroke="#0A58CA" strokeWidth={2.5} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Daily Forecast Table</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadCsv(`forecast_${medicine.toLowerCase().replace(/\s+/g, '_')}_${startDate}.csv`, forecast.schedule)}
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs font-bold uppercase text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Season</th>
                      <th className="py-2.5 px-3">Holiday</th>
                      <th className="py-2.5 px-3">Expected Demand</th>
                      <th className="py-2.5 px-3">Minimum Expected</th>
                      <th className="py-2.5 px-3">Maximum Expected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {forecast.schedule.map((row) => (
                      <tr key={row.date} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-medium">{row.date}</td>
                        <td className="py-2.5 px-3">{row.season}</td>
                        <td className="py-2.5 px-3">{row.is_holiday ? 'Yes' : 'No'}</td>
                        <td className="py-2.5 px-3 font-bold text-[#0A58CA]">{row.predicted} units</td>
                        <td className="py-2.5 px-3 text-slate-500">{row.lower} units</td>
                        <td className="py-2.5 px-3 text-slate-500">{row.upper} units</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
