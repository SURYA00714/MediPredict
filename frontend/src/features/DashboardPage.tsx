import { AlertTriangle, CheckCircle2, Download, Package, Plus, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useAuth } from '@/lib/auth';
import type { InventoryItem, InventoryKPIs, VelocityPoint } from '@/types';

interface InventoryPayload {
  kpis: InventoryKPIs;
  items: InventoryItem[];
  velocity: VelocityPoint[];
}

const LINE_COLORS = ['#0A58CA', '#10B981', '#6366F1', '#F59E0B', '#EF4444'];
const RISK_BUCKETS = [
  { key: 'Low', label: 'Healthy Stock', color: '#10B981' },
  { key: 'Medium', label: 'Medium Risk', color: '#F59E0B' },
  { key: 'High', label: 'High Risk', color: '#EF4444' },
] as const;

export function DashboardPage() {
  const { user } = useAuth();
  const canAddStock = user?.role === 'admin' || user?.role === 'inventory_manager';

  const [data, setData] = useState<InventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRisk, setSelectedRisk] = useState<'All' | 'Low' | 'Medium' | 'High'>('All');

  // Add Stock Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [savingStock, setSavingStock] = useState(false);
  const [stockFeedback, setStockFeedback] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    medicine: 'Paracetamol',
    batch_no: '',
    quantity: 50,
    expiry_date: new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10),
    category: 'General',
    unit_price: 35.0,
    cost_price: 20.0,
    lead_time_days: 3,
    supplier: 'Standard Pharma Dist.',
  });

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

  async function handleAddStock(e: React.FormEvent) {
    e.preventDefault();
    if (!formState.medicine.trim() || !formState.batch_no.trim()) {
      setStockFeedback('Medicine name and Batch Number are required.');
      return;
    }
    setSavingStock(true);
    setStockFeedback(null);
    try {
      await apiRequest('/api/batches', {
        method: 'POST',
        body: JSON.stringify(formState),
      });
      setAddOpen(false);
      setFormState((prev) => ({ ...prev, batch_no: '' }));
      await load();
    } catch (err) {
      setStockFeedback(err instanceof Error ? err.message : 'Failed to save stock');
    } finally {
      setSavingStock(false);
    }
  }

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
    return RISK_BUCKETS.map((b) => ({
      key: b.key,
      name: b.label,
      color: b.color,
      value: data.items.filter((i) => i['Stock-Out Risk'] === b.key).length,
    }));
  })();

  const filteredItems = (() => {
    if (!data?.items) return [];
    if (selectedRisk === 'All') return data.items;
    return data.items.filter((i) => i['Stock-Out Risk'] === selectedRisk);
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
          description="Add your first medicine batch to begin tracking."
          action={
            canAddStock ? (
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" /> Add Stock
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="space-y-6">
          {/* Top KPI Row */}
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
              value={`₹${data.kpis.inventory_value.toLocaleString('en-IN')}`}
              sub={`Expiry risk value: ₹${data.kpis.value_at_risk.toLocaleString('en-IN')}`}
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

          {/* Main Grid: Left = Inventory Table with Add Stock, Right = Interactive Stock Risk Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Medicine Stock &amp; Risk Status
                    {selectedRisk !== 'All' && (
                      <span className="ml-2 text-xs font-semibold text-[#0A58CA]">
                        (Filtered: {RISK_BUCKETS.find((b) => b.key === selectedRisk)?.label})
                      </span>
                    )}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {canAddStock && (
                    <Button size="sm" onClick={() => setAddOpen(true)}>
                      <Plus className="h-3.5 w-3.5" /> Add Stock
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadCsv(`inventory_audit_${new Date().toISOString().slice(0, 10)}.csv`, filteredItems as unknown as Record<string, unknown>[])}
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </div>

              {/* Mobile Card Stack */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredItems.map((item) => (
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
                      <span>At Risk: <strong>₹{item['Value at Risk (₹)'].toLocaleString('en-IN')}</strong></span>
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
                    {filteredItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{item.Medicine}</div>
                          <div className="text-xs text-slate-400">{item.Category}</div>
                        </td>
                        <td className="py-3 px-3 font-medium">{item['Usable Stock']} units</td>
                        <td className="py-3 px-3">{item['Days of Cover']} days</td>
                        <td className="py-3 px-3"><StatusBadge status={item['Stock-Out Risk']} /></td>
                        <td className="py-3 px-3 font-medium">₹{item['Value at Risk (₹)'].toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-6">
              {/* Interactive Stock Risk Distribution Donut (no black focus box!) */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3" role="region" aria-label="Stock Distribution Chart">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Stock Risk Distribution</h2>
                  {selectedRisk !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedRisk('All')}
                      className="text-xs font-semibold text-[#0A58CA] hover:underline"
                    >
                      Show All
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500">Click any slice or pill below to list matching medicines.</p>

                <div className="h-[190px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={riskDistribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={3}
                        isAnimationActive={false}
                        className="cursor-pointer outline-none"
                        onClick={(entry) => {
                          if (entry?.key) {
                            setSelectedRisk((prev) => (prev === entry.key ? 'All' : entry.key));
                          }
                        }}
                      >
                        {riskDistribution.map((b) => (
                          <Cell
                            key={b.key}
                            fill={b.color}
                            opacity={selectedRisk === 'All' || selectedRisk === b.key ? 1 : 0.35}
                            stroke="none"
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Clickable Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedRisk('All')}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                      selectedRisk === 'All'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    All ({data.items.length})
                  </button>
                  {riskDistribution.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setSelectedRisk((prev) => (prev === b.key ? 'All' : (b.key as 'Low' | 'Medium' | 'High')))}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        selectedRisk === b.key
                          ? 'bg-[#EFF6FF] text-[#0A58CA] border-[#0A58CA]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {b.name} ({b.value})
                    </button>
                  ))}
                </div>
              </div>

              {/* Priority Reorder Queue */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-slate-900">
                  {selectedRisk === 'All' ? 'Priority Reorder Queue' : `${RISK_BUCKETS.find((b) => b.key === selectedRisk)?.label} List`}
                </h2>
                {(selectedRisk === 'All' ? data.items.filter((i) => i.Status === 'REORDER') : filteredItems)
                  .slice(0, 5)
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

      {/* Manual Stock Entry Modal (Portaled to body so viewport centering never clips) */}
      {addOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs" onClick={() => setAddOpen(false)} />
            <div className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 z-10 space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="font-display font-bold text-lg text-slate-900">Add Medicine Stock / Batch</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {stockFeedback && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">{stockFeedback}</div>
            )}

            <form onSubmit={handleAddStock} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Medicine Name</label>
                  <input
                    type="text"
                    required
                    value={formState.medicine}
                    onChange={(e) => setFormState({ ...formState, medicine: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Batch Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PCM-2609"
                    value={formState.batch_no}
                    onChange={(e) => setFormState({ ...formState, batch_no: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Quantity (Units)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formState.quantity}
                    onChange={(e) => setFormState({ ...formState, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={formState.expiry_date}
                    onChange={(e) => setFormState({ ...formState, expiry_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={formState.lead_time_days}
                    onChange={(e) => setFormState({ ...formState, lead_time_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Category</label>
                  <input
                    type="text"
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Cost Price (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={formState.cost_price}
                    onChange={(e) => setFormState({ ...formState, cost_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={formState.unit_price}
                    onChange={(e) => setFormState({ ...formState, unit_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Supplier</label>
                <input
                  type="text"
                  value={formState.supplier}
                  onChange={(e) => setFormState({ ...formState, supplier: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={savingStock}>
                  Save Stock Batch
                </Button>
              </div>
            </form>
          </div>
        </div>,
          document.body,
        )}
    </AppLayout>
  );
}
