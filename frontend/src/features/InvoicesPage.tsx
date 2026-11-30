import { Download, FileText, Plus, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, EmptyState, ErrorState, HeroMetricCard, MetricCard, StatusBadge } from '@/components/ui/Primitives';
import { apiRequest, downloadCsv } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InventoryItem, InvoiceRecord } from '@/types';

export function InvoicesPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.role === 'pharmacist';

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Paid' | 'Pending'>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    invoice_date: new Date().toISOString().slice(0, 10),
    customer_ref: 'Walk-in Customer',
    medicine: 'Paracetamol',
    quantity: 5,
    unit_price: 2.5,
    tax_pct: 5.0,
    status: 'Paid' as 'Paid' | 'Pending',
  });
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [invRes, stockRes] = await Promise.all([
        apiRequest<{ invoices: InvoiceRecord[] }>('/api/invoices'),
        apiRequest<{ items: InventoryItem[] }>('/api/inventory'),
      ]);
      setInvoices(invRes.invoices);
      setItems(stockRes.items);
      if (stockRes.items.length) {
        const first = stockRes.items[0];
        setForm((f) => ({ ...f, medicine: first.Medicine, unit_price: first['Unit Price (₹)'] }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/invoices', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setFeedback(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invoice');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(inv: InvoiceRecord) {
    const next = inv.status === 'Paid' ? 'Pending' : 'Paid';
    await apiRequest(`/api/invoices/${inv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await load();
  }

  const paidTotal = invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.total_amount, 0);
  const pendingTotal = invoices.filter((i) => i.status === 'Pending').reduce((s, i) => s + i.total_amount, 0);
  const filtered = statusFilter === 'All' ? invoices : invoices.filter((i) => i.status === statusFilter);

  return (
    <AppLayout
      title="Pharmacy Invoices"
      subtitle="Auto-generated billing from FEFO counter sales and manual pharmacy invoices."
    >
      {loading && <div className="bg-white rounded-2xl border border-slate-200 p-10 animate-pulse h-64" />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard label="Total Invoices" value={invoices.length} sub="Recorded bills" icon={<FileText className="h-4 w-4" />} />
            <HeroMetricCard label="Paid Revenue" value={`₹${paidTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} sub="Collected counter & manual bills" />
            <MetricCard label="Pending Balance" value={`₹${pendingTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} sub="Awaiting settlement" tone={pendingTotal > 0 ? 'danger' : 'positive'} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={canCreate ? 'lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4' : 'lg:col-span-12 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4'}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1.5">
                  {(['All', 'Paid', 'Pending'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        statusFilter === st ? 'bg-[#0A58CA] text-white border-[#0A58CA]' : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> Print
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadCsv(`invoices_${new Date().toISOString().slice(0, 10)}.csv`, filtered as unknown as Record<string, unknown>[])}
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </Button>
                </div>
              </div>

              {filtered.length === 0 ? (
                <EmptyState title="No invoices yet" description="Dispense a medicine or create a manual invoice to see billing records." />
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 md:hidden">
                    {filtered.map((inv) => (
                      <div key={inv.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-xs font-semibold text-slate-800">{inv.invoice_no}</div>
                            <div className="font-bold text-slate-900 text-sm">{inv.medicine}</div>
                          </div>
                          <button type="button" onClick={() => void toggleStatus(inv)}>
                            <StatusBadge status={inv.status === 'Paid' ? 'Safe' : 'Warning'} />
                          </button>
                        </div>
                        <div className="flex justify-between text-xs text-slate-600 pt-1">
                          <span>{inv.invoice_date} • {inv.quantity} units</span>
                          <span className="font-bold text-slate-900">₹{inv.total_amount.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs font-bold uppercase text-slate-400 border-b border-slate-100">
                        <tr>
                          <th className="py-2.5 px-3">Invoice #</th>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Medicine</th>
                          <th className="py-2.5 px-3">Qty</th>
                          <th className="py-2.5 px-3">Total</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filtered.map((inv) => (
                          <tr key={inv.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-800">{inv.invoice_no}</td>
                            <td className="py-2.5 px-3">{inv.invoice_date}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{inv.medicine}</div>
                              <div className="text-xs text-slate-400">{inv.customer_ref}</div>
                            </td>
                            <td className="py-2.5 px-3">{inv.quantity} units</td>
                            <td className="py-2.5 px-3 font-semibold">₹{inv.total_amount.toFixed(2)}</td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => void toggleStatus(inv)}
                                title="Click to toggle Paid / Pending"
                                className="cursor-pointer"
                              >
                                <StatusBadge status={inv.status === 'Paid' ? 'Safe' : 'Warning'} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {canCreate && (
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-slate-900">Create Manual Invoice</h2>
                {feedback && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">{feedback}</div>
                )}
                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Customer / Ref</label>
                    <input
                      type="text"
                      value={form.customer_ref}
                      onChange={(e) => setForm({ ...form, customer_ref: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Medicine</label>
                    <select
                      value={form.medicine}
                      onChange={(e) => {
                        const found = items.find((i) => i.Medicine === e.target.value);
                        setForm({
                          ...form,
                          medicine: e.target.value,
                          unit_price: found ? found['Unit Price (₹)'] : form.unit_price,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                    >
                      {items.map((i) => (
                        <option key={i.id} value={i.Medicine}>{i.Medicine}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Quantity</label>
                      <input
                        type="number"
                        min={1}
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Unit Price (₹)</label>
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        value={form.unit_price}
                        onChange={(e) => setForm({ ...form, unit_price: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Tax (%)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={form.tax_pct}
                        onChange={(e) => setForm({ ...form, tax_pct: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Status</label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value as 'Paid' | 'Pending' })}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="Paid">Paid</option>
                        <option value="Pending">Pending</option>
                      </select>
                    </div>
                  </div>
                  <Button type="submit" isLoading={submitting} className="w-full">
                    <Plus className="h-4 w-4" /> Issue Invoice
                  </Button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
