import type {
  HTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";

/**
 * Shared table shell — financial records, member lists, and audit
 * logs all need this shape (rows of data, a header row, no per-page
 * styling decisions to remake each time). Deliberately plain: no
 * built-in sorting/pagination/selection, since none of the screens
 * that need those exist yet — add that behavior at the call site (or
 * promote it here once a second screen needs the same behavior,
 * rather than guessing at a shape now).
 */
export function Table({
  borderless = false,
  className = "",
  ...props
}: HTMLAttributes<HTMLTableElement> & { borderless?: boolean }) {
  return (
    <div className={`table-sticky-first min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl ${borderless ? "bg-surface-card" : "border border-brand-line bg-surface-card"}`}>
      <table
        className={`w-full max-w-none border-collapse text-left text-sm ${className}`}
        {...props}
      />
    </div>
  );
}

export function TableHead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead
      className="border-b-2 border-table-head-rule bg-table-head"
      {...props}
    />;
}

export function TableBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="divide-y divide-brand-line" {...props} />;
}

export function TableRow({
  className = "",
  ...props
}: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={`hover:bg-brand-line/10 ${className}`} {...props} />;
}

export function TableHeaderCell({
  className = "",
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={`px-4 py-3 align-top text-xs font-bold uppercase tracking-wide text-table-head-ink ${className}`}
      {...props}
    />
  );
}

export function TableCell({
  className = "",
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={`px-4 py-3 align-top break-words text-brand-ink ${className}`} {...props} />;
}
