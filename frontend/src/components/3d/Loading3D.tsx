export function Loading3D({ label = 'Loading MediPredict…' }: { label?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F7FB] gap-5 px-4 select-none">
      <div className="relative flex items-center justify-center h-28 w-28">
        {/* Soft ambient halo */}
        <div className="absolute inset-2 rounded-full bg-teal-500/15 blur-xl animate-pulse" />

        {/* Glossy 3D-shaded two-tone Teal & White Capsule matching HeroScene3D */}
        <div
          className="relative w-12 h-24 rounded-full shadow-[0_14px_28px_-8px_rgba(15,118,110,0.45)] animate-[spin_2.8s_ease-in-out_infinite]"
          style={{
            transform: 'rotate(24deg)',
            animation: 'medipredict-capsule-float 2.2s ease-in-out infinite',
          }}
        >
          {/* Top teal cap */}
          <div
            className="h-1/2 w-full rounded-t-full relative overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #14B8A6 0%, #0F766E 55%, #115E59 100%)',
            }}
          >
            <div className="absolute top-2 left-2 w-2.5 h-7 rounded-full bg-white/40 blur-[1px]" />
          </div>
          {/* Bottom white body */}
          <div
            className="h-1/2 w-full rounded-b-full relative overflow-hidden border-t border-teal-900/10"
            style={{
              background: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 65%, #CBD5E1 100%)',
            }}
          >
            <div className="absolute top-1.5 left-2 w-2.5 h-6 rounded-full bg-white/80 blur-[0.5px]" />
          </div>
        </div>

        {/* Orbiting micro spheres */}
        <span className="absolute top-3 right-3 h-3 w-3 rounded-full bg-teal-500/80 shadow-sm animate-bounce" />
        <span className="absolute bottom-4 left-3 h-2.5 w-2.5 rounded-full bg-slate-400/70 shadow-sm animate-pulse" />
      </div>

      <div className="flex flex-col items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">{label}</p>
        <div className="w-40 h-1 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#0F766E] animate-pulse" />
        </div>
      </div>

      <style>{`
        @keyframes medipredict-capsule-float {
          0%, 100% { transform: translateY(0px) rotate(22deg); }
          50% { transform: translateY(-7px) rotate(30deg); }
        }
      `}</style>
    </div>
  );
}
