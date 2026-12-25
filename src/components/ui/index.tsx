import { createPortal } from 'react-dom';
import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import { IntegerInput } from './IntegerInput';
import { groupInteger, isIntegerField } from '@/domain/integerText';
import { takeInvalid } from './fieldMessage';
import { ModalLeave } from './modalLeave';
import { ModalUpdateNotice } from '@/features/updates/ModalUpdateNotice';
import { X, AlertCircle, Inbox } from 'lucide-react';
import { clsx } from 'clsx';

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
    size?: 'sm' | 'md' | 'lg';
  }
> = ({ variant = 'primary', size = 'md', className, type = 'button', ...props }) => {
  const variants = {
    primary: 'bg-forest text-on-brand hover:bg-forest-hover border border-transparent',
    secondary: 'bg-forest-surface text-forest hover:bg-forest-soft/60 border border-forest-soft/60',
    outline: 'bg-surface text-ink hover:bg-canvas border border-line',
    danger: 'bg-status-danger text-white hover:bg-red-700 border border-transparent',
    ghost: 'bg-transparent text-ink-secondary hover:bg-canvas border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[44px] sm:min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[48px] sm:min-h-[40px]',
    lg: 'px-5 py-2.5 text-sm min-h-[48px]',
  };
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-input font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md';
}> = ({ children, className, padding = 'md' }) => (
  <div
    className={clsx(
      'bg-surface border border-line rounded-card shadow-card',
      padding === 'sm' && 'p-3 sm:p-4',
      padding === 'md' && 'p-4 sm:p-5',
      className
    )}
  >
    {children}
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  onClick?: () => void;
  icon?: React.ReactNode;
  /** Kartu yang menyaring daftar di bawahnya. Tekan lagi untuk menampilkan semua. */
  active?: boolean;
}> = ({ label, value, sublabel, tone = 'default', onClick, icon, active }) => {
  const toneBorder = {
    default: 'border-line',
    success: 'border-l-4 border-l-status-success border-line',
    warning: 'border-l-4 border-l-status-warning border-line',
    danger: 'border-l-4 border-l-status-danger border-line',
    info: 'border-l-4 border-l-status-info border-line',
  };
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      className={clsx(
        'w-full text-left bg-surface border rounded-card shadow-card p-3 sm:p-4 transition-colors',
        toneBorder[tone],
        active && 'ring-2 ring-forest',
        onClick && 'hover:bg-forest-surface/40 cursor-pointer'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary leading-snug">{label}</span>
        {icon && <span className="text-forest-secondary shrink-0">{icon}</span>}
      </div>
      <div className={clsx('mt-2 font-semibold text-ink tabular-nums leading-tight sm:text-[26px]', value.length > 11 ? 'text-[17px]' : 'text-[20px]', value.length > 11 && 'whitespace-nowrap')}>
        {value}
      </div>
      {sublabel && (
        <div className="mt-1 text-xs text-ink-muted leading-snug">{sublabel}</div>
      )}
    </Wrapper>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'forest' | 'purple';
  className?: string;
}> = ({ children, tone = 'neutral', className }) => {
  const tones = {
    neutral: 'bg-canvas text-ink-secondary border-line',
    success: 'bg-teal-50 text-status-success border-teal-200',
    warning: 'bg-amber-50 text-status-warning border-amber-200',
    danger: 'bg-red-50 text-status-danger border-red-200',
    info: 'bg-blue-50 text-status-info border-blue-200',
    forest: 'bg-forest-surface text-forest border-forest-soft',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
};

const FIELD_HINTS: Array<[RegExp,string]> = [
  [/tanggal/i,'Isi tanggal kejadian yang sebenarnya.'],
  [/jam|waktu/i,'Gunakan waktu WIB (24 jam).'],
  [/nama item|nama barang/i,'Gunakan nama sesuai stok atau nota.'],
  [/nama pelanggan/i,'Nama orang atau organisasi pembeli.'],
  [/nominal|harga|biaya/i,'Contoh: 30.000'],
  [/berat|\(kg\)/i,'Contoh: 2,5'],
  [/jumlah|kuantitas/i,'Isi jumlahnya'],
  [/catatan|keterangan|deskripsi/i,'Tuliskan informasi tambahan yang membantu tim.'],
  [/area|meja/i,'Tulis kode sesuai denah kebun, misalnya A1.'],
  [/penanggung jawab|ditugaskan|pic/i,'Tulis nama yang menangani.'],
  [/kategori/i,'Tulis kelompoknya, misalnya sayuran daun.'],
  [/pemasok/i,'Tulis nama toko atau orangnya.'],
  [/pelanggan/i,'Tulis nama pembeli.'],
  [/komoditas|varietas/i,'Contoh: Selada Keriting Hijau'],
];
const fieldHint=(label?:string)=>label?FIELD_HINTS.find(([rx])=>rx.test(label))?.[1]:undefined;

type AnyField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** Pesan penolakan tampil di bawah isian, lalu hilang begitu nilainya berubah. */
function useRejected<T extends AnyField>(value: unknown, onInvalid?: React.FormEventHandler<T>, onChange?: React.ChangeEventHandler<T>) {
  const [message, setMessage] = useState('');
  useEffect(() => setMessage(''), [value]);
  return { message, handlers: {
    'data-pf-field': '',
    onInvalid: (e: React.FormEvent<T>) => { e.preventDefault(); setMessage(takeInvalid(e.currentTarget)); onInvalid?.(e); },
    onChange: (e: React.ChangeEvent<T>) => { setMessage(''); onChange?.(e); },
  } };
}
/** Bilangan negatif atau di atas batas langsung diberi tahu saat diketik, tidak menunggu tombol simpan. */
const typedOutside = (value: unknown, min: unknown, max: unknown) => {
  const raw = String(value ?? ''), n = Number(raw);
  if (!raw || !Number.isFinite(n)) return '';
  if (raw.startsWith('-') && min !== undefined && n < Number(min)) return Number(min) > 0 ? 'Jumlah harus lebih dari 0.' : 'Tidak boleh kurang dari ' + groupInteger(String(min)) + '.';
  return max !== undefined && max !== '' && n > Number(max) ? 'Nilai paling besar ' + groupInteger(String(max)) + '.' : '';
};

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string }
>(({ label, error, hint, className, id, ...props }, ref) => {
  const autoId = useId(), inputId = id || autoId;
  const rejected = useRejected(props.value, props.onInvalid, props.onChange);
  const Field = isIntegerField(props.type, props.step) && props.value !== undefined ? IntegerInput : 'input';
  const shownError = error || (Field === IntegerInput ? typedOutside(props.value, props.min, props.max) : '') || rejected.message;
  return (
    <div className="w-full min-w-0">
      {label && (
        <label htmlFor={inputId} className={clsx('block text-[13px] font-medium text-ink mb-1', props.required && 'pf-required')}>
          {label}
        </label>
      )}
      <Field
        ref={ref}
        id={inputId}
        placeholder={props.placeholder ?? (props.type === undefined || ["text","number","search"].includes(props.type) ? fieldHint(label) : undefined)}
        className={clsx(
          'w-full min-w-0 max-w-full rounded-input border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted min-h-[42px] sm:min-h-[38px] focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest',
          shownError ? 'border-status-danger' : 'border-line',
          className
        )}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? inputId + '-error' : undefined}
        {...props}
        {...rejected.handlers}
      />
      {hint && <p className="mt-1 text-xs text-ink-muted leading-snug">{hint}</p>}
      {shownError && <p id={inputId + '-error'} role="alert" className="mt-1 text-xs text-status-danger">{shownError}</p>}
    </div>
  );
});
Input.displayName = 'Input';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    label?: string;
    error?: string;
    hint?: string;
    options?: Array<{ value: string; label: string }>;
  }
>(({ label, error, hint, options, children, className, id, ...props }, ref) => {
  const autoId = useId(), selectId = id || autoId;
  const rejected = useRejected(props.value, props.onInvalid, props.onChange);
  const shownError = error || rejected.message;
  return (
    <div className="w-full min-w-0">
      {label && (
        <label htmlFor={selectId} className={clsx('block text-[13px] font-medium text-ink mb-1', props.required && 'pf-required')}>
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        className={clsx(
          'w-full min-w-0 max-w-full rounded-input border bg-surface px-3 py-2 text-sm text-ink min-h-[42px] sm:min-h-[38px] focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest',
          shownError ? 'border-status-danger' : 'border-line',
          className
        )}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? selectId + '-error' : undefined}
        {...props}
        {...rejected.handlers}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
      {hint && <p className="mt-1 text-xs text-ink-muted leading-snug">{hint}</p>}
      {shownError && <p id={selectId + '-error'} role="alert" className="mt-1 text-xs text-status-danger">{shownError}</p>}
    </div>
  );
});
Select.displayName = 'Select';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; hint?: string }
>(({ label, error, hint, className, id, ...props }, ref) => {
  const autoId = useId(), inputId = id || autoId;
  const rejected = useRejected(props.value, props.onInvalid, props.onChange);
  const shownError = error || rejected.message;
  return (
    <div className="w-full min-w-0">
      {label && (
        <label htmlFor={inputId} className={clsx('block text-[13px] font-medium text-ink mb-1', props.required && 'pf-required')}>
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={inputId}
        rows={3}
        className={clsx(
          'w-full min-w-0 max-w-full rounded-input border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest',
          shownError ? 'border-status-danger' : 'border-line',
          className
        )}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? inputId + '-error' : undefined}
        {...props}
        {...rejected.handlers}
      />
      {hint && <p className="mt-1 text-xs text-ink-muted leading-snug">{hint}</p>}
      {shownError && <p id={inputId + '-error'} role="alert" className="mt-1 text-xs text-status-danger">{shownError}</p>}
    </div>
  );
});
Textarea.displayName = 'Textarea';

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
  /** Bila nilainya berubah, isian dianggap sudah tersimpan sehingga menutup tidak bertanya lagi. */
  savedKey?: string;
};
const openModals: string[] = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export const Modal: React.FC<ModalProps> = ({ open, ...props }) => (open ? <ModalPanel {...props} /> : null);

const ModalPanel: React.FC<Omit<ModalProps, 'open'>> = ({ onClose, title, children, maxWidth = 'lg', savedKey }) => {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const edited = useRef(false);
  const [asking, setAsking] = useState(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  // Isian yang sudah diubah tidak boleh hilang hanya karena klik di luar atau Esc.
  const after = useRef<(() => void) | undefined>(undefined);
  const leave = (then?: () => void) => { after.current = then; if (edited.current) setAsking(true); else (then ?? close.current)(); };
  useEffect(() => { edited.current = false; setAsking(false); }, [savedKey]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    openModals.push(id);
    if (!panel.current?.contains(before)) panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (openModals[openModals.length - 1] !== id || e.defaultPrevented) return;
      if (e.key === 'Escape') { e.preventDefault(); after.current = undefined; if (edited.current) setAsking(true); else close.current(); }
      if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const first = items[0], last = items[items.length - 1], now = document.activeElement;
        if (!first) return;
        if (e.shiftKey && (now === first || now === panel.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(id), 1);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [id]);
  const widths = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };
  // Dipasang di body: header dan kartu yang memakai efek blur akan menggeser elemen fixed di dalamnya.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        onChange={() => { edited.current = true; }}
        className={clsx(
          'w-full min-w-0 bg-surface border border-line rounded-t-2xl sm:rounded-card shadow-xl max-h-[92dvh] flex flex-col overflow-hidden outline-none',
          widths[maxWidth]
        )}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line shrink-0">
          <h2 className="text-base sm:text-lg font-semibold text-ink">{title}</h2>
          <button
            type="button"
            onClick={() => leave()}
            className="p-2 rounded-input text-ink-muted hover:bg-canvas hover:text-ink"
            aria-label="Tutup dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <ModalUpdateNotice />
        {asking && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-line bg-canvas text-sm shrink-0">
            <span>Isian belum disimpan. Tutup tanpa menyimpan?</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setAsking(false)}>Lanjut mengisi</Button>
              <Button size="sm" variant="danger" onClick={() => (after.current ?? close.current)()}>Buang isian</Button>
            </span>
          </div>
        )}
        <div className="pf-modal-body min-w-0 min-h-0 p-4 sm:p-5 overflow-y-auto overflow-x-hidden pb-safe"><ModalLeave.Provider value={leave}>{children}</ModalLeave.Provider></div>
      </div>
    </div>,
    document.body
  );
};

/** Tombol Batal atau Tutup di dalam pop-up. Bertanya dulu bila ada isian yang belum disimpan. */
export const CancelButton: React.FC<Omit<React.ComponentProps<typeof Button>, 'type' | 'onClick'> & { onClick: () => void }> = ({ onClick, variant = 'outline', ...props }) => {
  const leave = useContext(ModalLeave);
  return <Button {...props} variant={variant} onClick={() => (leave ? leave(onClick) : onClick())} />;
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="pf-page-heading flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
    <div>
      <h1 className="text-[22px] sm:text-[26px] font-semibold text-ink leading-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-ink-secondary">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-4">
    <div className="w-12 h-12 rounded-full bg-forest-surface text-forest flex items-center justify-center mb-3">
      <Inbox className="w-6 h-6" />
    </div>
    <h3 className="text-base font-semibold text-ink">{title}</h3>
    <p className="mt-1 text-sm text-ink-secondary max-w-md">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; className?: string }> = ({
  message,
  className,
}) => (
  <div
    role="alert"
    className={clsx(
      'flex items-start gap-2.5 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-status-danger',
      className
    )}
  >
    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
    <span>{message}</span>
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Memuat data...' }) => (
  <div className="flex items-center justify-center py-16 text-sm text-ink-secondary gap-3">
    <div className="w-5 h-5 border-2 border-forest-soft border-t-forest rounded-full animate-spin" />
    <span>{label}</span>
  </div>
);

export const AccessDenied: React.FC<{ moduleName: string }> = ({ moduleName }) => (
  <Card className="max-w-lg mx-auto my-10 text-center">
    <div className="w-12 h-12 rounded-full bg-amber-50 text-status-warning flex items-center justify-center mx-auto mb-3">
      <AlertCircle className="w-6 h-6" />
    </div>
    <h2 className="text-lg font-semibold text-ink">Akses Dibatasi</h2>
    <p className="mt-1.5 text-sm text-ink-secondary">
      Peran aktif Anda tidak memiliki izin untuk membuka modul <strong>{moduleName}</strong>.
      Hubungi Pemilik kebun untuk pengaturan hak akses.
    </p>
  </Card>
);
