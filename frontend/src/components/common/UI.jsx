import React from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

// ── Modal ─────────────────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, size = 'md' }) {
  if (!open) return null;
  const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', full: 'max-w-6xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative w-full ${sizes[size]} bg-white rounded-2xl shadow-2xl animate-slide-in max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <h3 className="text-base font-semibold text-gray-800">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 py-4">{children}</div>
      </div>
    </div>
  );
}

// ── Page Header ───────────────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 className="text-xl font-display font-bold text-gray-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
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
    <div className="flex items-center justify-center py-16">
      <Spinner />
    </div>
  );
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="min-w-full">
        <thead>
          <tr>
            {columns.map(col => (
              <th key={col.key} className="table-head" style={col.width ? { width: col.width } : {}}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr><td colSpan={columns.length} className="text-center py-12 text-sm text-gray-400">{emptyText}</td></tr>
          ) : data.map((row, i) => (
            <tr key={row._id || i} className="hover:bg-slate-50/50 transition-colors">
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
      <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
        <Icon size={24} className="text-primary-500" />
      </div>
      <h3 className="text-base font-semibold text-gray-700 mb-1">{title}</h3>
      {subtitle && <p className="text-sm text-gray-400 mb-4">{subtitle}</p>}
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
  return (
    <div>
      <label className="label">{label}{required && <span className="text-rose-500 ml-0.5">*</span>}</label>
      {children}
      {error && <p className="text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  );
}

// ── Select ────────────────────────────────────────────────────────────────────
export function Select({ options, value, onChange, placeholder = 'Select...', className = '' }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={`input ${className}`}>
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
