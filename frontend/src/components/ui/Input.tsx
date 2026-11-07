import { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

const fieldClass =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';

function Field({ label, hint, children }: { label?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> { label?: string; hint?: string }
export function Input({ label, hint, className = '', ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint}>
      <input {...rest} className={`${fieldClass} ${className}`} />
    </Field>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; hint?: string }
export function Textarea({ label, hint, className = '', ...rest }: TextareaProps) {
  return (
    <Field label={label} hint={hint}>
      <textarea {...rest} className={`${fieldClass} resize-y ${className}`} />
    </Field>
  );
}
