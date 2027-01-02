"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { remove } from "aws-amplify/storage";
import { CalendarDays, BarChart3, Pencil, Trash2, Plus, KeyRound, FileSignature } from "lucide-react";
import { adminClient, errorMessage, listAll, listClients, type Client } from "@/lib/admin/client";
import { useSession } from "@/lib/admin/session";
import { CLIENT_STATUSES, SERVICES, findOption, formatDate, labelOf, money } from "@/lib/admin/constants";
import ClientForm, { draftFromClient, emptyClientDraft } from "@/components/admin/ClientForm";
import PortalAccessModal from "@/components/admin/PortalAccessModal";
import { Badge, Button, Card, Empty, Modal, PageHeader, Stat, inputClass } from "@/components/admin/ui";

export default function ClientesPage() {
  const session = useSession();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("activo");
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  const [portalFor, setPortalFor] = useState<Client | null>(null);

  async function load() {
    setClients(await listClients(session.isAdmin));
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(
      (c) =>
        (statusFilter === "todos" || (c.status ?? "activo") === statusFilter) &&
        (!q ||
          [c.name, c.contactName, c.instagram, c.tiktok, c.industry]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(q)))
    );
  }, [clients, search, statusFilter]);

  const active = clients.filter((c) => (c.status ?? "activo") === "activo");
  const mrr = active.reduce((sum, c) => sum + (c.monthlyFee ?? 0), 0);
  const postsMonth = active.reduce((sum, c) => sum + (c.postsPerMonth ?? 0), 0);

  async function handleDelete(c: Client) {
    if (
      !confirm(
        `¿Eliminar a "${c.name}"? También se borran sus publicaciones del calendario y sus reportes, incluidos los PDF. Esto no se puede deshacer.\n\nSi solo dejó de trabajar con ustedes, mejor cámbialo a "Terminado".`
      )
    )
      return;
    try {
      const [posts, reports, reportFiles, activityReports] = await Promise.all([
        listAll((nextToken) =>
          adminClient.models.ContentPost.list({ filter: { clientId: { eq: c.id } }, nextToken })
        ),
        listAll((nextToken) =>
          adminClient.models.MonthlyReport.list({ filter: { clientId: { eq: c.id } }, nextToken })
        ),
        listAll((nextToken) =>
          adminClient.models.ReportFile.list({ filter: { clientId: { eq: c.id } }, nextToken })
        ),
        session.canAssign
          ? listAll((nextToken) =>
              adminClient.models.ActivityReport.list({ filter: { clientId: { eq: c.id } }, nextToken })
            )
          : [],
      ]);
      await Promise.all([
        ...posts.map((p) => adminClient.models.ContentPost.delete({ id: p.id })),
        ...reports.map((r) => adminClient.models.MonthlyReport.delete({ id: r.id })),
        ...activityReports.map((r) => adminClient.models.ActivityReport.delete({ id: r.id })),
        ...reportFiles.map(async (f) => {
          await adminClient.models.ReportFile.delete({ id: f.id });
          await remove({ path: f.path }).catch(() => {});
        }),
      ]);
      const { errors } = await adminClient.models.Client.delete({ id: c.id });
      if (errors) throw errors;
      await load();
    } catch (err) {
      alert("Error al eliminar: " + errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Clientes"
        subtitle="Marcas que manejan, su plan y sus redes."
        actions={
          session.isAdmin && (
          <Button onClick={() => setEditing("new")}>
            <span className="flex items-center gap-1">
              <Plus size={14} /> Nuevo cliente
            </span>
          </Button>
          )
        }
      />

      {session.isAdmin && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Stat label="Clientes activos" value={active.length} />
          <Stat label="Ingreso mensual recurrente" value={money(mrr)} hint="Suma de mensualidades de clientes activos" />
          <Stat label="Publicaciones al mes" value={postsMonth} hint="Comprometidas en los planes activos" />
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <input
          placeholder="Buscar por nombre, contacto o @usuario"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} mt-0 max-w-sm`}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="todos">Todos</option>
          {CLIENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {loading ? (
          <Empty>Cargando clientes...</Empty>
        ) : filtered.length === 0 ? (
          <div className="lg:col-span-2">
            <Empty>
              {clients.length === 0
                ? "Todavía no hay clientes. Crea el primero o convierte un lead ganado."
                : "Ningún cliente coincide con el filtro."}
            </Empty>
          </div>
        ) : (
          filtered.map((c) => (
            <Card key={c.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-ink">{c.name}</h3>
                    <Badge option={findOption(CLIENT_STATUSES, c.status)} />
                  </div>
                  <p className="text-sm text-ink/60">
                    {[c.contactName, c.industry].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {session.isAdmin && (
                <div className="flex shrink-0 gap-1">
                  <button
                    onClick={() => setEditing(c)}
                    aria-label="Editar"
                    className="rounded p-1.5 text-ink/50 hover:bg-ink/5 hover:text-ink"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => handleDelete(c)}
                    aria-label="Eliminar"
                    className="rounded p-1.5 text-ink/50 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {session.isAdmin && (
                  <div>
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Mensualidad</dt>
                    <dd className="text-ink">
                      {c.monthlyFee != null ? money(c.monthlyFee) : "—"}
                      {c.billingDay ? <span className="text-xs text-ink/40"> · día {c.billingDay}</span> : null}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Posts al mes</dt>
                  <dd className="text-ink">{c.postsPerMonth ?? "—"}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Plan</dt>
                  <dd className="text-ink">{c.plan || "—"}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Redes</dt>
                  <dd className="flex flex-wrap gap-x-3 text-azul">
                    {c.instagram && (
                      <a href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noreferrer" className="hover:underline">
                        IG @{c.instagram}
                      </a>
                    )}
                    {c.tiktok && (
                      <a href={`https://tiktok.com/@${c.tiktok}`} target="_blank" rel="noreferrer" className="hover:underline">
                        TikTok @{c.tiktok}
                      </a>
                    )}
                    {c.facebook && <span className="text-ink/70">FB {c.facebook}</span>}
                    {!c.instagram && !c.tiktok && !c.facebook && <span className="text-ink/40">—</span>}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Contacto</dt>
                  <dd className="flex flex-wrap gap-x-3">
                    {c.email && (
                      <a href={`mailto:${c.email}`} className="text-azul hover:underline">
                        {c.email}
                      </a>
                    )}
                    {c.phone && (
                      <a
                        href={`https://wa.me/${c.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-azul hover:underline"
                      >
                        WhatsApp {c.phone}
                      </a>
                    )}
                    {!c.email && !c.phone && <span className="text-ink/40">—</span>}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-ink/40">
                {(c.services ?? []).map((s) => labelOf(SERVICES, s)).join(", ")}
                {c.startDate ? ` · Cliente desde ${formatDate(c.startDate)}` : ""}
                {session.isAdmin && c.contractEndDate ? ` · Renueva ${formatDate(c.contractEndDate)}` : ""}
              </p>
              {c.notes && <p className="mt-2 whitespace-pre-line text-sm text-ink/60">{c.notes}</p>}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-4">
                <Link
                  href={`/admin/contenido?cliente=${c.id}`}
                  className="flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs text-ink/70 hover:border-azul hover:text-azul"
                >
                  <CalendarDays size={14} /> Calendario
                </Link>
                <Link
                  href={`/admin/reportes?cliente=${c.id}`}
                  className="flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs text-ink/70 hover:border-azul hover:text-azul"
                >
                  <BarChart3 size={14} /> Reportes
                </Link>
                {session.isAdmin && (
                  <Link
                    href={`/admin/contratos?cliente=${c.id}`}
                    className="flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs text-ink/70 hover:border-azul hover:text-azul"
                  >
                    <FileSignature size={14} /> Contratos
                  </Link>
                )}
                {session.isAdmin && (
                  <button
                    onClick={() => setPortalFor(c)}
                    className="flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs text-ink/70 hover:border-azul hover:text-azul"
                  >
                    <KeyRound size={14} /> Portal del cliente
                  </button>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      {portalFor && <PortalAccessModal client={portalFor} onClose={() => setPortalFor(null)} />}

      {editing && (
        <Modal
          wide
          title={editing === "new" ? "Nuevo cliente" : `Editar ${editing.name}`}
          onClose={() => setEditing(null)}
        >
          <ClientForm
            initial={editing === "new" ? emptyClientDraft() : draftFromClient(editing)}
            clientId={editing === "new" ? undefined : editing.id}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              await load();
            }}
          />
        </Modal>
      )}
    </>
  );
}
