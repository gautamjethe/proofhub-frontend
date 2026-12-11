"use client";
import { useEffect, useState } from "react";
import { Network, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/components/providers/ToastProvider";
import { Button, IconButton } from "@/components/ui/Button";
import { ErrorState, PageLoader } from "@/components/ui/misc";
import type { SecuritySettings } from "@/lib/types";

type Row = { cidr: string; label: string };

/** Settings → IP restrictions (admins): only allow access from listed addresses or ranges. */
export function IpRestrictions() {
  const toast = useToast();
  const { data, error, reload } = useApi<{ security: SecuritySettings }>("/company/security");
  const [enabled, setEnabled] = useState(false);
  const [admins, setAdmins] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setEnabled(data.security.ip_restrict);
    setAdmins(data.security.ip_restrict_admins);
    setRows(data.security.allowlist.map((r) => ({ cidr: r.cidr, label: r.label || "" })));
  }, [data]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PageLoader />;
  const yourIp = data.security.your_ip;
  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const allowlist = rows.filter((r) => r.cidr.trim()).map((r) => ({ cidr: r.cidr.trim(), label: r.label.trim() || null }));
      const r = await api.patch<{ security: SecuritySettings }>("/company/security", { ip_restrict: enabled, ip_restrict_admins: admins, allowlist });
      setRows(r.security.allowlist.map((x) => ({ cidr: x.cidr, label: x.label || "" })));
      toast.success(enabled ? "IP restriction saved" : "IP restriction turned off");
    } catch (e) {
      if (e instanceof ApiError && e.details) setErrors(e.details);
      toast.error(e);
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Network className="size-4 text-muted" />IP restrictions</h2>
        <p className="mt-1 text-[13px] text-muted">
          Only let people use Workhub from your office or VPN. Sign-ins and requests from any other address are refused,
          and refused sign-ins appear in the company activity log.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-[13px]">
        Your current address: <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[12px]">{yourIp}</code>
        {!rows.some((r) => r.cidr.trim() === yourIp) && (
          <button className="ml-2 text-primary hover:underline" onClick={() => setRows((r) => [...r, { cidr: yourIp, label: "My address" }])}>Add it</button>
        )}
        <p className="mt-1 text-xs text-subtle">If this isn&apos;t the address your network shows on the internet, the API is behind a proxy it doesn&apos;t know about: set TRUST_PROXY on the API.</p>
      </div>

      <div>
        <div className="mb-1.5 text-[13px] font-medium">Allowed addresses</div>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i}>
              <div className="flex items-center gap-2">
                <input className="input w-52 font-mono text-[12px]" placeholder="203.0.113.0/24" value={r.cidr} onChange={(e) => set(i, { cidr: e.target.value })}
                  aria-label="Address or range" aria-invalid={!!errors[`allowlist.${i}`]} />
                <input className="input flex-1" placeholder="Label (e.g. Office)" value={r.label} onChange={(e) => set(i, { label: e.target.value })} aria-label="Label" />
                <IconButton label="Remove" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
              </div>
              {errors[`allowlist.${i}`] && <p className="mt-1 text-xs text-danger">{errors[`allowlist.${i}`]}</p>}
            </div>
          ))}
          {!rows.length && <p className="text-xs text-subtle">No addresses yet. Add single addresses (203.0.113.7) or ranges in CIDR form (203.0.113.0/24, 2001:db8::/32).</p>}
          <Button size="sm" variant="outline" onClick={() => setRows((r) => [...r, { cidr: "", label: "" }])}><Plus className="size-3.5" />Add address</Button>
        </div>
      </div>

      <div className="space-y-2.5">
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span><span className="font-medium">Restrict access to these addresses</span><br /><span className="text-xs text-muted">Applies to members, clients and guests.</span></span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={admins} disabled={!enabled} onChange={(e) => setAdmins(e.target.checked)} />
          <span><span className="font-medium">Restrict admins too</span><br /><span className="text-xs text-muted">Leave this off so an admin can still get in to fix the list from anywhere.</span></span>
        </label>
      </div>

      <Button onClick={save} loading={saving}>Save</Button>
    </div>
  );
}
