import {
  Boxes,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Plus,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cn } from '@/components/ui/Primitives';
import { useAuth } from '@/lib/auth';
import type { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, roles: ['admin', 'inventory_manager'] },
  { to: '/forecasting', label: 'Demand Forecast', icon: <TrendingUp className="h-4 w-4" />, roles: ['admin', 'pharmacist', 'inventory_manager'] },
  { to: '/inventory', label: 'Inventory & Batches', icon: <Boxes className="h-4 w-4" />, roles: ['admin', 'inventory_manager', 'pharmacist'] },
  { to: '/dispensing', label: 'Dispensing (FEFO)', icon: <Pill className="h-4 w-4" />, roles: ['admin', 'pharmacist'] },
  { to: '/analytics', label: 'ML Models', icon: <Cpu className="h-4 w-4" />, roles: ['admin'] },
  { to: '/users', label: 'Staff & Users', icon: <Users className="h-4 w-4" />, roles: ['admin'] },
];

export function AppLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const allowed = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const initials = (user?.full_name ?? 'MP')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* MEDICORE-inspired Crisp Light Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white shrink-0 border-r border-slate-200/80">
        <div className="px-5 py-5 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#0A58CA] text-white flex items-center justify-center shadow-sm">
            <Plus className="h-5 w-5 stroke-[2.5]" />
          </div>
          <span className="font-display font-extrabold text-lg tracking-tight text-slate-900">
            MEDIPREDICT
          </span>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1" aria-label="Primary Sidebar">
          {allowed.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-[#EFF6FF] text-[#0A58CA] font-semibold border-l-4 border-[#0A58CA]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{user?.full_name}</div>
              <div className="text-[11px] text-slate-500 capitalize truncate">
                {user?.role.replace('_', ' ')}
              </div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white flex flex-col p-4 z-10 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <span className="font-display font-bold text-base text-slate-900">MEDIPREDICT</span>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1">
              {allowed.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                      isActive ? 'bg-[#EFF6FF] text-[#0A58CA] font-semibold' : 'text-slate-600 hover:bg-slate-50'
                    )
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-700"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-4 sm:px-8 pt-6 pb-2 flex items-center justify-between gap-4 max-w-[1400px] w-full mx-auto">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-700"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-display leading-tight">{title}</h1>
              <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-600 shadow-sm">
            FEFO Dispensing Active
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-8 pt-4 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
