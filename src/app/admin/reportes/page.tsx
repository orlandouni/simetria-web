"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Printer, Plus, Trash2 } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type ContentPost,
  type MonthlyReport,
  type NetworkMetrics,
} from "@/lib/admin/client";
import { NETWORKS, labelOf, monthKey, monthLabel, num, toISODate } from "@/lib/admin/constants";
import { Button, Card, Empty, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { useSession } from "@/lib/admin/session";
import SocialMetricsPanel, { type SyncedMetrics } from "@/components/admin/SocialMetricsPanel";

type MetricRow = {
  network: string;
  followersStart: string;
  followersEnd: string;
  reach: string;
  impressions: string;
  interactions: string;
  profileVisits: string;
  source: string; // manual | auto
  syncedAt: string;
};

const METRIC_FIELDS: { key: keyof Omit<MetricRow, "network" | "source" | "syncedAt">; label: string }[] = [
  { key: "followersStart", label: "Seguidores al inicio" },
  { key: "followersEnd", label: "Seguidores al cierre" },
  { key: "reach", label: "Alcance" },
  { key: "impressions", label: "Impresiones / vistas" },
  { key: "interactions", label: "Interacciones" },
  { key: "profileVisits", label: "Visitas al perfil" },
];

const toStr = (n?: number | null) => (n == null ? "" : String(n));
const toInt = (s: string) => (s.trim() === "" || isNaN(Number(s)) ? null : Math.round(Number(s)));

function rowFromMetrics(m: NetworkMetrics): MetricRow {
  return {
    network: m.network,
    followersStart: toStr(m.followersStart),
    followersEnd: toStr(m.followersEnd),
    reach: toStr(m.reach),
    impressions: toStr(m.impressions),
    interactions: toStr(m.interactions),
    profileVisits: toStr(m.profileVisits),
    source: m.source ?? "manual",
    syncedAt: m.syncedAt ?? "",
  };
}

function emptyRow(network: string, followersStart = ""): MetricRow {
  return {
    network,
    followersStart,
    followersEnd: "",
    reach: "",
    impressions: "",
    interactions: "",
    profileVisits: "",
    source: "manual",
    syncedAt: "",
  };
}

function prevMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 2, 1));
}

export default function ReportesPage() {
  return (
    <Suspense fallback={<Empty>Cargando...</Empty>}>
      <Reportes />
    </Suspense>
  );
}

function Reportes() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const clientId = params.get("cliente") ?? "";

  const [clients, setClients] = useState<Client[]>([]);
  // Por defecto el mes pasado, que es el que normalmente se reporta
  const [month, setMonth] = useState(() => prevMonth(monthKey(new Date())));
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [rows, setRows] = useState<MetricRow[]>([]);
  const [highlights, setHighlights] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState("");

  useEffect(() => {
    listClients(session.isAdmin).then(setClients);
  }, [session.isAdmin]);

  const client = clients.find((c) => c.id === clientId);
  const report = reports.find((r) => r.month === month);

  const load = useCallback(async () => {
    if (!clientId) return;
    const [y, m] = month.split("-").map(Number);
    const [reps, monthPosts] = await Promise.all([
      listAll((nextToken) =>
        adminClient.models.MonthlyReport.list({ filter: { clientId: { eq: clientId } }, nextToken })
      ),
      listAll((nextToken) =>
        adminClient.models.ContentPost.list({
          filter: {
            clientId: { eq: clientId },
            date: { between: [`${month}-01`, toISODate(new Date(y, m, 0))] },
          },
          nextToken,
        })
      ),
    ]);
    setReports(reps.sort((a, b) => b.month.localeCompare(a.month)));
    setPosts(monthPosts);
  }, [clientId, month]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Llenar el formulario con el reporte guardado o con un borrador nuevo
  useEffect(() => {
    if (!client) return;
    const saved = reports.find((r) => r.month === month);
    if (saved) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRows((saved.metrics ?? []).filter((m): m is NetworkMetrics => !!m).map(rowFromMetrics));
      setHighlights(saved.highlights ?? "");
      setRecommendations(saved.recommendations ?? "");
      return;
    }
    // Borrador: redes del cliente, con seguidores iniciales = cierre del mes anterior
    const previous = reports.find((r) => r.month === prevMonth(month));
    const prevEnd = (net: string) =>
      toStr(previous?.metrics?.find((m) => m?.network === net)?.followersEnd);
    const nets = [
      client.instagram ? "instagram" : null,
      client.tiktok ? "tiktok" : null,
      client.facebook ? "facebook" : null,
    ].filter((n): n is string => !!n);
    setRows((nets.length ? nets : ["instagram"]).map((n) => emptyRow(n, prevEnd(n))));
    setHighlights("");
    setRecommendations("");
  }, [client, reports, month]);

  const published = posts.filter((p) => p.status === "publicado");
  const publishedByNetwork = useMemo(() => {
    const map = new Map<string, number>();
    published.forEach((p) => map.set(p.network, (map.get(p.network) ?? 0) + 1));
    return map;
  }, [published]);

  function updateRow(i: number, key: keyof MetricRow, value: string) {
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  }

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    setMonth(monthKey(new Date(y, m - 1 + delta, 1)));
  }

  async function handleSave() {
    if (!clientId) return;
    setSaving(true);
    const payload = {
      clientId,
      month,
      metrics: rows.map((r) => ({
        network: r.network,
        followersStart: toInt(r.followersStart),
        followersEnd: toInt(r.followersEnd),
        reach: toInt(r.reach),
        impressions: toInt(r.impressions),
        interactions: toInt(r.interactions),
        profileVisits: toInt(r.profileVisits),
        source: r.source || "manual",
        syncedAt: r.syncedAt || null,
      })),
      highlights: highlights.trim() || null,
      recommendations: recommendations.trim() || null,
    };
    try {
      const res = report
        ? await adminClient.models.MonthlyReport.update({ id: report.id, ...payload })
        : await adminClient.models.MonthlyReport.create(payload);
      if (res.errors) throw res.errors;
      setSavedAt(new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }));
      await load();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!report || !confirm(`¿Eliminar el reporte de ${monthLabel(month)}?`)) return;
    const { errors } = await adminClient.models.MonthlyReport.delete({ id: report.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else await load();
  }

  const usedNetworks = new Set(rows.map((r) => r.network));

  /** Mete lo que trajeron las APIs en el formulario; lo que venga vacío se deja como estaba (captura manual). */
  function applySynced(results: SyncedMetrics[], syncedAt: string) {
    setRows((prev) => {
      const next = [...prev];
      for (const r of results) {
        let i = next.findIndex((row) => row.network === r.network);
        if (i === -1) {
          next.push(emptyRow(r.network));
          i = next.length - 1;
        }
        const row = { ...next[i], source: "auto", syncedAt };
        const m = r.metrics ?? {};
        (["followersEnd", "reach", "impressions", "interactions", "profileVisits"] as const).forEach((k) => {
          if (m[k] != null) row[k] = String(m[k]);
        });
        next[i] = row;
      }
      return next;
    });
  }

  return (
    <>
      <PageHeader
        title="Reportes mensuales"
        subtitle="Captura las métricas del mes y descarga el PDF para el cliente."
      />

      <div className="mt-6 flex flex-wrap items-center gap-3 print:hidden">
        <select
          value={clientId}
          onChange={(e) => router.replace(`/admin/reportes?cliente=${e.target.value}`)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="" disabled>
            Selecciona un cliente
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          <button onClick={() => shiftMonth(-1)} aria-label="Mes anterior" className="rounded p-2 hover:bg-ink/5">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-40 text-center font-display font-bold text-ink">{monthLabel(month)}</span>
          <button onClick={() => shiftMonth(1)} aria-label="Mes siguiente" className="rounded p-2 hover:bg-ink/5">
            <ChevronRight size={18} />
          </button>
        </div>
        {reports.length > 0 && (
          <span className="text-xs text-ink/50">
            Reportes guardados:{" "}
            {reports.map((r) => (
              <button
                key={r.id}
                onClick={() => setMonth(r.month)}
                className={`mr-2 hover:underline ${r.month === month ? "font-bold text-azul" : "text-azul"}`}
              >
                {monthLabel(r.month)}
              </button>
            ))}
          </span>
        )}
      </div>

      {!clientId ? (
        <Empty>Selecciona un cliente para capturar o ver su reporte.</Empty>
      ) : !client ? (
        <Empty>Cargando...</Empty>
      ) : (
        <div className="mt-6 grid gap-6 xl:grid-cols-2 print:mt-0 print:block">
          {/* -------- Captura -------- */}
          <div className="space-y-4 print:hidden">
            <Card>
              <p className="text-sm text-ink/60">
                Del calendario: <b className="text-ink">{published.length}</b> publicadas de{" "}
                {posts.length} planeadas
                {client.postsPerMonth ? ` (el plan incluye ${client.postsPerMonth})` : ""}.
              </p>
            </Card>

            <SocialMetricsPanel
              client={client}
              month={month}
              isAdmin={session.isAdmin}
              onResults={applySynced}
            />

            {rows.map((r, i) => (
              <Card key={i}>
                <div className="flex items-center justify-between">
                  <select
                    value={r.network}
                    onChange={(e) => updateRow(i, "network", e.target.value)}
                    className="rounded-sm border border-ink/15 bg-paper px-2 py-1 font-display font-bold text-ink"
                  >
                    {NETWORKS.map((n) => (
                      <option key={n.value} value={n.value}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                  {r.source === "auto" && (
                    <span className="ml-2 flex-1 text-[11px] text-azul">
                      Traído de la API{r.syncedAt ? ` el ${new Date(r.syncedAt).toLocaleDateString("es-MX")}` : ""}
                    </span>
                  )}
                  <button
                    onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="Quitar red"
                    className="rounded p-1.5 text-ink/40 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {METRIC_FIELDS.map((f) => (
                    <Field key={f.key} label={f.label}>
                      <input
                        type="number"
                        min="0"
                        value={r[f.key]}
                        onChange={(e) => updateRow(i, f.key, e.target.value)}
                        className={inputClass}
                      />
                    </Field>
                  ))}
                </div>
              </Card>
            ))}

            <Button
              variant="ghost"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  emptyRow(NETWORKS.find((n) => !usedNetworks.has(n.value))?.value ?? "otro"),
                ])
              }
            >
              <span className="flex items-center gap-1">
                <Plus size={14} /> Agregar red
              </span>
            </Button>

            <Card className="space-y-4">
              <Field label="Lo más destacado del mes">
                <textarea
                  rows={4}
                  value={highlights}
                  placeholder="Mejor publicación, campañas, logros..."
                  onChange={(e) => setHighlights(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Recomendaciones para el siguiente mes">
                <textarea
                  rows={4}
                  value={recommendations}
                  onChange={(e) => setRecommendations(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </Card>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={handleSave} disabled={saving}>
                {saving ? "Guardando..." : report ? "Guardar cambios" : "Guardar reporte"}
              </Button>
              <Button variant="ghost" onClick={() => window.print()}>
                <span className="flex items-center gap-1">
                  <Printer size={14} /> Descargar PDF
                </span>
              </Button>
              {report && (
                <Button variant="danger" onClick={handleDelete}>
                  Eliminar
                </Button>
              )}
              {savedAt && <span className="text-xs text-ink/50">Guardado a las {savedAt}</span>}
            </div>
            <p className="text-xs text-ink/40">
              Para el PDF: en la ventana de impresión elige “Guardar como PDF”.
            </p>
          </div>

          {/* -------- Vista previa / PDF -------- */}
          <ReportPreview
            client={client}
            month={month}
            rows={rows}
            highlights={highlights}
            recommendations={recommendations}
            published={published.length}
            planned={client.postsPerMonth ?? posts.length}
            publishedByNetwork={publishedByNetwork}
          />
        </div>
      )}
    </>
  );
}

function ReportPreview({
  client,
  month,
  rows,
  highlights,
  recommendations,
  published,
  planned,
  publishedByNetwork,
}: {
  client: Client;
  month: string;
  rows: MetricRow[];
  highlights: string;
  recommendations: string;
  published: number;
  planned: number;
  publishedByNetwork: Map<string, number>;
}) {
  return (
    <article className="h-fit rounded-sm border border-ink/10 bg-white p-8 text-ink shadow-sm print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between border-b border-ink/10 pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink/50">Reporte de redes sociales</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">{client.name}</h2>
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
            {num(rows.reduce((s, r) => s + (toInt(r.reach) ?? 0), 0))}
          </p>
        </div>
      </section>

      {rows.map((r, i) => {
        const start = toInt(r.followersStart);
        const end = toInt(r.followersEnd);
        const growth = start != null && end != null ? end - start : null;
        const growthPct = growth != null && start ? (growth / start) * 100 : null;
        const reach = toInt(r.reach);
        const inter = toInt(r.interactions);
        const engagement = reach && inter != null ? (inter / reach) * 100 : null;
        return (
          <section key={i} className="mt-6 break-inside-avoid">
            <h3 className="font-display text-lg font-bold">
              {labelOf(NETWORKS, r.network)}
              <span className="ml-2 text-sm font-normal text-ink/50">
                {publishedByNetwork.get(r.network) ?? 0} publicaciones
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
              <Metric label="Impresiones" value={toInt(r.impressions) != null ? num(toInt(r.impressions)) : "—"} />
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

      {highlights.trim() && (
        <section className="mt-6 break-inside-avoid">
          <h3 className="font-display text-lg font-bold">Lo más destacado</h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink/80">{highlights}</p>
        </section>
      )}
      {recommendations.trim() && (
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
