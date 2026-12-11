"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CircleCheck, ClipboardList } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Field, Spinner } from "@/components/ui/misc";
import { FormRenderer, type FormValues } from "@/components/forms/FormRenderer";
import type { FormField } from "@/lib/types";

type PublicForm = { title: string; description: string | null; company_name: string; fields: FormField[] };

/** A request form shared by link. No account needed. */
export default function PublicFormPage() {
  const { token } = useParams<{ token: string }>();
  const [form, setForm] = useState<PublicForm | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ form: PublicForm }>(`/public/forms/${encodeURIComponent(token)}`)
      .then((r) => { setForm(r.form); document.title = `${r.form.title} · ${r.form.company_name}`; })
      .catch((e) => setLoadError(e instanceof ApiError && e.status === 404 ? "This form isn’t available. The link may be wrong, or the form may be closed." : e.message));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setErrors({}); setError(null);
    try {
      const r = await api.post<{ status?: string }>(`/public/forms/${encodeURIComponent(token)}/submit`, { name, email, website, data: values });
      setDone(r.status === "pending_approval" ? "Thanks! Your request was sent for review. We’ll email you once it’s decided." : "Thanks! Your request was received and the team has been notified.");
    } catch (err) {
      if (err instanceof ApiError && err.details) setErrors(err.details);
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setSaving(false); }
  };

  return (
    <main className="min-h-dvh bg-surface-2 px-4 py-10 max-sm:py-6">
      <div className="mx-auto max-w-xl">
        {!form && !loadError && <div className="flex justify-center p-16"><Spinner /></div>}
        {loadError && (
          <div className="card p-8 text-center">
            <ClipboardList className="mx-auto size-8 text-subtle" />
            <p className="mt-3 text-[15px] font-medium">Form not available</p>
            <p className="mt-1 text-[13px] text-muted">{loadError}</p>
          </div>
        )}
        {form && (
          <div className="card overflow-hidden">
            <div className="border-b border-border px-6 py-5 max-sm:px-4">
              <div className="text-xs font-medium uppercase tracking-wide text-subtle">{form.company_name}</div>
              <h1 className="mt-1 text-xl font-semibold">{form.title}</h1>
              {form.description && <p className="mt-2 whitespace-pre-wrap text-[13px] text-muted">{form.description}</p>}
            </div>
            {done ? (
              <div className="px-6 py-10 text-center">
                <CircleCheck className="mx-auto size-10 text-emerald-500" />
                <p className="mt-3 text-[15px] font-medium">{done}</p>
                <Button variant="outline" className="mt-5" onClick={() => { setDone(null); setValues({}); }}>Submit another request</Button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="space-y-5 px-6 py-5 max-sm:px-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={<>Your name<span className="ml-0.5 text-danger" aria-hidden>*</span></>} error={errors.name}><input className="input" required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
                  <Field label={<>Your email<span className="ml-0.5 text-danger" aria-hidden>*</span></>} error={errors.email}><input className="input" type="email" required maxLength={190} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
                </div>
                {/* Hidden from people; bots fill it in. */}
                <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
                  <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
                </div>
                <FormRenderer fields={form.fields} values={values} onChange={setValues} errors={errors} />
                {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-[13px] text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
                <div className="flex items-center gap-3">
                  <Button type="submit" loading={saving}>Submit request</Button>
                  <span className="text-xs text-subtle">Your name and email are shared with the team handling this form.</span>
                </div>
              </form>
            )}
          </div>
        )}
        <p className="mt-6 text-center text-xs text-subtle">Powered by Workhub</p>
      </div>
    </main>
  );
}
