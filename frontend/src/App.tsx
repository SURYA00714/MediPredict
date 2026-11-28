import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loading3D } from '@/components/3d/Loading3D';
import { ErrorBoundary } from '@/components/ui/Primitives';
import { AuthProvider, useAuth } from '@/lib/auth';
import type { UserRole } from '@/types';

const LandingPage = lazy(() => import('@/features/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('@/features/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('@/features/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ForecastingPage = lazy(() => import('@/features/ForecastingPage').then((m) => ({ default: m.ForecastingPage })));
const InventoryPage = lazy(() => import('@/features/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const DispensingPage = lazy(() => import('@/features/DispensingPage').then((m) => ({ default: m.DispensingPage })));
const AnalyticsPage = lazy(() => import('@/features/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const InvoicesPage = lazy(() => import('@/features/InvoicesPage').then((m) => ({ default: m.InvoicesPage })));
const UsersPage = lazy(() => import('@/features/UsersPage').then((m) => ({ default: m.UsersPage })));
const NotFoundPage = lazy(() => import('@/features/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function ProtectedRoute({ roles, children }: { roles: UserRole[]; children: JSX.Element }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F0F4F8] text-sm text-slate-600">
        Verifying session…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    const fallback = user.role === 'pharmacist' ? '/dispensing' : '/inventory';
    return <Navigate to={fallback} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading3D />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute roles={['admin', 'inventory_manager']}>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/forecasting"
                element={
                  <ProtectedRoute roles={['admin', 'pharmacist', 'inventory_manager']}>
                    <ForecastingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inventory"
                element={
                  <ProtectedRoute roles={['admin', 'inventory_manager', 'pharmacist']}>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dispensing"
                element={
                  <ProtectedRoute roles={['admin', 'pharmacist']}>
                    <DispensingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/invoices"
                element={
                  <ProtectedRoute roles={['admin', 'pharmacist', 'inventory_manager']}>
                    <InvoicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
