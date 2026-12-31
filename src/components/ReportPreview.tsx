import { NETWORKS, labelOf, monthLabel, num } from "@/lib/admin/constants";

export type ReportMetrics = {
  network: string;
  followersStart?: number | null;
  followersEnd?: number | null;
  reach?: number | null;
  impressions?: number | null;
  interactions?: number | null;
  profileVisits?: number | null;
  source?: string | null;
};

/** Reporte mensual ya armado. Lo usan el panel (vista previa / PDF) y el portal del cliente. */
export default function ReportPreview({
  clientName,
  month,
  rows,
  highlights,
  recommendations,
  published,
  planned,
  publishedByNetwork,
}: {
  clientName: string;
  month: string;
  rows: ReportMetrics[];
  highlights?: string | null;
  recommendations?: string | null;
  published: number;
  planned: number;
  publishedByNetwork: Record<string, number>;
}) {
  return (
    <article className="h-fit rounded-sm border border-ink/10 bg-white p-8 text-ink shadow-sm print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between border-b border-ink/10 pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink/50">Reporte de redes sociales</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">{clientName}</h2>
          <p className="text-sm text-ink/60">{monthLabel(month)}</p>
        </div>
        <p className="font-display text-lg font-bold tracking-tight">
          SIMETRÍA<span className="text-azul">.</span>
        </p>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-sm bg-paper p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">Publicaciones</p>
          <p className="mt-1 font-display text-2xl font-bold">
            {published}
            {planned ? <span className="text-base font-normal text-ink/40"> / {planned}</span> : null}
          </p>
        </div>
        <div className="rounded-sm bg-paper p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">Alcance total</p>
          <p className="mt-1 font-display text-2xl font-bold">
            {num(rows.reduce((s, r) => s + (r.reach ?? 0), 0))}
          </p>
        </div>
      </section>

      {rows.map((r, i) => {
        const start = r.followersStart;
        const end = r.followersEnd;
        const growth = start != null && end != null ? end - start : null;
        const growthPct = growth != null && start ? (growth / start) * 100 : null;
        const reach = r.reach;
        const inter = r.interactions;
        const engagement = reach && inter != null ? (inter / reach) * 100 : null;
        return (
          <section key={i} className="mt-6 break-inside-avoid">
            <h3 className="font-display text-lg font-bold">
              {labelOf(NETWORKS, r.network)}
              <span className="ml-2 text-sm font-normal text-ink/50">
                {publishedByNetwork[r.network] ?? 0} publicaciones
              </span>
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <Metric label="Seguidores" value={end != null ? num(end) : "—"} />
              <Metric
                label="Crecimiento"
                value={
                  growth != null
                    ? `${growth >= 0 ? "+" : ""}${num(growth)}${
                        growthPct != null ? ` (${growthPct.toFixed(1)}%)` : ""
                      }`
                    : "—"
                }
                tone={growth != null ? (growth >= 0 ? "up" : "down") : undefined}
              />
              <Metric label="Alcance" value={reach != null ? num(reach) : "—"} />
              <Metric label="Impresiones" value={r.impressions != null ? num(r.impressions) : "—"} />
              <Metric label="Interacciones" value={inter != null ? num(inter) : "—"} />
              <Metric
                label="Engagement"
                value={engagement != null ? `${engagement.toFixed(1)}%` : "—"}
                hint="Interacciones / alcance"
              />
            </div>
          </section>
        );
      })}

      {highlights?.trim() && (
        <section className="mt-6 break-inside-avoid">
          <h3 className="font-display text-lg font-bold">Lo más destacado</h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink/80">{highlights}</p>
        </section>
      )}
      {recommendations?.trim() && (
        <section className="mt-6 break-inside-avoid">
          <h3 className="font-display text-lg font-bold">Siguientes pasos</h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink/80">{recommendations}</p>
        </section>
      )}

      {rows.some((r) => r.source === "auto") && (
        <p className="mt-6 text-[10px] text-ink/40">
          Datos de{" "}
          {rows
            .filter((r) => r.source === "auto")
            .map((r) => labelOf(NETWORKS, r.network))
            .join(", ")}{" "}
          obtenidos directamente de la plataforma.
        </p>
      )}

      <footer className="mt-8 border-t border-ink/10 pt-3 font-mono text-[10px] uppercase tracking-wider text-ink/40">
        Simetría · Marketing, fotografía y desarrollo web
      </footer>
    </article>
  );
}

function Metric({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "up" | "down";
}) {
  return (
    <div className="rounded-sm border border-ink/10 p-3">
      <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">{label}</p>
      <p
        className={`mt-0.5 font-display text-lg font-bold ${
          tone === "up" ? "text-emerald-700" : tone === "down" ? "text-red-600" : ""
        }`}
      >
        {value}
      </p>
      {hint && <p className="text-[10px] text-ink/40">{hint}</p>}
    </div>
  );
}
