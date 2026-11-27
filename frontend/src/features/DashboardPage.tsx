import { AlertTriangle, CheckCircle2, Download, Package, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, EmptyState, ErrorState, HeroMetricCard, MetricCard, StatusBadge } from '@/components/ui/Primitives';
import { apiRequest, downloadCsv } from '@/lib/api';
import type { InventoryItem, InventoryKPIs, VelocityPoint } from '@/types';

interface InventoryPayload {
  kpis: InventoryKPIs;
  items: InventoryItem[];
  velocity: VelocityPoint[];
}

const LINE_COLORS = ['#0A58CA', '#10B981', '#6366F1', '#F59E0B', '#EF4444'];
const DONUT_COLORS = ['#10B981', '#F59E0B', '#EF4444'];

export function DashboardPage() {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<InventoryPayload>('/api/inventory');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const velocitySeries = (() => {
    if (!data?.velocity.length) return { rows: [], meds: [] as string[] };
    const meds = Array.from(new Set(data.velocity.map((v) => v.medicine)));
    const byDate = new Map<string, Record<string, string | number>>();
    for (const pt of data.velocity) {
      const row = byDate.get(pt.date) ?? { date: pt.date };
      row[pt.medicine] = pt.quantity_sold;
      byDate.set(pt.date, row);
    }
    return {
      rows: Array.from(byDate.values()).sort((a, b) => String(a.date).localeCompare(String(b.date))),
      meds,
    };
  })();

  const riskDistribution = (() => {
    if (!data?.items.length) return [];
    const low = data.items.filter((i) => i['Stock-Out Risk'] === 'Low').length;
    const med = data.items.filter((i) => i['Stock-Out Risk'] === 'Medium').length;
    const high = data.items.filter((i) => i['Stock-Out Risk'] === 'High').length;
    return [
      { name: 'Healthy Stock', value: low },
      { name: 'Medium Risk', value: med },
      { name: 'High Risk', value: high },
    ];
  })();

  return (
    <AppLayout
      title="Pharmacy Overview"
      subtitle="Welcome back — here is today's stock health, expiry exposure, and sales velocity."
    >
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 h-28 animate-pulse" />
          ))}
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyState
          title="No medicines in inventory"
          description="Add your first medicine batch in Inventory & Batches to begin tracking."
        />
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="space-y-6">
          {/* MEDICORE Top Row: 3 Light Icon Cards + 1 Deep Clinical Blue Hero Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Total Medicines"
              value={data.kpis.active_medicines}
              sub={`${data.kpis.usable_units} usable units`}
              icon={<Package className="h-4 w-4" />}
            />
            <MetricCard
              label="Healthy Stock"
              value={data.kpis.healthy_stock}
              sub="Above safety level"
              tone="positive"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <MetricCard
              label="Reorder & Expiry Alerts"
              value={data.kpis.reorder_alerts + data.kpis.critical_batches}
              sub={`${data.kpis.critical_batches} batches critical`}
              tone={data.kpis.reorder_alerts > 0 ? 'danger' : 'positive'}
              icon={<ShieldAlert className="h-4 w-4" />}
            />
            <HeroMetricCard
              label="Total Inventory Value"
              value={`$${data.kpis.inventory_value.toLocaleString()}`}
              sub={`Expiry risk value: $${data.kpis.value_at_risk.toLocaleString()}`}
            />
          </div>

          {data.items.some((i) => i['Stock-Out Risk'] === 'High') && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-sm text-rose-900" role="alert">
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong>Immediate Reorder Needed:</strong>{' '}
                {data.items
                  .filter((i) => i['Stock-Out Risk'] === 'High')
                  .map((i) => i.Medicine)
                  .join(', ')}{' '}
                have fewer days of stock left than their supplier delivery time.
              </div>
            </div>
          )}

          {/* Main Grid: Left = Inventory Table, Right = Stock Distribution Donut + Action List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">Medicine Stock &amp; Risk Status</h2>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadCsv(`inventory_audit_${new Date().toISOString().slice(0, 10)}.csv`, data.items as unknown as Record<string, unknown>[])}
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </Button>
              </div>

              {/* Mobile Card Stack */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {data.items.map((item) => (
                  <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-xs font-mono text-slate-500">{item.sku}</div>
                        <div className="font-bold text-slate-900">{item.Medicine}</div>
                      </div>
                      <StatusBadge status={item['Stock-Out Risk']} />
                    </div>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Stock: <strong>{item['Usable Stock']} units</strong></span>
                      <span>Cover: <strong>{item['Days of Cover']} days</strong></span>
                      <span>At Risk: <strong>${item['Value at Risk ($)']}</strong></span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-3">Medicine</th>
                      <th className="py-3 px-3">Usable Stock</th>
                      <th className="py-3 px-3">Days Left</th>
                      <th className="py-3 px-3">Stock-Out Risk</th>
                      <th className="py-3 px-3">Value at Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{item.Medicine}</div>
                          <div className="text-xs text-slate-400">{item.Category}</div>
                        </td>
                        <td className="py-3 px-3 font-medium">{item['Usable Stock']} units</td>
                        <td className="py-3 px-3">{item['Days of Cover']} days</td>
                        <td className="py-3 px-3"><StatusBadge status={item['Stock-Out Risk']} /></td>
                        <td className="py-3 px-3 font-medium">${item['Value at Risk ($)'].toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-6">
              {/* Stock Distribution Donut */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm" role="region" aria-label="Stock Distribution Chart">
                <h2 className="text-base font-bold text-slate-900 mb-2">Stock Risk Distribution</h2>
                <div className="h-[210px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={riskDistribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {riskDistribution.map((_, idx) => (
                          <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" height={28} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Reorder Priority List */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-slate-900">Priority Reorder Queue</h2>
                {data.items
                  .filter((i) => i.Status === 'REORDER')
                  .slice(0, 4)
                  .map((item) => (
                    <div key={item.id} className="flex items-center justify-between border-l-4 border-[#0A58CA] pl-3 py-1">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{item.Medicine}</div>
                        <div className="text-xs text-slate-500">
                          {item['Usable Stock']} units left ({item['Days of Cover']} days)
                        </div>
                      </div>
                      <StatusBadge status={item['Stock-Out Risk']} />
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* 60-Day Sales Velocity */}
          {velocitySeries.rows.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm" role="region" aria-label="60-Day Sales Velocity">
              <h2 className="text-base font-bold text-slate-900 mb-3">Daily Units Sold (Last 60 Days)</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={velocitySeries.rows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={25} />
                    <YAxis tick={{ fontSize: 11 }} label={{ value: 'Units Sold', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    {velocitySeries.meds.map((med, idx) => (
                      <Line
                        key={med}
                        type="monotone"
                        dataKey={med}
                        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                        strokeWidth={2}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
