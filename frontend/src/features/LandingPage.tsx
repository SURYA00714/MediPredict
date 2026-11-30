import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ArrowDown, ArrowRight, UserCheck } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const HeroScene3D = lazy(() => import('@/components/3d/HeroScene3D').then((m) => ({ default: m.HeroScene3D })));

gsap.registerPlugin(useGSAP);

const RAIL_ITEMS = [
  { id: 'intro', num: '01', label: 'Intro', hint: 'Seasonal demand intelligence' },
  { id: 'methodology', num: '02', label: 'Methodology', hint: 'ML forecasting & FEFO' },
  { id: 'forecasting', num: '03', label: 'Forecasting', hint: 'Safety stock & lead time' },
  { id: 'invoicing', num: '04', label: 'FEFO & Invoices', hint: 'Batch safety & billing' },
  { id: 'benchmarks', num: '05', label: 'Benchmarks', hint: 'Verified holdout accuracy' },
  { id: 'roles', num: '06', label: 'Access Roles', hint: 'Staff permissions & RBAC' },
];

const PILLARS = [
  {
    num: '01',
    tag: 'DEMAND FORECASTING',
    title: 'Seasonal & Holiday ML Forecasting',
    body: 'Time-split evaluation across HistGradientBoosting, Gradient Boosting, Tuned Random Forest, Linear Regression, Naive Baseline, and ARIMA(1,1,1) captures winter, monsoon, weekday, and public holiday demand shifts using 2nd-order Fourier seasonality.',
  },
  {
    num: '02',
    tag: 'EXPIRY CONTROL',
    title: 'FEFO Multi-Batch Tracking',
    body: 'First-Expire-First-Out dispensing automatically deducts from the earliest-expiring valid lot, classifies batches as Safe (>90d), Warning (≤90d), Critical (≤30d), or Expired, and locks expired stock from counter sale.',
  },
  {
    num: '03',
    tag: 'PROCUREMENT',
    title: '95% Safety-Stock Reordering',
    body: 'Converts daily demand predictions into exact purchase quantities using supplier lead time, test RMSE safety buffers (1.65 × RMSE × √(days + lead time)), and optional shelf-life expiry caps to prevent overstocking.',
  },
];

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<string>('intro');

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from('.ed-reveal', {
        y: 18,
        opacity: 0,
        stagger: 0.08,
        duration: 0.55,
        ease: 'power3.out',
      });
    },
    { scope: rootRef }
  );

  useEffect(() => {
    const sections = RAIL_ITEMS.map((item) => document.getElementById(item.id)).filter(Boolean) as HTMLElement[];
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-30% 0px -55% 0px', threshold: 0.05 }
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#111827]">
      <header className="w-full border-b border-[#E5E7EB] bg-white/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="font-display font-extrabold text-base tracking-[0.14em] uppercase text-[#111827]">
            MEDIPREDICT
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[#111827] text-xs font-semibold uppercase tracking-wider text-[#111827] hover:bg-[#111827] hover:text-white transition-colors"
          >
            <UserCheck className="h-3.5 w-3.5" /> Sign In
          </Link>
        </div>
        {/* Mobile Quick-Jump Strip */}
        <nav aria-label="Mobile Section Jump" className="lg:hidden flex items-center gap-2 overflow-x-auto px-5 py-2 border-t border-slate-100 bg-[#FAFAFC]">
          {RAIL_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                activeSection === item.id
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {item.num} {item.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Large Sticky Left Editorial Rail filling full viewport height */}
          <aside className="hidden lg:block lg:col-span-3 pt-4 pb-6">
            <nav
              aria-label="Section Navigation"
              className="sticky top-20 min-h-[calc(100vh-5.5rem)] flex flex-col justify-between border-l-2 border-slate-200 pl-6 py-4"
            >
              <div className="space-y-6">
                {RAIL_ITEMS.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      className={`block py-1 transition-all duration-200 ${
                        isActive ? 'text-[#111827] translate-x-1.5' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 text-xl font-extrabold tracking-tight">
                        <span
                          className={`h-3 w-3 rounded-full transition-colors shrink-0 ${
                            isActive ? 'bg-[#0F766E]' : 'bg-slate-300'
                          }`}
                        />
                        <span className="font-mono text-sm">{item.num}</span>
                        <span>{item.label}</span>
                      </div>
                      <div className="text-sm text-slate-500 pl-7 mt-0.5">{item.hint}</div>
                    </a>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-200/80">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F766E] hover:underline"
                >
                  Launch Clinical Portal <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </nav>
          </aside>

          <div className="lg:col-span-9">
            {/* 01 Intro */}
            <section id="intro" className="pt-10 pb-12 lg:pt-14 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="ed-reveal text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                  Purpose of MediPredict
                </div>
                <h1 className="ed-reveal font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.08]">
                  Detailed demand intelligence for your pharmacy
                </h1>
                <p className="ed-reveal text-sm sm:text-base text-slate-500 leading-relaxed max-w-md">
                  Predict seasonal medicine demand, prevent costly stock-outs, and eliminate expiry losses with verified classical machine learning.
                </p>

                <div className="ed-reveal pt-3 flex flex-wrap items-center gap-4">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-[#111827] text-xs font-bold uppercase tracking-wider text-[#111827] hover:bg-[#111827] hover:text-white transition-colors"
                  >
                    Open Clinical Portal <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6 ed-reveal relative">
                <Suspense fallback={<div className="w-full h-[360px] md:h-[440px] rounded-2xl bg-slate-50 animate-pulse" />}>
                  <HeroScene3D />
                </Suspense>
                <div className="hidden sm:flex justify-end mt-2">
                  <a
                    href="#methodology"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111827] text-white text-xs font-semibold hover:bg-[#0F766E] transition-colors"
                  >
                    <ArrowDown className="h-3.5 w-3.5" /> Scroll for more
                  </a>
                </div>
              </div>
            </section>

            {/* 02 Methodology */}
            <section id="methodology" className="py-10 border-t border-[#E5E7EB]">
              {PILLARS.map((item) => (
                <article
                  key={item.num}
                  className="py-8 border-b border-[#E5E7EB] grid grid-cols-1 md:grid-cols-12 gap-6 items-baseline"
                >
                  <div className="md:col-span-2 font-display text-3xl font-bold text-[#111827] tracking-tight">
                    {item.num}
                  </div>
                  <div className="md:col-span-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0F766E]">
                      {item.tag}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#111827] mt-1">
                      {item.title}
                    </h2>
                  </div>
                  <p className="md:col-span-6 text-sm text-slate-600 leading-relaxed">
                    {item.body}
                  </p>
                </article>
              ))}
            </section>

            {/* 03 Forecasting & Safety Stock */}
            <section id="forecasting" className="py-12 border-b border-[#E5E7EB]">
              <div className="mb-8">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                  Demand Forecasting Engine
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-1">
                  From Daily Predictions to Exact Purchase Orders
                </h2>
                <p className="text-sm text-slate-600 mt-2 max-w-2xl leading-relaxed">
                  Switch between Line, Bar, and Area visualizations, inspect 95% confidence bounds, and calculate reorder quantities that account for supplier lead times and shelf-life caps.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-2xl font-display font-bold text-[#111827]">5 Models</div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E] mt-1">Benchmarked on Holdout</div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    Gradient Boosting, Random Forest, Linear Regression, ARIMA, and Naive Baseline evaluated with MAE &amp; RMSE.
                  </p>
                </div>
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-2xl font-display font-bold text-[#111827]">95% Buffer</div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E] mt-1">Safety Stock Formula</div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    Uses 1.65 × RMSE × √(horizon + lead time) to protect patients from unexpected demand spikes.
                  </p>
                </div>
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-2xl font-display font-bold text-[#111827]">7–30 Days</div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E] mt-1">Flexible Horizons</div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    Plan weekly or monthly supplier orders with instant CSV schedule exports.
                  </p>
                </div>
              </div>
            </section>

            {/* 04 FEFO & Clinical Invoicing */}
            <section id="invoicing" className="py-12 border-b border-[#E5E7EB]">
              <div className="mb-8">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                  Counter Operations &amp; Billing
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-1">
                  Automated FEFO Dispensing &amp; Pharmacy Invoicing
                </h2>
                <p className="text-sm text-slate-600 mt-2 max-w-2xl leading-relaxed">
                  Every counter sale automatically deducts from the earliest-expiring valid batch and generates a printable, tax-calculated invoice—eliminating manual billing errors and expired-drug risk.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Zero Expired Dispensing</div>
                  <h3 className="font-display text-lg font-bold mt-2">Interactive Risk Filtering</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Filter stock by Healthy, Medium, or High risk directly from the dashboard donut chart, and add new stock batches manually in seconds.
                  </p>
                </div>
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Instant Billing Ledger</div>
                  <h3 className="font-display text-lg font-bold mt-2">Invoices &amp; Shift Notes</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Track Paid and Pending invoices with CSV export and printable receipts, plus shared shift notes accessible from any page.
                  </p>
                </div>
              </div>
            </section>

            {/* 05 Benchmarks */}
            <section id="benchmarks" className="py-12 border-b border-[#E5E7EB]">
              <div className="mb-8">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                  Verified Holdout Performance
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-1">
                  Classical ML vs. Naive Baseline (4-Month Time Split)
                </h2>
                <p className="text-sm text-slate-600 mt-2 max-w-2xl leading-relaxed">
                  Every model is evaluated strictly on future holdout dates—never random splits—and supports uploading your own pharmacy CSV to retrain live.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl border border-[#0F766E]/30 bg-teal-50/40">
                  <div className="text-xs font-bold uppercase text-[#0F766E]">HistGradientBoosting</div>
                  <div className="text-2xl font-display font-bold text-[#111827] mt-1">4.67 RMSE</div>
                  <div className="text-xs text-slate-500 mt-1">MAE: ±3.49 units/day</div>
                </div>
                <div className="p-5 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase text-slate-500">Random Forest</div>
                  <div className="text-2xl font-display font-bold text-[#111827] mt-1">4.90 RMSE</div>
                  <div className="text-xs text-slate-500 mt-1">MAE: ±3.72 units/day</div>
                </div>
                <div className="p-5 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase text-slate-500">Naive Baseline</div>
                  <div className="text-2xl font-display font-bold text-[#111827] mt-1">6.59 RMSE</div>
                  <div className="text-xs text-slate-500 mt-1">Same-day last week</div>
                </div>
                <div className="p-5 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase text-slate-500">Zero AI Slop</div>
                  <div className="text-2xl font-display font-bold text-[#111827] mt-1">100% Local</div>
                  <div className="text-xs text-slate-500 mt-1">No external LLM APIs</div>
                </div>
              </div>
            </section>

            {/* 06 Access Roles */}
            <section id="roles" className="py-12">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
                    Governance &amp; Security
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-1">
                    Role-Based Access Control
                  </h2>
                </div>
                <Link
                  to="/login"
                  className="text-xs font-bold uppercase tracking-wider text-[#0F766E] hover:underline inline-flex items-center gap-1"
                >
                  Sign in as staff <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Administrator</div>
                  <h3 className="font-display text-lg font-bold mt-2">Full Governance &amp; Staff</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Create staff accounts, switch active ML models, upload CSV sales data, and audit expiry risk value.
                  </p>
                </div>
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Pharmacist</div>
                  <h3 className="font-display text-lg font-bold mt-2">FEFO Counter &amp; Invoices</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Record daily sales with automatic FEFO deduction, issue invoices, and consult 7–30 day demand forecasts.
                  </p>
                </div>
                <div className="p-6 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC]">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Inventory Manager</div>
                  <h3 className="font-display text-lg font-bold mt-2">Batches &amp; Reordering</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    Register inbound drug shipments, monitor critical 30-day expiry windows, and plan supplier orders with safety stock.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E5E7EB] bg-[#FAFAFC] py-6">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="font-semibold text-[#111827]">MEDIPREDICT</div>
          <div>Aggregate sales forecasting only — zero patient or prescription PII stored.</div>
        </div>
      </footer>
    </div>
  );
}
