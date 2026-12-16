"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminClient, listAll, type Client, type ContentPost, type Lead } from "@/lib/admin/client";
import { NETWORKS, POST_STATUSES, findOption, formatDate, money, toISODate } from "@/lib/admin/constants";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/admin/ui";

export default function AdminHome() {
  const [clients, setClients] = useState<Client[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [loading, setLoading] = useState(true);

  const [{ today, in7 }] = useState(() => {
    const now = new Date();
    const week = new Date(now);
    week.setDate(now.getDate() + 7);
    return { today: toISODate(now), in7: toISODate(week) };
  });

  useEffect(() => {
    Promise.all([
      listAll((nextToken) => adminClient.models.Client.list({ nextToken })),
      listAll((nextToken) => adminClient.models.ContactSubmission.list({ nextToken })),
      listAll((nextToken) =>
        adminClient.models.ContentPost.list({
          filter: { date: { between: [today, in7] } },
          nextToken,
        })
      ),
    ]).then(([c, l, p]) => {
      setClients(c);
      setLeads(l);
      setPosts(p.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))));
      setLoading(false);
    });
  }, [today, in7]);

  const active = clients.filter((c) => (c.status ?? "activo") === "activo");
  const mrr = active.reduce((s, c) => s + (c.monthlyFee ?? 0), 0);
  const newLeads = leads.filter((l) => (l.status ?? "nuevo") === "nuevo");
  const followUps = leads
    .filter(
      (l) =>
        l.followUpDate &&
        l.followUpDate <= today &&
        !["ganado", "perdido"].includes(l.status ?? "nuevo")
    )
    .sort((a, b) => (a.followUpDate ?? "").localeCompare(b.followUpDate ?? ""));
  const pendingApproval = posts.filter((p) => p.status === "aprobacion");
  const notReady = posts.filter((p) => ["idea", "diseno"].includes(p.status));
  const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? "";

  if (loading) return <Empty>Cargando resumen...</Empty>;

  return (
    <>
      <PageHeader title="Resumen" subtitle="Lo que necesita atención hoy." />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Clientes activos" value={active.length} />
        <Stat label="Ingreso mensual" value={money(mrr)} hint="Mensualidades de clientes activos" />
        <Stat label="Leads nuevos" value={newLeads.length} hint="Sin contactar todavía" />
        <Stat
          label="Posts próximos 7 días"
          value={posts.length}
          hint={notReady.length ? `${notReady.length} todavía sin terminar` : "Todo en orden"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Próximas publicaciones</h2>
            <Link href="/admin/contenido" className="text-xs text-azul hover:underline">
              Ver calendario →
            </Link>
          </div>
          {posts.length === 0 ? (
            <Empty>No hay nada programado esta semana.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-ink/10">
              {posts.slice(0, 10).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-16 shrink-0 font-mono text-xs text-ink/50">
                    {p.date === today ? "Hoy" : formatDate(p.date).replace(/ de \d{4}|\s\d{4}/, "")}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <b>{clientName(p.clientId)}</b> · {p.title}
                  </span>
                  <Badge option={findOption(NETWORKS, p.network)} />
                  <Badge option={findOption(POST_STATUSES, p.status)} />
                </li>
              ))}
            </ul>
          )}
          {pendingApproval.length > 0 && (
            <p className="mt-3 text-xs text-violet-700">
              {pendingApproval.length} publicación(es) esperando aprobación del cliente.
            </p>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Seguimientos de leads</h2>
            <Link href="/admin/leads" className="text-xs text-azul hover:underline">
              Ver leads →
            </Link>
          </div>
          {followUps.length === 0 && newLeads.length === 0 ? (
            <Empty>Sin pendientes de ventas.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-ink/10">
              {followUps.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <b>{l.name}</b> {l.company ? `· ${l.company}` : ""}
                  </span>
                  <span className={`text-xs ${l.followUpDate! < today ? "text-red-600" : "text-ink/50"}`}>
                    {l.followUpDate === today ? "Hoy" : `Vencido ${formatDate(l.followUpDate)}`}
                  </span>
                </li>
              ))}
              {newLeads
                .filter((l) => !followUps.includes(l))
                .slice(0, 8)
                .map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                    <span>
                      <b>{l.name}</b> <span className="text-ink/50">· nuevo</span>
                    </span>
                    <span className="text-xs text-ink/50">
                      {new Date(l.createdAt).toLocaleDateString("es-MX")}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
