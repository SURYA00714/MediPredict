import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button, ErrorState } from '@/components/ui/Primitives';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'pharmacist' | 'inventory_manager';
  email: string;
  created_at: string;
}

const CreateUserSchema = z.object({
  username: z.string().min(3, 'Min 3 characters').regex(/^[a-zA-Z0-9_.-]+$/, 'Letters, numbers, _ . - only'),
  full_name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(6, 'Min 6 characters'),
  role: z.enum(['pharmacist', 'inventory_manager', 'admin']),
});
type CreateUserForm = z.infer<typeof CreateUserSchema>;

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserForm>({
    resolver: zodResolver(CreateUserSchema),
    defaultValues: { role: 'pharmacist' },
  });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ users: StaffUser[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff accounts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(data: CreateUserForm) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/users', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setFeedback({ ok: true, text: res.message });
      reset({ username: '', full_name: '', email: '', password: '', role: 'pharmacist' });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to create user' });
    }
  }

  async function handleDelete(id: number, username: string) {
    setFeedback(null);
    try {
      await apiRequest(`/api/users/${id}`, { method: 'DELETE' });
      setFeedback({ ok: true, text: `Removed user '${username}'.` });
      await load();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to remove user' });
    }
  }

  return (
    <AppLayout
      title="Staff & Access Control"
      subtitle="Create new pharmacy staff accounts and manage role-based permissions"
    >
      {loading && <div className="clinical-card p-10 animate-pulse h-64 bg-slate-100" />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 clinical-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Registered Staff Accounts</h2>
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {users.map((u) => {
                const isSelf = currentUser?.username === u.username;
                return (
                  <div key={u.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{u.full_name}</div>
                      <div className="text-xs text-slate-500">{u.username} • {u.role.replace('_', ' ')}</div>
                    </div>
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => void handleDelete(u.id, u.username)}
                      aria-label={`Delete ${u.username}`}
                      className="p-2 rounded-lg text-slate-500 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = currentUser?.username === u.username;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{u.full_name}</div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs">{u.username}</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 uppercase">
                            {u.role.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? 'Cannot delete active admin' : `Delete ${u.username}`}
                            onClick={() => void handleDelete(u.id, u.username)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 clinical-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Create New Staff Account</h2>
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
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
              <div>
                <label htmlFor="u-name" className="block text-xs font-bold uppercase text-slate-600 mb-1">Full Name</label>
                <input
                  id="u-name"
                  placeholder="Dr. Priya Sharma"
                  {...register('full_name')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                />
                {errors.full_name && <p className="text-xs text-red-600 mt-1">{errors.full_name.message}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="u-user" className="block text-xs font-bold uppercase text-slate-600 mb-1">Username</label>
                  <input
                    id="u-user"
                    placeholder="priya.pharm"
                    {...register('username')}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                  />
                  {errors.username && <p className="text-xs text-red-600 mt-1">{errors.username.message}</p>}
                </div>
                <div>
                  <label htmlFor="u-role" className="block text-xs font-bold uppercase text-slate-600 mb-1">Role</label>
                  <select
                    id="u-role"
                    {...register('role')}
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="pharmacist">Pharmacist</option>
                    <option value="inventory_manager">Inventory Manager</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="u-email" className="block text-xs font-bold uppercase text-slate-600 mb-1">Email</label>
                <input
                  id="u-email"
                  type="email"
                  placeholder="priya@medipredict.health"
                  {...register('email')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="u-pass" className="block text-xs font-bold uppercase text-slate-600 mb-1">Temporary Password</label>
                <input
                  id="u-pass"
                  type="password"
                  placeholder="Min 6 characters"
                  {...register('password')}
                  className="w-full px-3 py-2 text-base sm:text-sm rounded-lg border border-slate-300 bg-white"
                />
                {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
              </div>

              <Button type="submit" isLoading={isSubmitting} className="w-full">
                <UserPlus className="h-4 w-4" /> Create Staff Account
              </Button>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
