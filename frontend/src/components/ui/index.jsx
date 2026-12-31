import { CircleAlert, Inbox, LoaderCircle, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDialog } from '@/lib/hooks';

const cx = (...c) => c.filter(Boolean).join(' ');

const BUTTON = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover', secondary: 'border border-field bg-surface text-text hover:bg-sunken',
  ghost: 'text-primary hover:bg-primary-soft', danger: 'border border-bad bg-surface text-bad hover:bg-bad-soft',
};
export function Button({ variant = 'primary', size = 'md', busy, icon: Icon, to, href, children, className, disabled, type = 'button', onClick, ...rest }) {
  const classes = cx(`ui-btn ui-btn-${variant} inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors disabled:opacity-55 aria-disabled:opacity-55`,
    size === 'sm' ? 'min-h-9 px-3 text-sm' : 'min-h-[var(--control-h,2.75rem)] px-4 text-base', BUTTON[variant], className);
  const content = <>{busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4 shrink-0" aria-hidden />}{children}</>;
  if (to) return <Link to={to} onClick={onClick} className={classes} {...rest}>{content}</Link>;
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={classes} {...rest}>{content}</a>;
  // A disabled button loses the keyboard focus, so a busy one only ignores presses. This also stops Enter in a form from sending it twice.
  return <button type={type} disabled={disabled} className={classes} {...rest} onClick={busy ? (e) => e.preventDefault() : onClick} aria-busy={busy ? true : undefined} aria-disabled={busy ? true : rest['aria-disabled']}>{content}</button>;
}
export const IconButton = ({ label, icon: Icon, className, ...rest }) => (
  <button type="button" aria-label={label} title={label} className={cx('ui-icon-btn grid size-11 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-text', className)} {...rest}><Icon className="size-5" aria-hidden /></button>
);
export const TextLink = ({ className, ...p }) => <Link className={cx('font-semibold text-primary underline-offset-4 hover:underline', className)} {...p} />;

const control = 'ui-input w-full rounded-md border border-field bg-surface px-3 text-base text-text placeholder:text-muted/80 disabled:bg-sunken disabled:text-muted aria-invalid:border-bad';
/** Label, control, hint and error as one unit. as: input | select | textarea */
export function Field({ label, error, hint, as = 'input', options, placeholder, className, optional, ref, ...rest }) {
  const id = useId();
  const message = error?.message ?? error;
  const props = { id, ref, 'aria-invalid': message ? true : undefined, 'aria-describedby': message || hint ? `${id}-help` : undefined, ...rest };
  return (
    <div className={className}>
      <label htmlFor={id} className="ui-label mb-1.5 block text-sm font-semibold">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {as === 'select' ? (
        <select {...props} className={cx(control, 'h-[var(--control-h,2.75rem)]')}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      ) : as === 'textarea' ? <textarea rows={4} placeholder={placeholder} {...props} className={cx(control, 'py-2.5')} /> : <input placeholder={placeholder} {...props} className={cx(control, rest.type === 'color' ? 'h-[var(--control-h,2.75rem)] p-1' : 'h-[var(--control-h,2.75rem)]')} />}
      {(message || hint) && <p id={`${id}-help`} className={cx('mt-1.5 text-sm', message ? 'text-bad' : 'text-muted')}>{message || hint}</p>}
    </div>
  );
}
export function Checkbox({ label, hint, className, ref, ...rest }) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-start gap-3 py-2', className)}>
      <input type="checkbox" ref={ref} className="mt-1 size-4 shrink-0 accent-primary" {...rest} />
      <span>{label}{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
    </label>
  );
}
export const FormError = ({ error }) => (error ? <p role="alert" className="flex gap-2 rounded-md bg-bad-soft p-3 text-sm text-bad"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{error.message}</p> : null);

const TONE = { neutral: 'bg-sunken text-text', info: 'bg-primary-soft text-primary', good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad' };
export const Badge = ({ tone = 'neutral', children }) => <span className={cx('ui-badge inline-flex items-center rounded px-2 py-0.5 text-sm font-semibold whitespace-nowrap', TONE[tone])}>{children}</span>;
export const Status = ({ of, value }) => { const s = of[String(value)]; return <Badge tone={s?.tone}>{s?.label ?? String(value)}</Badge>; };

/** icon: drawn before the title in the looks that have icon tiles. */
export const Card = ({ title, icon: Icon, action, children, className, flush }) => (
  <section className={cx('ui-card min-w-0 rounded-lg border border-line bg-surface', className)}>
    {title && <header className="flex flex-wrap items-center justify-between gap-2 px-[var(--pad-card,1.25rem)] pt-4 pb-1"><h2 className="ui-card-title text-lg font-semibold">{Icon && <span aria-hidden className="ui-card-icon hidden"><Icon /></span>}{title}</h2>{action}</header>}
    <div className={flush ? 'pt-2' : 'p-[var(--pad-card,1.25rem)]'}>{children}</div>
  </section>
);
export const PageHeader = ({ title, text, back, children }) => (
  <header className="ui-page-header mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">{back && <TextLink to={back.to} className="text-sm">← {back.label}</TextLink>}<h1 className="ui-page-title text-2xl font-semibold break-words">{title}</h1>{text && <p className="ui-page-text mt-1 max-w-2xl text-muted">{text}</p>}</div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </header>
);
/** icon: shown in the corner in the looks that draw figures as separate cards. */
export const Stat = ({ label, value, note, to, icon: Icon }) => {
  const body = (
    <><p className="ui-stat-label text-sm text-muted">{label}</p><p className="ui-stat-value mt-1 text-2xl font-semibold tabular-nums" style={{ '--len': String(value).length }}>{value}</p>{note && <p className="ui-stat-note mt-1 text-sm text-muted">{note}</p>}
      {Icon && <span aria-hidden className="ui-stat-icon hidden"><Icon /></span>}</>
  );
  const c = 'ui-stat block bg-surface p-4';
  return to ? <Link to={to} className={cx(c, 'hover:bg-primary-soft')}>{body}</Link> : <div className={c}>{body}</div>;
};
/** Tiles share hairline borders so a row of figures reads as one strip. */
export const StatStrip = ({ children, className = 'grid-cols-2 lg:grid-cols-4' }) => <div className="ui-stats"><div className={cx('ui-stat-strip mb-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line', className)}>{children}</div></div>;
export const Details = ({ items }) => (
  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{items.filter(Boolean).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{k}</dt><dd className="break-words">{v || '–'}</dd></div>)}</dl>
);
export const Progress = ({ value, label }) => (
  <div><div className="mb-1 flex justify-between text-sm"><span className="text-muted">{label}</span><span className="font-semibold tabular-nums">{value}%</span></div>
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-primary" style={{ width: `${value}%` }} /></div></div>
);

export const Skeleton = ({ className }) => <div aria-hidden className={cx('animate-pulse rounded bg-sunken', className)} />;
export const Empty = ({ title, text, children }) => (
  <div className="ui-state px-5 py-12 text-center"><Inbox className="ui-state-icon mx-auto mb-3 size-8 text-muted" aria-hidden /><p className="font-semibold">{title}</p>{text && <p className="mx-auto mt-1 max-w-md text-muted">{text}</p>}{children && <div className="mt-4 flex justify-center gap-2">{children}</div>}</div>
);
/** Asking again only helps when the answer can change, so a refusal or a missing record has no retry button. */
export const ErrorState = ({ error, retry }) => {
  const [title, text] = error.code === 'FORBIDDEN' ? ['You do not have access to this', 'Ask an administrator if you need it.'] : error.status === 404 ? [error.message, 'It may have been deleted, or the address may be wrong.'] : ['This could not be loaded', error.message];
  return <div role="alert" className="ui-state px-5 py-12 text-center"><CircleAlert className="ui-state-icon mx-auto mb-3 size-8 text-bad" aria-hidden /><p className="font-semibold">{title}</p><p className="mx-auto mt-1 max-w-md text-muted">{text}</p>{retry && error.code !== 'FORBIDDEN' && error.status !== 404 && <Button variant="secondary" className="mt-4" onClick={retry}>Try again</Button>}</div>;
};
/** Shows loading or error until data is present, then renders children(data). */
export function Loaded({ query, children, rows = 4 }) {
  if (query.data) return children(query.data);
  if (query.error) return <ErrorState error={query.error} retry={query.reload} />;
  return <div role="status" aria-label="Loading" className="space-y-4">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>;
}

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  const id = useId();
  useDialog(ref, onClose);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={cx('ui-dialog m-auto max-h-[90dvh] w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-line bg-surface p-0 text-text shadow-xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface py-2 pr-2 pl-5"><h2 id={id} className="ui-dialog-title text-lg font-semibold">{title}</h2><IconButton label="Close" icon={X} onClick={onClose} /></header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
/** Confirmation with an optional required reason. onConfirm returns true when done. */
export function Confirm({ title, text, action, danger, reasonLabel, onConfirm, onClose, busy }) {
  const [reason, setReason] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); if (await onConfirm(reason.trim())) onClose(); }}>
        <p className="text-muted">{text}</p>
        {reasonLabel && <Field label={reasonLabel} as="textarea" rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)} className="mt-4" />}
        <div className="mt-6 flex flex-wrap justify-end gap-2"><Button variant="secondary" onClick={onClose}>Keep as is</Button><Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy} disabled={reasonLabel && !reason.trim()}>{action}</Button></div>
      </form>
    </Modal>
  );
}
export const Tabs = ({ tabs, value, onChange, label }) => (
  <div role="group" aria-label={label} className="ui-tabs mb-6 flex gap-1 overflow-x-auto border-b border-line">
    {tabs.map((t) => <button key={t.value} type="button" aria-pressed={t.value === value} onClick={() => onChange(t.value)} className={cx('ui-tab min-h-11 border-b-2 px-4 font-semibold whitespace-nowrap', t.value === value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text')}>{t.label}</button>)}
  </div>
);

export const Two = ({ a, b, to }) => <div className="min-w-36"><div className="font-semibold">{to ? <TextLink to={to}>{a}</TextLink> : a}</div>{b && <div className="text-sm text-muted">{b}</div>}</div>;
