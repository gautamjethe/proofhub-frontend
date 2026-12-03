/** Build and download a CSV file in the browser. Values are quoted and formula-escaped. */
export function downloadCsv(filename: string, rows: string[][]) {
  const esc = (v: string) => {
    let s = v ?? "";
    // Prevent spreadsheet formula injection.
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/[^\w.\- ]+/g, "_");
  a.click();
  URL.revokeObjectURL(url);
}
