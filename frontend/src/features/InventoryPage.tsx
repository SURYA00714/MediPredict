import { zodResolver } from '@hookform/resolvers/zod';
import { Download, MinusCircle, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, EmptyState, ErrorState, StatusBadge } from '@/components/ui/Primitives';
import { apiRequest, downloadCsv } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { BatchItem, MedicineRecord } from '@/types';

const BatchSchema = z.object({
  medicine: z.string().min(1, 'Medicine name is required'),
  batch_no: z.string().min(2, 'Batch number is required'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
  expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  category: z.string().min(1),
  unit_price: z.coerce.number().positive(),
  cost_price: z.coerce.number().nonnegative(),
  lead_time_days: z.coerce.number().int().min(1).max(60),
  supplier: z.string().min(1),
});
type BatchForm = z.infer<typeof BatchSchema>;

export function InventoryPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'inventory_manager';

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [meds, setMeds] = useState<MedicineRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [removeTarget, setRemoveTarget] = useState<BatchItem | null>(null);
  const [removeQty, setRemoveQty] = useState<number>(1);
  const [removeReason, setRemoveReason] = useState<string>('Input Error');
  const [removingQty, setRemovingQty] = useState(false);

  const [selectedMedId, setSelectedMedId] = useState<string>('');
  const [confirmMedDelete, setConfirmMedDelete] = useState(false);
  const [removingMed, setRemovingMed] = useState(false);

  const defaultExpiry = new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BatchForm>({
    resolver: zodResolver(BatchSchema),
    defaultValues: {
      medicine: 'Paracetamol',
      batch_no: '',
      quantity: 50,
      expiry_date: defaultExpiry,
      category: 'General',
      unit_price: 35.0,
      cost_price: 20.0,
      lead_time_days: 3,
      supplier: 'Standard Pharma Dist.',
    },
  });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ batches: BatchItem[]; medicines: MedicineRecord[] }>('/api/batches');
      setBatches(res.batches);
      setMeds(res.medicines);
      if (res.medicines.length > 0 && !res.medicines.some((m) => String(m.id) === selectedMedId)) {
        setSelectedMedId(String(res.medicines[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(data: BatchForm) {
    setSubmitMsg(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/batches', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setSubmitMsg({ ok: true, text: res.message });
      reset({ ...data, batch_no: '' });
      await load();
    } catch (err) {
      setSubmitMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to add batch' });
    }
  }

  async function handleRemoveBatchQty(e: React.FormEvent) {
    e.preventDefault();
    if (!removeTarget) return;
    setRemovingQty(true);
    setSubmitMsg(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/batches/${removeTarget.batch_id}/remove`, {
        method: 'POST',
        body: JSON.stringify({ quantity: removeQty, reason: removeReason }),
      });
      setSubmitMsg({ ok: true, text: res.message });
      setRemoveTarget(null);
      await load();
    } catch (err) {
      setSubmitMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to remove quantity' });
    } finally {
      setRemovingQty(false);
    }
  }

  async function handleRemoveProduct() {
    if (!selectedMedId) return;
    setRemovingMed(true);
    setSubmitMsg(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/medicines/${selectedMedId}`, {
        method: 'DELETE',
      });
      setSubmitMsg({ ok: true, text: res.message });
      setConfirmMedDelete(false);
      setSelectedMedId('');
      await load();
    } catch (err) {
      setSubmitMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to remove product' });
    } finally {
      setRemovingMed(false);
    }
  }

  const filtered = statusFilter === 'All' ? batches : batches.filter((b) => b.status === statusFilter);

  return (
    <AppLayout
      title="Inventory & Multi-Batch Expiry"
      subtitle="Track batch lot numbers, shelf-life windows, and inbound stock receipts"
    >
      {loading && <div className="clinical-card p-10 animate-pulse h-64 bg-slate-100" />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={canEdit ? 'lg:col-span-8 clinical-card p-5 space-y-4' : 'lg:col-span-12 clinical-card p-5 space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Expired', 'Critical', 'Warning', 'Safe'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      statusFilter === st
                        ? 'bg-[#0E7490] text-white border-[#0E7490]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadCsv(`batch_ledger_${new Date().toISOString().slice(0, 10)}.csv`, filtered as unknown as Record<string, unknown>[])}
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
            </div>

            {filtered.length === 0 ? (
              <EmptyState title="No matching batches" description="Try another expiry status filter or register a new inbound batch." />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {filtered.map((b) => (
                    <div key={b.batch_id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{b.medicine}</div>
                          <div className="font-mono text-xs text-slate-500">{b.batch_no}</div>
                        </div>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="flex justify-between text-xs text-slate-600 pt-1">
                        <span>Qty: <strong>{b.quantity} units</strong></span>
                        <span>Exp: <strong>{b.expiry_date}</strong> ({b.days_left}d)</span>
                      </div>
                      {canEdit && (
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setRemoveTarget(b);
                              setRemoveQty(1);
                              setRemoveReason('Input Error');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-800 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 transition-colors"
                          >
                            <MinusCircle className="h-3.5 w-3.5" /> Remove Qty
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Medicine</th>
                        <th className="py-2.5 px-3">Batch No</th>
                        <th className="py-2.5 px-3">Qty</th>
                        <th className="py-2.5 px-3">Expiry</th>
                        <th className="py-2.5 px-3">Days Left</th>
                        <th className="py-2.5 px-3">Status</th>
                        {canEdit && <th className="py-2.5 px-3 text-right">Adjust</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((b) => (
                        <tr key={b.batch_id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{b.medicine}</td>
                          <td className="py-2.5 px-3 font-mono text-xs">{b.batch_no}</td>
                          <td className="py-2.5 px-3">{b.quantity}</td>
                          <td className="py-2.5 px-3">{b.expiry_date}</td>
                          <td className="py-2.5 px-3">{b.days_left}d</td>
                          <td className="py-2.5 px-3"><StatusBadge status={b.status} /></td>
                          {canEdit && (
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setRemoveTarget(b);
                                  setRemoveQty(1);
                                  setRemoveReason('Input Error');
                                }}
                                title="Remove quantity without dispensing"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:text-rose-800 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 transition-colors"
                              >
                                <MinusCircle className="h-3.5 w-3.5" /> Remove
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {canEdit && (
            <div className="lg:col-span-4 space-y-6">
              <div className="clinical-card p-5 space-y-4">
                <h2 className="text-base font-bold text-[#0F1923]">Receive Inbound Batch</h2>
              {submitMsg && (
                <div
                  role="alert"
                  className={`p-3 rounded-lg text-xs font-medium border ${
                    submitMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {submitMsg.text}
                </div>
              )}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
                <div>
                  <label htmlFor="b-med" className="block text-xs font-bold uppercase text-slate-600 mb-1">Medicine</label>
                  <input
                    id="b-med"
                    list="med-options"
                    {...register('medicine')}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                  />
                  <datalist id="med-options">
                    {meds.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                  {errors.medicine && <p className="text-xs text-red-600 mt-1">{errors.medicine.message}</p>}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="b-no" className="block text-xs font-bold uppercase text-slate-600 mb-1">Batch No</label>
                    <input
                      id="b-no"
                      placeholder="PCM-2608"
                      {...register('batch_no')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                    {errors.batch_no && <p className="text-xs text-red-600 mt-1">{errors.batch_no.message}</p>}
                  </div>
                  <div>
                    <label htmlFor="b-qty" className="block text-xs font-bold uppercase text-slate-600 mb-1">Quantity</label>
                    <input
                      id="b-qty"
                      type="number"
                      {...register('quantity')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="b-exp" className="block text-xs font-bold uppercase text-slate-600 mb-1">Expiry Date</label>
                    <input
                      id="b-exp"
                      type="date"
                      {...register('expiry_date')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="b-lead" className="block text-xs font-bold uppercase text-slate-600 mb-1">Lead Time (d)</label>
                    <input
                      id="b-lead"
                      type="number"
                      {...register('lead_time_days')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="b-price" className="block text-xs font-bold uppercase text-slate-600 mb-1">Price (₹)</label>
                    <input
                      id="b-price"
                      type="number"
                      step="0.1"
                      {...register('unit_price')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="b-cost" className="block text-xs font-bold uppercase text-slate-600 mb-1">Cost (₹)</label>
                    <input
                      id="b-cost"
                      type="number"
                      step="0.1"
                      {...register('cost_price')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <Button type="submit" isLoading={isSubmitting} className="w-full">
                  <Plus className="h-4 w-4" /> Commit Batch
                </Button>
              </form>
              </div>

              <div className="clinical-card p-5 space-y-3 border-rose-100">
                <h2 className="text-base font-bold text-[#0F1923]">Remove Input Product</h2>
                <p className="text-xs text-slate-500">
                  Remove an accidentally added product or clear its active stock without recording a dispensing sale or invoice.
                </p>
                <div>
                  <label htmlFor="rem-med" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Select Product
                  </label>
                  <select
                    id="rem-med"
                    value={selectedMedId}
                    onChange={(e) => {
                      setSelectedMedId(e.target.value);
                      setConfirmMedDelete(false);
                    }}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    {meds.length === 0 && <option value="">No products available</option>}
                    {meds.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.name} ({m.sku}) — ₹{m.unit_price}
                      </option>
                    ))}
                  </select>
                </div>

                {!confirmMedDelete ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!selectedMedId}
                    onClick={() => setConfirmMedDelete(true)}
                    className="w-full text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" /> Remove Product
                  </Button>
                ) : (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-2">
                    <p className="text-xs font-semibold text-rose-900">
                      Confirm removing selected product & its active stock?
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        isLoading={removingMed}
                        onClick={() => void handleRemoveProduct()}
                        className="flex-1 bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        Confirm Remove
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setConfirmMedDelete(false)}
                        className="flex-1"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {removeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-qty-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="remove-qty-title" className="text-base font-bold text-slate-900">
                  Remove Quantity (No Dispensing)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {removeTarget.medicine} · Batch <span className="font-mono">{removeTarget.batch_no}</span> · Available:{' '}
                  <strong>{removeTarget.quantity} units</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRemoveBatchQty} className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="rem-qty" className="text-xs font-bold uppercase text-slate-600">
                    Quantity to Remove
                  </label>
                  <button
                    type="button"
                    onClick={() => setRemoveQty(removeTarget.quantity)}
                    className="text-xs font-semibold text-rose-700 hover:underline"
                  >
                    Remove Entire Batch ({removeTarget.quantity})
                  </button>
                </div>
                <input
                  id="rem-qty"
                  type="number"
                  min={1}
                  max={removeTarget.quantity}
                  value={removeQty}
                  onChange={(e) => setRemoveQty(Math.max(1, Math.min(removeTarget.quantity, Number(e.target.value) || 1)))}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                  required
                />
              </div>

              <div>
                <label htmlFor="rem-reason" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Adjustment Reason
                </label>
                <select
                  id="rem-reason"
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="Input Error">Input Error</option>
                  <option value="Damaged / Spoiled">Damaged / Spoiled</option>
                  <option value="Expired Write-Off">Expired Write-Off</option>
                  <option value="Returned to Supplier">Returned to Supplier</option>
                  <option value="Manual Removal">Manual Removal</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setRemoveTarget(null)} className="flex-1">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  isLoading={removingQty}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white"
                >
                  Remove {removeQty} Units
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
