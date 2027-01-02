"use client";

import { useState } from "react";
import { ArrowLeft, Download, Eye, FileText, Printer } from "lucide-react";
import { fileSize, monthLabel } from "@/lib/admin/constants";
import { filterReports, reportYears } from "@/lib/reports";
import { Button, Empty, inputClass } from "@/components/admin/ui";
import ActivityReportDoc from "@/components/ActivityReportDoc";
import { activityTitle, type ActivityItem } from "@/lib/activities";
import ReportPreview, { type ReportMetrics } from "@/components/ReportPreview";

export type PortalReport = {
  id: string;
  month: string;
  metrics: ReportMetrics[];
  highlights?: string | null;
  recommendations?: string | null;
  published: number;
  planned: number;
  publishedByNetwork: Record<string, number>;
};
export type PortalReportFile = {
  id: string;
  month: string;
  title: string;
  size?: number | null;
  url?: string | null;
  download?: string | null;
};
export type PortalActivityReport = {
  id: string;
  from: string;
  to: string;
  message?: string | null;
  items: ActivityItem[];
};

type Item = {
  id: string;
  month: string;
  title: string;
  report?: PortalReport;
  file?: PortalReportFile;
  activity?: PortalActivityReport;
};

/** Pestaña Reportes del portal: los de todos los meses, con buscador. */
export default function PortalReports({
  clientName,
  reports,
  files,
  activities,
}: {
  clientName: string;
  reports: PortalReport[];
  files: PortalReportFile[];
  activities: PortalActivityReport[];
}) {
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [open, setOpen] = useState<Item | null>(null);

  if (open) {
    return (
      <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button onClick={() => setOpen(null)} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
            <ArrowLeft size={16} /> Todos los reportes
          </button>
          <Button variant="ghost" onClick={() => window.print()}>
            <span className="flex items-center gap-1">
              <Printer size={14} /> Guardar como PDF
            </span>
          </Button>
        </div>
        {open.activity && <ActivityReportDoc clientName={clientName} {...open.activity} />}
        {open.report && (
          <ReportPreview
            clientName={clientName}
            month={open.report.month}
            rows={open.report.metrics}
            highlights={open.report.highlights}
            recommendations={open.report.recommendations}
            published={open.report.published}
            planned={open.report.planned}
            publishedByNetwork={open.report.publishedByNetwork}
          />
        )}
      </>
    );
  }

  const items: Item[] = [
    ...files.map((f) => ({ id: f.id, month: f.month, title: f.title, file: f })),
    ...reports.map((r) => ({ id: r.id, month: r.month, title: "Reporte de redes sociales", report: r })),
    ...activities.map((a) => ({ id: a.id, month: a.to.slice(0, 7), title: activityTitle(a), activity: a })),
  ].sort((a, b) => b.month.localeCompare(a.month));

  if (items.length === 0) return <Empty>Todavía no hay reportes. Aquí vas a encontrar los de cada mes.</Empty>;

  const shown = filterReports(items, search, year);

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Buscar reporte"
          placeholder="Buscar por mes o nombre, ej. noviembre"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} mt-0 max-w-sm`}
        />
        <div className="w-44">
          <select
            aria-label="Año"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className={`${inputClass} mt-0`}
          >
            <option value="">Todos los años</option>
            {reportYears(items).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty>Ningún reporte coincide con tu búsqueda.</Empty>
      ) : (
        <div className="divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {shown.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <FileText size={18} className="shrink-0 text-azul" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{monthLabel(it.month)}</span>
                <span className="block break-words text-xs text-ink/50">
                  {it.title}
                  {it.file?.size ? ` · PDF · ${fileSize(it.file.size)}` : ""}
                </span>
              </span>
              {(it.report || it.activity) && (
                <button
                  onClick={() => setOpen(it)}
                  className="flex items-center gap-1 text-azul hover:underline"
                >
                  <Eye size={14} /> Ver
                </button>
              )}
              {it.file?.url && (
                <a
                  href={it.file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-azul hover:underline"
                >
                  <Eye size={14} /> Ver
                </a>
              )}
              {it.file?.download && (
                <a href={it.file.download} className="flex items-center gap-1 text-azul hover:underline">
                  <Download size={14} /> Descargar
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
