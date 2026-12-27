/** Buttons and form fields. Every field commits one undoable step and explains itself by its label. */
import {
  type ButtonHTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, forwardRef, useEffect, useId, useLayoutEffect, useRef, useState,
} from 'react';
import { clamp } from '@/core/geometry/vec';
import { formatLength, parseLength, parseNumber, toUnit, trimNumber } from '@/core/units';
import { useDoc } from '../state/store';
import { Icon, type IconName } from './Icon';

// ── Buttons ───────────────────────────────────────────────────────────────

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'plain' | 'primary' | 'go' | 'quiet' | 'danger';
  icon?: IconName;
  small?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ tone = 'plain', icon, small, className = '', children, ...rest }, ref) {
  return (
    <button ref={ref} type="button" className={`btn btn-${tone}${small ? ' btn-small' : ''} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={small ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Read out, and shown when the pointer rests on the button. */
  label: string;
  keys?: string;
  pressed?: boolean;
  tip?: 'below' | 'above' | 'right' | 'left';
  size?: number;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, keys, pressed, tip = 'below', size, className = '', ...rest }, ref,
) {
  return (
    <button
      ref={ref} type="button" className={`icon-btn ${className}`} aria-label={label} aria-pressed={pressed} data-tip={keys ? `${label}  ${keys}` : label} data-tip-side={tip} {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
});

// ── Fields ────────────────────────────────────────────────────────────────

export function Field({ label, hint, wide, children, htmlFor, onScrub }: {
  label: string; hint?: string; wide?: boolean; children: ReactNode; htmlFor?: string; onScrub?: (event: PointerEvent<HTMLLabelElement>) => void;
}) {
  return (
    <div className={`field${wide ? ' field-wide' : ''}`}>
      <label htmlFor={htmlFor} title={hint} className={onScrub ? 'scrub' : undefined} onPointerDown={onScrub}>{label}</label>
      {children}
    </div>
  );
}

export type NumberKind = 'length' | 'angle' | 'percent' | 'count' | 'plain';

interface NumberFieldProps {
  label: string;
  /** Null when the selected things differ. */
  value: number | null;
  onChange: (value: number) => void;
  kind?: NumberKind;
  /** Shown behind the number when it is not a length. */
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  name?: string;
  disabled?: boolean;
  wide?: boolean;
  /** Text for an empty field. */
  placeholder?: string;
  bare?: boolean;
}

const SUFFIX: Readonly<Record<NumberKind, string>> = { length: '', angle: '°', percent: '%', count: '', plain: '' };

/**
 * A number with its unit. Takes sums and other units ("30 cm", "1200/2"), steps with the arrow keys,
 * and changes by dragging its label sideways.
 */
export function NumberField({
  label, value, onChange, kind = 'length', suffix = SUFFIX[kind], min = -Infinity, max = Infinity, step, hint, name, disabled, wide, placeholder, bare,
}: NumberFieldProps) {
  const id = useId();
  const unit = useDoc().displayUnit;
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const jump = step ?? (kind === 'length' ? (unit === 'in' ? 25.4 / 8 : 1) : 1);

  const shown = value === null ? '' : kind === 'length' ? formatLength(value, unit) : `${trimNumber(value, 2)}${suffix ? (suffix === '°' || suffix === '%' ? suffix : ` ${suffix}`) : ''}`;
  const tidy = (v: number) => clamp(kind === 'count' ? Math.round(v) : Math.round(v * 1000) / 1000, min, max);
  const read = (text: string): number | null =>
    kind === 'length' ? parseLength(text, unit) : parseNumber(text.replace(/°|%|m\/s²|m\/s|mm\b/g, ''));

  const commit = (): boolean => {
    if (typed === null) return true;
    const parsed = read(typed);
    if (parsed === null) {
      setWrong(typed.trim() !== '');
      if (typed.trim() === '') setTyped(null);
      return typed.trim() === '';
    }
    setTyped(null);
    setWrong(false);
    const next = tidy(parsed);
    if (next !== value) onChange(next);
    return true;
  };
  const nudge = (by: number): void => {
    const from = typed !== null ? read(typed) ?? value : value;
    if (from === null) return;
    setTyped(null);
    setWrong(false);
    onChange(tidy(from + by));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      if (commit()) requestAnimationFrame(() => input.current?.select());
    } else if (event.key === 'Escape') {
      setTyped(null);
      setWrong(false);
      input.current?.blur();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      nudge((event.key === 'ArrowUp' ? 1 : -1) * jump * (event.shiftKey ? 10 : 1));
    }
  };
  const scrub = (event: PointerEvent<HTMLLabelElement>): void => {
    if (event.button !== 0 || value === null || disabled) return;
    const from = value;
    const x = event.clientX;
    let active = false;
    const move = (e: globalThis.PointerEvent) => {
      const d = e.clientX - x;
      active ||= Math.abs(d) > 3;
      if (active) onChange(tidy(from + Math.round(d / 2) * jump * (e.shiftKey ? 10 : 1)));
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      // The click that follows a drag must not put the cursor into the field.
      if (active) addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  };

  const field = (
    <input
      ref={input} id={id} className="input input-number" inputMode="decimal" autoComplete="off" spellCheck={false} data-field={name} aria-label={bare ? label : undefined}
      aria-invalid={wrong || undefined} disabled={disabled} placeholder={value === null ? placeholder ?? 'Mixed' : placeholder} value={typed ?? shown}
      onChange={(e) => { setTyped(e.target.value); setWrong(false); }} onFocus={(e) => e.target.select()}
      onBlur={() => { if (!commit()) { setTyped(null); setWrong(false); } }} onKeyDown={onKeyDown}
    />
  );
  return bare ? field : <Field label={label} hint={hint} htmlFor={id} onScrub={scrub} wide={wide}>{field}</Field>;
}

const takeKeyboard = (input: HTMLInputElement | null): void => { input?.focus(); input?.select(); };

/**
 * Commits when the person leaves the field or presses Enter. `live` reports every key, for text that can be seen
 * on the board. `ready` puts the keyboard into the field as soon as it appears.
 */
export function TextField({ label, value, onChange, placeholder, name, lines, hint, wide = true, maxLength = 200, bare, live, ready }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; name?: string; lines?: number; hint?: string; wide?: boolean; maxLength?: number; bare?: boolean; live?: boolean; ready?: boolean;
}) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const latest = useRef({ typed, value, onChange });
  latest.current = { typed, value, onChange };
  const commit = () => {
    const now = latest.current;
    if (now.typed !== null && now.typed !== now.value) now.onChange(now.typed);
    setTyped(null);
  };
  // Clicking on the board can remove this field before it loses the focus.
  useEffect(() => () => {
    const now = latest.current;
    if (now.typed !== null && now.typed !== now.value) now.onChange(now.typed);
  }, []);
  const shared = {
    id, 'data-field': name, value: typed ?? value, placeholder, maxLength, 'aria-label': bare ? label : undefined, className: 'input',
    onChange: (e: { target: { value: string } }) => { setTyped(e.target.value); if (live) onChange(e.target.value); }, onBlur: commit,
  };
  const field = lines ? (
    <textarea {...shared} rows={lines} onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur(); }} />
  ) : (
    <input {...shared} ref={ready ? takeKeyboard : undefined} autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
  );
  return bare ? field : <Field label={label} hint={hint} htmlFor={id} wide={wide}>{field}</Field>;
}

export interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

export function Select<T extends string>({ label, value, options, onChange, hint, wide, bare, groups }: {
  label: string; value: T | null; options?: readonly Option<T>[]; onChange: (value: T) => void; hint?: string; wide?: boolean; bare?: boolean;
  groups?: readonly { readonly label: string; readonly options: readonly Option<T>[] }[];
}) {
  const id = useId();
  const item = (o: Option<T>) => <option key={o.value} value={o.value}>{o.label}</option>;
  const field = (
    <span className="select">
      <select id={id} value={value ?? ''} aria-label={bare ? label : undefined} onChange={(e) => onChange(e.target.value as T)}>
        {value === null && <option value="" disabled>Mixed</option>}
        {options?.map(item)}
        {groups?.map((g) => <optgroup key={g.label} label={g.label}>{g.options.map(item)}</optgroup>)}
      </select>
      <Icon name="down" size={14} />
    </span>
  );
  return bare ? field : <Field label={label} hint={hint} htmlFor={id} wide={wide}>{field}</Field>;
}

export function Segmented<T extends string>({ label, value, options, onChange, icons, bare }: {
  label: string; value: T | null; options: readonly (Option<T> & { icon?: IconName })[]; onChange: (value: T) => void; icons?: boolean; bare?: boolean;
}) {
  const group = (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} aria-label={icons ? o.label : undefined} data-tip={icons ? o.label : undefined}>
          {icons && o.icon ? <Icon name={o.icon} size={16} /> : o.label}
        </button>
      ))}
    </div>
  );
  return bare ? group : <div className="field field-wide"><span className="field-label">{label}</span>{group}</div>;
}

export function Toggle({ label, checked, onChange, hint, disabled }: {
  label: string; checked: boolean | null; onChange: (value: boolean) => void; hint?: string; disabled?: boolean;
}) {
  const box = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (box.current) box.current.indeterminate = checked === null; }, [checked]);
  return (
    <label className="toggle">
      <input ref={box} type="checkbox" checked={checked ?? false} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

/** A few colours that print well, and a field for any other. */
export function ColorField({ label, value, onChange, choices, names }: {
  label: string; value: string | null; onChange: (value: string) => void; choices: readonly { readonly value: string; readonly color: string; readonly name: string }[]; names?: boolean;
}) {
  const id = useId();
  const custom = value !== null && !choices.some((c) => c.value === value);
  const shown = choices.find((c) => c.value === value)?.color ?? (value?.startsWith('#') ? value : '#000000');
  return (
    <div className="field field-wide">
      <label htmlFor={id}>{label}</label>
      <div className="swatches">
        {choices.map((c) => (
          <button
            key={c.value} type="button" className="swatch" aria-label={c.name} data-tip={c.name} aria-pressed={c.value === value} onClick={() => onChange(c.value)}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect width="16" height="16" fill={c.color} /></svg>
            {names && <span>{c.name}</span>}
          </button>
        ))}
        <span className={`swatch-any${custom ? ' is-on' : ''}`} data-tip="Another colour">
          <input id={id} type="color" value={shown} aria-label={`${label}, another colour`} onChange={(e) => onChange(e.target.value.toLowerCase())} />
        </span>
      </div>
    </div>
  );
}

export const inUnits = (mm: number, unit: 'mm' | 'cm' | 'in'): string => trimNumber(toUnit(mm, unit), unit === 'mm' ? 1 : 2);
