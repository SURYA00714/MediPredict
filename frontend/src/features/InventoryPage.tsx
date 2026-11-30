import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Plus } from 'lucide-react';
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
      unit_price: 5.0,
      cost_price: 3.0,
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
                    <div key={b.batch_id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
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
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {canEdit && (
            <div className="lg:col-span-4 clinical-card p-5 space-y-4">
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
                    <label htmlFor="b-price" className="block text-xs font-bold uppercase text-slate-600 mb-1">Price ($)</label>
                    <input
                      id="b-price"
                      type="number"
                      step="0.1"
                      {...register('unit_price')}
                      className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="b-cost" className="block text-xs font-bold uppercase text-slate-600 mb-1">Cost ($)</label>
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
          )}
        </div>
      )}
    </AppLayout>
  );
}
