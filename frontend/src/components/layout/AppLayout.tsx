import {
  ArrowRight,
  Boxes,
  Cpu,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Plus,
  StickyNote,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button, cn } from '@/components/ui/Primitives';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: ReactNode;
  roles: UserRole[];
}

interface QuickNote {
  id: number;
  author: string;
  content: string;
  tag: string;
  created_at: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', short: 'DB', icon: <LayoutDashboard className="h-4 w-4" />, roles: ['admin', 'inventory_manager'] },
  { to: '/forecasting', label: 'Demand Forecast', short: 'DF', icon: <TrendingUp className="h-4 w-4" />, roles: ['admin', 'pharmacist', 'inventory_manager'] },
  { to: '/inventory', label: 'Inventory & Batches', short: 'IB', icon: <Boxes className="h-4 w-4" />, roles: ['admin', 'inventory_manager', 'pharmacist'] },
  { to: '/dispensing', label: 'Dispensing (FEFO)', short: 'FE', icon: <Pill className="h-4 w-4" />, roles: ['admin', 'pharmacist'] },
  { to: '/analytics', label: 'ML Models', short: 'ML', icon: <Cpu className="h-4 w-4" />, roles: ['admin'] },
  { to: '/invoices', label: 'Invoices', short: 'IN', icon: <FileText className="h-4 w-4" />, roles: ['admin', 'pharmacist', 'inventory_manager'] },
  { to: '/users', label: 'Staff & Users', short: 'SU', icon: <Users className="h-4 w-4" />, roles: ['admin'] },
];

export function AppLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Quick Notes Drawer State
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [noteText, setNoteText] = useState('');
  const [noteTag, setNoteTag] = useState('Shift Note');
  const [savingNote, setSavingNote] = useState(false);
  const [pullProgress, setPullProgress] = useState(0);

  const allowed = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const currentIdx = allowed.findIndex((item) => item.to === location.pathname);
  const nextPage = allowed.length > 1 ? allowed[(currentIdx + 1) % allowed.length] : null;

  // Telegram-style bottom pull-to-next-page (requires deliberate sustained pull at bottom)
  useEffect(() => {
    if (!nextPage) return;
    setPullProgress(0);
    let decayTimer: number | undefined;
    let locked = false;
    let touchStartY = 0;

    function advanceProgress(delta: number) {
      if (locked || !nextPage) return;
      setPullProgress((prev) => {
        const next = Math.min(100, prev + Math.min(delta, 8));
        if (next >= 100) {
          locked = true;
          window.scrollTo({ top: 0, behavior: 'smooth' });
          navigate(nextPage.to);
          return 0;
        }
        return next;
      });
      window.clearTimeout(decayTimer);
      decayTimer = window.setTimeout(() => setPullProgress(0), 1100);
    }

    function onWheel(e: WheelEvent) {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6;
      if (atBottom && e.deltaY > 0) {
        advanceProgress(e.deltaY * 0.08);
      } else if (e.deltaY < 0) {
        setPullProgress(0);
      }
    }

    function onTouchStart(e: TouchEvent) {
      touchStartY = e.touches[0]?.clientY ?? 0;
    }

    function onTouchMove(e: TouchEvent) {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6;
      const currentY = e.touches[0]?.clientY ?? 0;
      const dy = touchStartY - currentY;
      if (atBottom && dy > 12) {
        advanceProgress(dy * 0.12);
        touchStartY = currentY;
      }
    }

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.clearTimeout(decayTimer);
    };
  }, [location.pathname, nextPage?.to]);

  const initials = (user?.full_name ?? 'MP')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  async function loadNotes() {
    try {
      const res = await apiRequest<{ notes: QuickNote[] }>('/api/notes');
      setNotes(res.notes);
    } catch {
      // ignore on initial mount if unauthorized
    }
  }

  useEffect(() => {
    void loadNotes();
  }, []);

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSavingNote(true);
    try {
      await apiRequest('/api/notes', {
        method: 'POST',
        body: JSON.stringify({ content: noteText.trim(), tag: noteTag }),
      });
      setNoteText('');
      await loadNotes();
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(id: number) {
    await apiRequest(`/api/notes/${id}`, { method: 'DELETE' });
    await loadNotes();
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FB]">
      {/* Sticky Scrollable Crisp Light Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white shrink-0 border-r border-slate-200/80 sticky top-0 h-screen overflow-y-auto">
        <div className="px-5 py-5 flex items-center gap-2.5 shrink-0">
          <div className="h-8 w-8 rounded-lg bg-[#0A58CA] text-white flex items-center justify-center shadow-sm">
            <Plus className="h-5 w-5 stroke-[2.5]" />
          </div>
          <span className="font-display font-extrabold text-lg tracking-tight text-slate-900">
            MEDIPREDICT
          </span>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto" aria-label="Primary Sidebar">
          {allowed.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150',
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

        <div className="p-4 border-t border-slate-100 space-y-3 shrink-0">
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
          <aside className="relative w-64 max-w-[80vw] bg-white flex flex-col p-4 z-10 shadow-xl overflow-y-auto">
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

      {/* Quick Notes Slide-over Drawer */}
      {notesOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={() => setNotesOpen(false)} />
          <aside className="relative w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col p-6 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <StickyNote className="h-5 w-5 text-[#0A58CA]" />
                <h2 className="font-display font-bold text-lg text-slate-900">Pharmacy Quick Notes</h2>
              </div>
              <button
                onClick={() => setNotesOpen(false)}
                aria-label="Close quick notes"
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="py-4 border-b border-slate-100 space-y-3">
              <div className="flex gap-2">
                <select
                  aria-label="Note tag"
                  value={noteTag}
                  onChange={(e) => setNoteTag(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="Shift Note">Shift Note</option>
                  <option value="Supplier">Supplier</option>
                  <option value="Expiry">Expiry</option>
                  <option value="Urgent">Urgent</option>
                </select>
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write a quick comment or stock reminder…"
                  className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0A58CA]"
                />
              </div>
              <Button type="submit" size="sm" isLoading={savingNote} className="w-full">
                Save Note
              </Button>
            </form>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {notes.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No notes saved yet. Add a shift reminder above.</p>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-[#0A58CA] border border-sky-200">
                        {n.tag}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1 rounded text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-sm text-slate-800">{n.content}</p>
                    <div className="text-[11px] text-slate-400">
                      {n.author} • {n.created_at.slice(0, 16)}
                    </div>
                  </div>
                ))
              )}
            </div>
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

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setNotesOpen(true)}
              aria-label="Open quick notes"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition-colors"
            >
              <StickyNote className="h-4 w-4 text-[#0A58CA]" />
              <span className="hidden sm:inline">Notes</span>
              {notes.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#0A58CA]">
                  {notes.length}
                </span>
              )}
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-600 shadow-sm">
              FEFO Active
            </span>
          </div>
        </header>

        <main key={location.pathname} className="page-transition flex-1 p-4 sm:p-8 pt-4 max-w-[1400px] w-full mx-auto flex flex-col">
          <div className="flex-1">{children}</div>

          {/* Telegram-Style Scroll-Synced Next-Page Circular Progress Dock (Centered) */}
          {nextPage && (
            <div className="mt-10 pt-6 border-t border-slate-200/80 flex flex-col items-center justify-center gap-2.5 text-center">
              <button
                type="button"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  navigate(nextPage.to);
                }}
                className="group inline-flex items-center gap-3 px-5 py-2.5 rounded-full bg-white border border-slate-200 shadow-sm hover:border-[#0A58CA] hover:shadow-md transition-all duration-200"
              >
                <div className="relative h-9 w-9 flex items-center justify-center">
                  <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
                    <circle cx="18" cy="18" r="15" fill="none" stroke="#E2E8F0" strokeWidth="3" />
                    <circle
                      cx="18"
                      cy="18"
                      r="15"
                      fill="none"
                      stroke="#0A58CA"
                      strokeWidth="3"
                      strokeDasharray="94.25"
                      strokeDashoffset={94.25 - (94.25 * pullProgress) / 100}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-[#0A58CA]">{nextPage.short}</span>
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Next Page</div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#0A58CA]">{nextPage.label}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0A58CA] group-hover:translate-x-0.5 transition-transform" />
              </button>
              <span className="text-xs text-slate-400">
                {pullProgress > 0
                  ? `Keep scrolling down to open ${nextPage.label} (${Math.round(pullProgress)}%)`
                  : `Scroll at bottom or click to continue to ${nextPage.label}`}
              </span>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
