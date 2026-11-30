import { zodResolver } from '@hookform/resolvers/zod';
import { Pill } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, EmptyState, ErrorState } from '@/components/ui/Primitives';
import { apiRequest } from '@/lib/api';
import type { InventoryItem, SaleRecord } from '@/types';

const DispenseSchema = z.object({
  sale_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  medicine: z.string().min(1),
  quantity: z.coerce.number().int().min(1, 'Minimum 1 unit'),
});
type DispenseForm = z.infer<typeof DispenseSchema>;

export function DispensingPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<DispenseForm>({
    resolver: zodResolver(DispenseSchema),
    defaultValues: { sale_date: today, medicine: 'Paracetamol', quantity: 5 },
  });

  const selectedMed = watch('medicine');
  const usableForSelected = items.find((i) => i.Medicine === selectedMed)?.['Usable Stock'] ?? 0;

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [invRes, salesRes] = await Promise.all([
        apiRequest<{ items: InventoryItem[] }>('/api/inventory'),
        apiRequest<{ sales: SaleRecord[] }>('/api/sales'),
      ]);
      setItems(invRes.items);
      setSales(salesRes.sales);
      if (invRes.items.length && !invRes.items.some((i) => i.Medicine === selectedMed)) {
        setValue('medicine', invRes.items[0].Medicine);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dispensing data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(data: DispenseForm) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/dispense', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setFeedback({ ok: true, text: res.message });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Dispense failed' });
    }
  }

  return (
    <AppLayout
      title="Prescription Dispensing (FEFO)"
      subtitle="Automatic First-Expire-First-Out deduction from valid non-expired batches"
    >
      {loading && <div className="clinical-card p-10 animate-pulse h-64 bg-slate-100" />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 clinical-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0F1923]">Dispense Prescription</h2>
            {feedback && (
              <div
                role="alert"
                className={`p-3 rounded-lg text-xs font-medium border ${
                  feedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label htmlFor="d-date" className="block text-xs font-bold uppercase text-slate-600 mb-1">Transaction Date</label>
                <input
                  id="d-date"
                  type="date"
                  {...register('sale_date')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                />
              </div>

              <div>
                <label htmlFor="d-med" className="block text-xs font-bold uppercase text-slate-600 mb-1">Medicine</label>
                <select
                  id="d-med"
                  {...register('medicine')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                >
                  {items.map((i) => (
                    <option key={i.id} value={i.Medicine}>{i.Medicine}</option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">
                  Verified usable stock: <strong>{usableForSelected} units</strong>
                </p>
              </div>

              <div>
                <label htmlFor="d-qty" className="block text-xs font-bold uppercase text-slate-600 mb-1">Quantity</label>
                <input
                  id="d-qty"
                  type="number"
                  min={1}
                  {...register('quantity')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                />
                {errors.quantity && <p className="text-xs text-red-600 mt-1">{errors.quantity.message}</p>}
              </div>

              <Button type="submit" isLoading={isSubmitting} disabled={usableForSelected === 0} className="w-full">
                <Pill className="h-4 w-4" /> Execute Dispense (FEFO)
              </Button>
            </form>
          </div>

          <div className="lg:col-span-7 clinical-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0F1923]">Recent Dispensing Audit Trail</h2>
            {sales.length === 0 ? (
              <EmptyState title="No sales recorded yet" description="Completed FEFO sales will appear here." />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {sales.map((s) => (
                    <div key={s.sale_id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900 text-sm">{s.medicine}</span>
                        <span className="font-semibold text-slate-900 text-sm">${s.total_amount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>{s.sale_date} • {s.quantity} units</span>
                        <span>{s.dispensed_by}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Medicine</th>
                        <th className="py-2.5 px-3">Qty</th>
                        <th className="py-2.5 px-3">Total ($)</th>
                        <th className="py-2.5 px-3">Dispensed By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sales.map((s) => (
                        <tr key={s.sale_id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3">{s.sale_date}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{s.medicine}</td>
                          <td className="py-2.5 px-3">{s.quantity}</td>
                          <td className="py-2.5 px-3">${s.total_amount.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-slate-600">{s.dispensed_by}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
