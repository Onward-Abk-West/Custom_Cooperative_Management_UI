"use client";

export function NavigationTip({ isMember = false }: { isMember?: boolean }) {
  return (
    <aside role="note" aria-label="Navigation tip" className="mb-5 flex min-w-0 items-start gap-3 rounded-2xl border border-brand-gold/35 bg-brand-gold/10 px-3 py-3 text-brand-ink sm:px-4">
      <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-gold text-xs font-bold text-black">i</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-heading">Navigation tip</p>
        <p className="mt-0.5 text-xs leading-5 text-brand-ink/70 sm:text-sm">
          {isMember ? "Use the bottom tabs on your phone. On wider screens, use the sidebar to move between pages." : "Use the sidebar to move between sections. On phones, tap the menu button to open navigation; on tablets and desktop, you can collapse or expand the sidebar."}
        </p>
      </div>
    </aside>
  );
}
