"use client";
import clsx from "clsx";
import type { FormField } from "@/lib/types";

export type FormValues = Record<string, string | boolean>;

/** Renders a request form's fields. Used inside the app and on the public form page. */
export function FormRenderer({ fields, values, onChange, errors = {} }: {
  fields: FormField[]; values: FormValues; onChange: (v: FormValues) => void; errors?: Record<string, string>;
}) {
  const set = (id: string, v: string | boolean) => onChange({ ...values, [id]: v });
  return (
    <div className="space-y-4">
      {fields.map((f) => {
        const err = errors[f.id];
        const id = `ff-${f.id}`;
        const common = clsx("input", err && "border-danger");
        const label = <>{f.label}{f.required && <span className="ml-0.5 text-danger" aria-hidden>*</span>}</>;
        if (f.type === "checkbox") {
          return (
            <div key={f.id}>
              <label className="flex cursor-pointer items-start gap-2 text-[13px]">
                <input id={id} type="checkbox" className="mt-0.5 size-4 accent-[var(--color-primary)]" checked={values[f.id] === true} onChange={(e) => set(f.id, e.target.checked)} required={f.required} />
                <span>{label}{f.help && <span className="block text-xs text-subtle">{f.help}</span>}</span>
              </label>
              {err && <span className="mt-1 block text-xs text-danger">{err}</span>}
            </div>
          );
        }
        const value = typeof values[f.id] === "string" ? (values[f.id] as string) : "";
        return (
          <div key={f.id}>
            <label htmlFor={id} className="label">{label}</label>
            {f.type === "textarea" ? <textarea id={id} className={clsx(common, "min-h-24")} maxLength={10000} required={f.required} value={value} onChange={(e) => set(f.id, e.target.value)} />
              : f.type === "select" ? (
                <select id={id} className={common} required={f.required} value={value} onChange={(e) => set(f.id, e.target.value)}>
                  <option value="">Choose…</option>
                  {(f.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input id={id} className={common} required={f.required} maxLength={1000} value={value} onChange={(e) => set(f.id, e.target.value)}
                  type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : "text"} step={f.type === "number" ? "any" : undefined} />
              )}
            {err ? <span className="mt-1 block text-xs text-danger">{err}</span> : f.help ? <span className="mt-1 block text-xs text-subtle">{f.help}</span> : null}
          </div>
        );
      })}
    </div>
  );
}
