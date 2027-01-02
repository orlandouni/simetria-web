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
import { NETWORKS, monthKey, monthLabel, toISODate } from "@/lib/admin/constants";
import { Button, Card, Empty, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { canEditReports, useSession } from "@/lib/admin/session";
import ActivityReports from "@/components/admin/ActivityReports";
import ReportPreview from "@/components/ReportPreview";
import { ReportHistory, ReportsByClient } from "@/components/admin/ReportHistory";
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
  const canEdit = canEditReports(session);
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
  const [view, setView] = useState<"historial" | "capturar" | "actividades">("historial");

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
    const map: Record<string, number> = {};
    published.forEach((p) => (map[p.network] = (map[p.network] ?? 0) + 1));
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

  async function toggleVisible() {
    if (!report) return;
    const { errors } = await adminClient.models.MonthlyReport.update({
      id: report.id,
      visibleToClient: !report.visibleToClient,
    });
    if (errors) alert("Error al guardar: " + errorMessage(errors));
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
        subtitle={
          canEdit
            ? "Historial de cada cliente: sube reportes en PDF o captura las métricas del mes."
            : "Historial de reportes de cada cliente."
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3 print:hidden">
        <select
          value={clientId}
          onChange={(e) => router.replace(e.target.value ? `/admin/reportes?cliente=${e.target.value}` : "/admin/reportes")}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {clientId && (
            <div className="flex gap-2">
              {(
                [
                  ["historial", "Historial"],
                  ["capturar", canEdit ? "Capturar mes" : "Ver por mes"],
                  // Junta tareas completadas de todos, que solo ven admin y desarrollador
                  ...(session.canAssign ? ([["actividades", "Actividades"]] as const) : []),
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={`rounded-full border px-4 py-1.5 text-sm ${
                    view === v ? "border-azul bg-azul text-paper" : "border-ink/15 bg-card text-ink/70"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
        )}
        {clientId && view === "capturar" && (
          <div className="flex items-center gap-1">
            <button onClick={() => shiftMonth(-1)} aria-label="Mes anterior" className="rounded p-2 hover:bg-ink/5">
              <ChevronLeft size={18} />
            </button>
            <span className="min-w-40 text-center font-display font-bold text-ink">{monthLabel(month)}</span>
            <button onClick={() => shiftMonth(1)} aria-label="Mes siguiente" className="rounded p-2 hover:bg-ink/5">
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      {!clientId ? (
        <ReportsByClient
          clients={clients}
          onOpen={(id) => {
            setView("historial");
            router.replace(`/admin/reportes?cliente=${id}`);
          }}
        />
      ) : !client ? (
        <Empty>Cargando...</Empty>
      ) : view === "actividades" && session.canAssign ? (
        <ActivityReports key={client.id} client={client} />
      ) : view === "historial" ? (
        <ReportHistory
          key={client.id}
          client={client}
          reports={reports.filter((r) => r.clientId === client.id)}
          onOpenReport={(m) => {
            setMonth(m);
            setView("capturar");
          }}
        />
      ) : !canEdit && !report ? (
        <Empty>No hay reporte capturado de {monthLabel(month)}. Revisa el historial por si está en PDF.</Empty>
      ) : (
        <div className={`mt-6 grid gap-6 print:mt-0 print:block ${canEdit ? "xl:grid-cols-2" : "max-w-3xl"}`}>
          {!canEdit && (
            <div className="print:hidden">
              <Button variant="ghost" onClick={() => window.print()}>
                <span className="flex items-center gap-1">
                  <Printer size={14} /> Descargar PDF
                </span>
              </Button>
            </div>
          )}
          {/* -------- Captura -------- */}
          {canEdit && (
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
                  <Button variant="ghost" onClick={toggleVisible}>
                    {report.visibleToClient ? "Quitar del portal" : "Mostrar en el portal"}
                  </Button>
                )}
                {report && (
                  <Button variant="danger" onClick={handleDelete}>
                    Eliminar
                  </Button>
                )}
                {savedAt && <span className="text-xs text-ink/50">Guardado a las {savedAt}</span>}
              </div>
              <p className="text-xs text-ink/40">
                {report?.visibleToClient
                  ? "El cliente ya ve este reporte en su portal; lo que guardes aquí se actualiza ahí. "
                  : "El cliente no ve este reporte hasta que lo muestres en el portal. "}
                Para el PDF: en la ventana de impresión elige “Guardar como PDF”.
              </p>
            </div>
          )}

          {/* -------- Vista previa / PDF -------- */}
          <ReportPreview
            clientName={client.name}
            month={month}
            rows={rows.map((r) => ({
              network: r.network,
              followersStart: toInt(r.followersStart),
              followersEnd: toInt(r.followersEnd),
              reach: toInt(r.reach),
              impressions: toInt(r.impressions),
              interactions: toInt(r.interactions),
              source: r.source,
            }))}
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
