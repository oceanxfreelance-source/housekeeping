"use client";
import * as React from "react";
import { Download, FileText } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { BarChart3 } from "lucide-react";

export type ReportSpec = {
  title: string;
  subtitle: string;
  filename: string;
  summary: { label: string; value: string }[];
  chart?: { type: "bar" | "line"; data: Record<string, string | number>[]; xKey: string; series: { key: string; label: string; color: string }[]; unit?: string; stacked?: boolean };
  columns: { key: string; label: string; align?: "right" }[];
  rows: Record<string, string | number>[];
  meta: { company: string; generated: string; filters: string };
};

function toCsv(spec: ReportSpec) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [spec.columns.map((c) => esc(c.label)).join(",")];
  for (const r of spec.rows) lines.push(spec.columns.map((c) => esc(r[c.key])).join(","));
  return "﻿" + lines.join("\r\n");
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReportView({ spec }: { spec: ReportSpec }) {
  const [busy, setBusy] = React.useState(false);

  async function exportPdf() {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const doc = new jsPDF({ orientation: spec.columns.length > 6 ? "landscape" : "portrait", unit: "pt" });
      const w = doc.internal.pageSize.getWidth();
      doc.setFillColor(15, 26, 51);
      doc.rect(0, 0, w, 64, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(16);
      doc.text("OceanX Housekeeping", 40, 30);
      doc.setFontSize(10);
      doc.text(spec.meta.company, 40, 48);
      doc.setTextColor(15, 26, 51);
      doc.setFontSize(15);
      doc.text(spec.title, 40, 96);
      doc.setFontSize(9);
      doc.setTextColor(75, 98, 143);
      doc.text(`${spec.subtitle} · ${spec.meta.filters}`, 40, 112);
      doc.text(`Generated ${spec.meta.generated}`, 40, 124);
      let y = 146;
      if (spec.summary.length) {
        autoTable(doc, {
          startY: y,
          head: [spec.summary.map((s) => s.label)],
          body: [spec.summary.map((s) => s.value)],
          theme: "grid",
          headStyles: { fillColor: [236, 251, 255], textColor: [12, 102, 138], fontStyle: "bold" },
          styles: { fontSize: 9 },
          margin: { left: 40, right: 40 },
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
      }
      autoTable(doc, {
        startY: y,
        head: [spec.columns.map((c) => c.label)],
        body: spec.rows.map((r) => spec.columns.map((c) => String(r[c.key] ?? ""))),
        headStyles: { fillColor: [15, 26, 51] },
        alternateRowStyles: { fillColor: [243, 246, 251] },
        styles: { fontSize: 8.5, cellPadding: 5 },
        margin: { left: 40, right: 40 },
        didDrawPage: () => {
          doc.setFontSize(8);
          doc.setTextColor(150);
          doc.text(`Page ${doc.getNumberOfPages()}`, w - 80, doc.internal.pageSize.getHeight() - 20);
        },
      });
      doc.save(`${spec.filename}.pdf`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {spec.summary.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {spec.summary.map((s) => (
            <div key={s.label} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-navy-100">
              <p className="text-xs font-medium text-navy-500">{s.label}</p>
              <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>
      )}
      <Card>
        <CardHeader
          title={spec.title}
          description={spec.subtitle}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => download(new Blob([toCsv(spec)], { type: "text/csv;charset=utf-8" }), `${spec.filename}.csv`)} disabled={!spec.rows.length}>
                <Download /> CSV
              </Button>
              <Button size="sm" onClick={exportPdf} disabled={busy || !spec.rows.length}>{busy ? <Spinner /> : <FileText />} PDF</Button>
            </div>
          }
        />
        {spec.rows.length === 0 ? (
          <EmptyState icon={BarChart3} title="No data for these filters" description="Try a wider date range or a different property." />
        ) : (
          <>
            {spec.chart && spec.chart.data.length > 0 && (
              <div className="h-72 px-2 pt-5 sm:px-5">
                <ResponsiveContainer width="100%" height="100%">
                  {spec.chart.type === "line" ? (
                    <LineChart data={spec.chart.data} margin={{ left: -12, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4eaf4" vertical={false} />
                      <XAxis dataKey={spec.chart.xKey} tick={{ fontSize: 11, fill: "#6d84ad" }} tickLine={false} axisLine={false} minTickGap={16} />
                      <YAxis tick={{ fontSize: 11, fill: "#6d84ad" }} tickLine={false} axisLine={false} unit={spec.chart.unit} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e4eaf4", fontSize: 12 }} />
                      {spec.chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                      {spec.chart.series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.2} dot={false} />)}
                    </LineChart>
                  ) : (
                    <BarChart data={spec.chart.data} margin={{ left: -12, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4eaf4" vertical={false} />
                      <XAxis dataKey={spec.chart.xKey} tick={{ fontSize: 11, fill: "#6d84ad" }} tickLine={false} axisLine={false} minTickGap={8} />
                      <YAxis tick={{ fontSize: 11, fill: "#6d84ad" }} tickLine={false} axisLine={false} allowDecimals={false} unit={spec.chart.unit} />
                      <Tooltip cursor={{ fill: "#f3f6fb" }} contentStyle={{ borderRadius: 12, border: "1px solid #e4eaf4", fontSize: 12 }} />
                      {spec.chart.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
                      {spec.chart.series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} stackId={spec.chart!.stacked ? "a" : undefined} maxBarSize={36} />)}
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
            <div className="mt-4 overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr>{spec.columns.map((c) => <th key={c.key} className={`border-y border-navy-100 bg-navy-50/50 px-4 py-2.5 text-xs font-semibold tracking-wide text-navy-500 uppercase ${c.align === "right" ? "text-right" : ""}`}>{c.label}</th>)}</tr>
                </thead>
                <tbody>
                  {spec.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-navy-50/40">
                      {spec.columns.map((c) => <td key={c.key} className={`border-b border-navy-50 px-4 py-2.5 ${c.align === "right" ? "text-right tabular-nums" : ""}`}>{r[c.key]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
