"use client";
import clsx from "clsx";
import { useRef, useState } from "react";
import { AlertTriangle, CircleCheck, Download, FileUp, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/providers/ToastProvider";

type Row = { line: number; title: string; errors: string[]; warnings: string[]; [k: string]: unknown };
type Preview = { rows: Row[]; valid: number; invalid: number; ignored_columns?: string[]; new_tasklists?: string[]; custom_columns?: string[]; imported?: number };

const csvCell = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Upload a CSV, check it with a dry run, then import the rows that passed.
 * `columns` and `sample` build the downloadable template; `describe` renders a row's details in the preview.
 */
export function ImportModal({ title, endpoint, columns, sample, help, describe, extraBody, onClose, onImported }: {
  title: string; endpoint: string; columns: string[]; sample: string[]; help: React.ReactNode;
  describe: (r: Row) => React.ReactNode; extraBody?: Record<string, unknown>; onClose: () => void; onImported: (n: number) => void;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const check = async (f: File) => {
    if (f.size > 2 * 1024 * 1024) return toast.error("The file is larger than 2 MB");
    const text = await f.text();
    setFile({ name: f.name, text });
    setBusy(true);
    setPreview(null);
    try { setPreview(await api.post<Preview>(endpoint, { csv: text, dry_run: true, ...extraBody })); }
    catch (e) { toast.error(e); setFile(null); } finally { setBusy(false); }
  };
  const run = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await api.post<Preview>(endpoint, { csv: file.text, dry_run: false, ...extraBody });
      toast.success(`Imported ${r.imported} row${r.imported === 1 ? "" : "s"}`);
      onImported(r.imported || 0);
      onClose();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const template = () => {
    const csv = `${columns.map(csvCell).join(",")}\n${sample.map(csvCell).join(",")}\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "workhub-import-template.csv"; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <Modal title={title} onClose={onClose} width="max-w-3xl"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={run} loading={busy && !!preview} disabled={!preview?.valid}>
          {preview ? `Import ${preview.valid} row${preview.valid === 1 ? "" : "s"}` : "Import"}
        </Button>
      </>}>
      <div className="space-y-4 text-[13px]">
        <div className="text-muted">{help}</div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) check(f); }}
          className={clsx("flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center", drag ? "border-primary bg-primary-soft" : "border-border")}>
          <FileUp className="size-6 text-muted" />
          <div>{file ? <span className="font-medium">{file.name}</span> : "Drop a .csv file here, or"}</div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => input.current?.click()} loading={busy && !preview}>{file ? "Choose another file" : "Choose file"}</Button>
            <Button size="sm" variant="ghost" onClick={template}><Download className="size-3.5" />Template</Button>
          </div>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) check(f); e.target.value = ""; }} />
          <div className="text-xs text-subtle">Exported from Excel or Google Sheets as CSV. Up to 2,000 rows.</div>
        </div>

        {preview && (
          <>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-success"><CircleCheck className="size-4" />{preview.valid} ready</span>
              {preview.invalid > 0 && <span className="inline-flex items-center gap-1.5 text-danger"><XCircle className="size-4" />{preview.invalid} with errors (skipped)</span>}
              {!!preview.new_tasklists?.length && <span className="text-muted">New tasklists: {preview.new_tasklists.join(", ")}</span>}
              {!!preview.custom_columns?.length && <span className="text-muted">Custom fields: {preview.custom_columns.join(", ")}</span>}
              {!!preview.ignored_columns?.length && <span className="text-muted">Ignored columns: {preview.ignored_columns.join(", ")}</span>}
            </div>
            <div className="max-h-80 overflow-auto rounded-lg border border-border">
              <table className="w-full border-collapse">
                <thead className="sticky top-0 bg-surface"><tr><th className="th w-14">Row</th><th className="th">Title</th><th className="th">Details</th></tr></thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.line} className={clsx(r.errors.length && "bg-red-50/60 dark:bg-red-950/20")}>
                      <td className="td align-top text-xs text-muted">{r.line}</td>
                      <td className="td align-top font-medium">{r.title || <span className="text-subtle">(empty)</span>}</td>
                      <td className="td align-top text-xs">
                        <div className="text-muted">{describe(r)}</div>
                        {r.errors.map((e) => <div key={e} className="flex items-start gap-1 text-danger"><XCircle className="mt-px size-3 shrink-0" />{e}</div>)}
                        {r.warnings.map((w) => <div key={w} className="flex items-start gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-px size-3 shrink-0" />{w}</div>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
