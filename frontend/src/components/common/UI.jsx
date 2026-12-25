import React, { cloneElement, isValidElement, useId, useLayoutEffect, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import { X, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';

// ── Modal ─────────────────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, size = 'md' }) {
  const dialog = useRef(null);
  const titleId = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);
  if (!open) return null;
  const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-6xl' };
  return (
    <dialog ref={dialog} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className={`fixed inset-0 m-auto w-[calc(100%-2rem)] ${sizes[size]} bg-transparent p-0 backdrop:bg-black/40 backdrop:backdrop-blur-sm`}>
      <div className="workspace-dialog relative max-h-[90vh] flex flex-col">
        <div className="workspace-dialog-heading">
          <h3 id={titleId}>{title}</h3>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="toolbar-control">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 py-4">{children}</div>
      </div>
    </dialog>
  );
}

// ── Page Header ───────────────────────────────────────────────────────────────
export function WorkspaceArtwork({ icon: Icon }) {
  return (
    <div className="workspace-art" aria-hidden="true">
      <span className="workspace-art-plane" />
      <span className="workspace-art-rear" />
      <span className="workspace-art-front">{Icon && <Icon size={32} />}</span>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  const { pageIcon: Icon } = useOutletContext() ?? {};
  return (
    <header className="workspace-heading">
      <div className="workspace-heading-copy">
        <h1>{title}</h1>
        {subtitle && <p className="workspace-heading-detail">{subtitle}</p>}
        {actions && <div className="workspace-heading-actions">{actions}</div>}
      </div>
      <WorkspaceArtwork icon={Icon} />
    </header>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────────
export function StatCard({ label, value, icon: Icon, color = 'purple', sub, trend }) {
  const colors = {
    purple: 'bg-slate-100 text-slate-600',
    green: 'bg-green-100 text-green-600',
    teal: 'bg-teal-100 text-teal-900',
    rose: 'bg-rose-100 text-rose-600',
    blue: 'bg-blue-100 text-blue-600',
    orange: 'bg-orange-100 text-orange-600',
    yellow: 'bg-yellow-100 text-yellow-600',
  };
  return (
    <div className="stat-card">
      <div className={`stat-icon ${colors[color]}`}>
        <Icon size={17} aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="mb-1 text-xs font-medium text-slate-600">{label}</p>
        <p className="text-lg font-bold leading-none tracking-tight tabular-nums text-slate-900 [overflow-wrap:anywhere] sm:text-2xl">{value ?? 'Unavailable'}</p>
        {sub && <p className="mt-1 text-xs text-slate-600">{sub}</p>}
      </div>
    </div>
  );
}

// ── Table ─────────────────────────────────────────────────────────────────────
export function Table({ columns, data, loading, emptyText = 'No data found' }) {
  if (loading) return (
    <div className="space-y-3 px-1 py-3" role="status">
      <span className="sr-only">Loading records</span>
      {[70, 88, 77].map(width => (
        <div key={width} aria-hidden="true" className="workspace-skeleton h-7 rounded-md" style={{ width: `${width}%` }} />
      ))}
    </div>
  );
  if (!data.length) return (
    <div className="workspace-empty-row" role="status">
      <span className="workspace-empty-symbol"><Inbox size={20} aria-hidden="true" /></span>
      {emptyText}
    </div>
  );
  return (
    <div className="workspace-table -mx-1 overflow-x-auto rounded-xl">
      <table className="min-w-full">
        <thead>
          <tr>
            {columns.map(col => (
              <th scope="col" key={col.key} className="table-head" style={col.width ? { width: col.width } : {}}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={row._id || i} className="workspace-table-row">
              {columns.map(col => (
                <td key={col.key} className="table-cell">
                  {col.render ? col.render(row[col.key], row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Spinner ───────────────────────────────────────────────────────────────────
export function Spinner({ size = 'md' }) {
  const s = size === 'sm' ? 'w-5 h-5' : 'w-8 h-8';
  return (
    <div className={`${s} rounded-full border-4 border-slate-200 border-t-primary-600 animate-spin`} />
  );
}

// ── Pagination ────────────────────────────────────────────────────────────────
export function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-2 justify-center mt-4">
      <button disabled={page <= 1} onClick={() => onChange(page - 1)}
        className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 disabled:opacity-40 hover:border-primary-300 hover:text-primary-600 transition-colors">
        <ChevronLeft size={15} />
      </button>
      <span className="text-sm text-gray-600">Page <strong>{page}</strong> of <strong>{pages}</strong></span>
      <button disabled={page >= pages} onClick={() => onChange(page + 1)}
        className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 disabled:opacity-40 hover:border-primary-300 hover:text-primary-600 transition-colors">
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

// ── Status Badge ──────────────────────────────────────────────────────────────
export function StatusBadge({ status }) {
  const map = {
    active: 'badge-green', available: 'badge-green', present: 'badge-green',
    approved: 'badge-green', paid: 'badge-green', resolved: 'badge-green',
    open: 'badge-blue', pending: 'badge-yellow', in_progress: 'badge-blue',
    unpaid: 'badge-yellow', partial: 'badge-yellow', waitlisted: 'badge-yellow',
    absent: 'badge-red', rejected: 'badge-red', overdue: 'badge-red', full: 'badge-red',
    critical: 'badge-red', warning: 'badge-yellow', info: 'badge-blue',
    maintenance: 'badge-gray', closed: 'badge-gray', inactive: 'badge-gray',
  };
  return (
    <span className={`badge ${map[status] || 'badge-gray'}`}>
      {status?.replace(/_/g, ' ')}
    </span>
  );
}

// ── Empty State ───────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="workspace-empty-symbol mb-4">
        <Icon size={24} aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-gray-700 mb-1">{title}</h3>
      {subtitle && <p className="text-sm text-slate-600 mb-4">{subtitle}</p>}
      {action}
    </div>
  );
}

// ── Confirm Dialog ────────────────────────────────────────────────────────────
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = false }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm text-gray-600 mb-6">{message}</p>
      <div className="flex gap-3 justify-end">
        <button onClick={onClose} className="btn-secondary">Cancel</button>
        <button onClick={onConfirm} className={danger ? 'btn-danger' : 'btn-primary'}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

// ── Form Field ────────────────────────────────────────────────────────────────
export function FormField({ label, required, children, error }) {
  const id = useId();
  const isControl = isValidElement(children) && ['input', 'select', 'textarea', Select].includes(children.type);
  const controlId = isControl ? children.props.id ?? id : undefined;
  const describedBy = isControl ? [children.props['aria-describedby'], error && id + '-error'].filter(Boolean).join(' ') : undefined;
  const control = isControl ? cloneElement(children, {
    id: controlId,
    'aria-describedby': describedBy || undefined,
    'aria-invalid': error ? true : children.props['aria-invalid'],
  }) : children;
  return (
    <div>
      <label className="label" htmlFor={controlId}>{label}{required && <span className="text-rose-700 ml-0.5">*</span>}</label>
      {control}
      {error && <p id={id + '-error'} className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
}

// ── Select ────────────────────────────────────────────────────────────────────
export function Select({ options, value, onChange, placeholder = 'Select...', className = '', ...attributes }) {
  return (
    <select {...attributes} value={value} onChange={e => onChange(e.target.value)} className={`input ${className}`}>
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
