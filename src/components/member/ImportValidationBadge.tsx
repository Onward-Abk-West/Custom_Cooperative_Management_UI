"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { importFieldLabel } from "@/lib/import-row-validation";

export function ImportValidationBadge({ rowNumber, label, issues, bad = false }: {
  rowNumber: number; label: string; issues: { field: string; message: string }[]; bad?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [anchor, setAnchor] = useState<{ top: number; left: number; above: boolean; height: number } | null>(null);
  function cancelClose() { if (closeTimer.current) clearTimeout(closeTimer.current); closeTimer.current = null; }
  function show() {
    cancelClose();
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const above = window.innerHeight - rect.bottom < 220 && rect.top > 220;
    setAnchor({ top: above ? rect.top - 8 : rect.bottom + 8, left: Math.max(16, Math.min(rect.left, window.innerWidth - Math.min(352, window.innerWidth - 32) - 16)), above, height: Math.max(100, Math.min(360, above ? rect.top - 24 : window.innerHeight - rect.bottom - 24)) });
  }
  function scheduleClose() { cancelClose(); closeTimer.current = setTimeout(() => setAnchor(null), 150); }
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    if (!anchor) return;
    function dismiss(event: Event) {
      if (event.type === "keydown" && (event as KeyboardEvent).key !== "Escape") return;
      if (event.type === "pointerdown" && (button.current?.contains(event.target as Node) || popup.current?.contains(event.target as Node))) return;
      if (event.type === "scroll" && popup.current?.contains(event.target as Node)) return;
      setAnchor(null);
    }
    window.addEventListener("scroll", dismiss, true); window.addEventListener("resize", dismiss);
    document.addEventListener("keydown", dismiss); document.addEventListener("pointerdown", dismiss);
    return () => { window.removeEventListener("scroll", dismiss, true); window.removeEventListener("resize", dismiss); document.removeEventListener("keydown", dismiss); document.removeEventListener("pointerdown", dismiss); };
  }, [anchor]);
  return <>
    <button ref={button} type="button" aria-label={`${label} for row ${rowNumber}. Show details`} aria-describedby={anchor ? id : undefined} onMouseEnter={show} onMouseLeave={scheduleClose} onFocus={show} onBlur={scheduleClose} onClick={show} className={`cursor-help rounded-full px-2.5 py-1 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-gold ${bad ? "bg-status-bad/10 text-status-bad" : "bg-brand-gold/15 text-brand-gold-dark"}`}>{label}</button>
    {anchor && createPortal(<div ref={popup} id={id} role="tooltip" onMouseEnter={cancelClose} onMouseLeave={scheduleClose} style={{ position: "fixed", top: anchor.top, left: anchor.left, transform: anchor.above ? "translateY(-100%)" : undefined, maxHeight: anchor.height }} className="z-[100] w-88 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-brand-line bg-brand-cream p-4 text-sm text-brand-ink shadow-xl">
      <p className="mb-2 font-heading font-bold text-heading">Row {rowNumber}: {label}</p><ul className="space-y-2">{issues.map((issue, index) => <li key={index} className="break-words whitespace-normal"><span className="font-semibold">{importFieldLabel(issue.field)}:</span> {issue.message}</li>)}</ul>
    </div>, document.body)}
  </>;
}
