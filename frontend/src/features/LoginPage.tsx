import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, ArrowLeft, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Primitives';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { UserRole } from '@/types';

const LoginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});
type LoginForm = z.infer<typeof LoginSchema>;

function defaultRouteForRole(role: UserRole): string {
  if (role === 'pharmacist') return '/dispensing';
  if (role === 'inventory_manager') return '/inventory';
  return '/dashboard';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [authError, setAuthError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest('/api/health').catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(LoginSchema) });

  async function onSubmit(data: LoginForm) {
    setAuthError(null);
    try {
      const user = await login(data.username, data.password);
      navigate(defaultRouteForRole(user.role));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  }

  async function quickDemoLogin(username: string, password: string) {
    setAuthError(null);
    setDemoLoading(username);
    try {
      const user = await login(username, password);
      navigate(defaultRouteForRole(user.role));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setDemoLoading(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F0F4F8] flex flex-col justify-center px-4 py-10">
      <div className="max-w-4xl w-full mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Link>
          <div className="flex items-center gap-2 font-display font-bold text-lg text-[#0D3B3E]">
            <Activity className="h-5 w-5 text-[#0E7490]" />
            <span>MediPredict</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6 clinical-card p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0E7490]">
              <Lock className="h-3.5 w-3.5" /> Institutional Sign In
            </div>
            <h1 className="text-2xl font-bold text-[#0F1923] font-display mt-2">Access Clinical Portal</h1>
            <p className="text-sm text-slate-500 mt-1">Sign in with your role credentials.</p>

            {authError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800" role="alert">
                {authError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="username" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  {...register('username')}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                  placeholder="admin, pharmacist, or inventory"
                />
                {errors.username && <p className="text-xs text-red-600 mt-1">{errors.username.message}</p>}
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                  placeholder="Enter password"
                />
                {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
              </div>

              <Button type="submit" isLoading={isSubmitting} className="w-full">
                Authenticate
              </Button>
            </form>
          </div>

          <div className="md:col-span-6 clinical-card p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0F1923] font-display">Demo RBAC Personas</h2>
              <p className="text-xs text-slate-500 mt-1">
                Select a role to test server-enforced permissions immediately.
              </p>

              <div className="mt-5 space-y-3">
                {[
                  { u: 'admin', p: 'admin123', role: 'Administrator', name: 'Dr. Sarah Mitchell', desc: 'Full governance, analytics & CSV retraining' },
                  { u: 'pharmacist', p: 'pharma123', role: 'Pharmacist', name: 'Alex Chen, PharmD', desc: 'FEFO dispensing counter & forecasts' },
                  { u: 'inventory', p: 'stock123', role: 'Inventory Manager', name: 'Marcus Vance', desc: 'Inbound batches, expiry alerts & reorders' },
                ].map((d) => (
                  <div key={d.u} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#0E7490] uppercase">{d.role}</div>
                      <div className="text-sm font-bold text-slate-900">{d.name}</div>
                      <div className="text-xs text-slate-500">{d.desc}</div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={demoLoading === d.u}
                      onClick={() => quickDemoLogin(d.u, d.p)}
                    >
                      Sign In
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
