"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  adminClient,
  listAll,
  listClients,
  type Client,
  type ContentPost,
  type Lead,
  type Payment,
  type Task,
  type Ticket,
} from "@/lib/admin/client";
import {
  NETWORKS,
  POST_STATUSES,
  TASK_STATUSES,
  addDays,
  findOption,
  formatDate,
  money,
  monthKey,
  paymentStatus,
  toISODate,
} from "@/lib/admin/constants";
import { isMyTask, useSession } from "@/lib/admin/session";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/admin/ui";

type Data = {
  clients: Client[];
  leads: Lead[];
  posts: ContentPost[];
  tasks: Task[];
  payments: Payment[];
  tickets: Ticket[];
  changes: ContentPost[];
};

export default function AdminHome() {
  const session = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [{ today, in7, in30, month }] = useState(() => {
    const t = toISODate(new Date());
    return { today: t, in7: addDays(t, 7), in30: addDays(t, 30), month: monthKey(new Date()) };
  });

  useEffect(() => {
    const admin = session.isAdmin;
    Promise.all([
      listClients(admin),
      admin
        ? listAll((nextToken) => adminClient.models.ContactSubmission.list({ nextToken }))
        : Promise.resolve([] as Lead[]),
      listAll((nextToken) =>
        adminClient.models.ContentPost.list({ filter: { date: { between: [today, in7] } }, nextToken })
      ),
      listAll((nextToken) => adminClient.models.Task.list({ nextToken })),
      admin
        ? listAll((nextToken) => adminClient.models.Payment.list({ nextToken }))
        : Promise.resolve([] as Payment[]),
      admin
        ? listAll((nextToken) =>
            adminClient.models.Ticket.list({ filter: { status: { ne: "resuelto" } }, nextToken })
          )
        : Promise.resolve([] as Ticket[]),
      admin
        ? listAll((nextToken) =>
            adminClient.models.ContentPost.list({
              filter: { clientApproval: { eq: "cambios" }, status: { eq: "diseno" } },
              nextToken,
            })
          )
        : Promise.resolve([] as ContentPost[]),
    ]).then(([clients, leads, posts, tasks, payments, tickets, changes]) =>
      setData({
        tickets,
        changes,
        clients,
        leads,
        posts: posts.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))),
        tasks,
        payments,
      })
    );
  }, [session.isAdmin, today, in7]);

  if (!data) return <Empty>Cargando resumen...</Empty>;

  const { clients, leads, posts, tasks, payments, tickets, changes } = data;
  const clientName = (id?: string | null) => clients.find((c) => c.id === id)?.name ?? "";
  const myTasks = tasks
    .filter((t) => isMyTask(session, t) && t.status !== "completada")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));

  const upcoming = (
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
                {p.date === today ? "Hoy" : `${p.date.slice(8)}/${p.date.slice(5, 7)}`}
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
    </Card>
  );

  const myTasksCard = (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Mis tareas</h2>
        <Link href="/admin/tareas" className="text-xs text-azul hover:underline">
          Ver tareas →
        </Link>
      </div>
      {myTasks.length === 0 ? (
        <Empty>No tienes tareas pendientes.</Empty>
      ) : (
        <ul className="mt-3 divide-y divide-ink/10">
          {myTasks.slice(0, 8).map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {t.title}
                {t.clientId && <span className="text-ink/50"> · {clientName(t.clientId)}</span>}
              </span>
              {t.dueDate && (
                <span className={`text-xs ${t.dueDate < today ? "font-semibold text-red-600" : "text-ink/50"}`}>
                  {formatDate(t.dueDate)}
                </span>
              )}
              <Badge option={findOption(TASK_STATUSES, t.status)} />
            </li>
          ))}
        </ul>
      )}
      {myTasks.some((t) => t.feedback && t.status === "en_progreso") && (
        <p className="mt-3 text-xs text-red-600">Tienes tareas regresadas con correcciones.</p>
      )}
    </Card>
  );

  // ---------- Vista del equipo ----------
  if (!session.isAdmin) {
    return (
      <>
        <PageHeader title={`Hola, ${session.memberName.split(" ")[0]}`} subtitle="Esto es lo tuyo para hoy." />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {myTasksCard}
          {upcoming}
        </div>
      </>
    );
  }

  // ---------- Vista de admin ----------
  const active = clients.filter((c) => (c.status ?? "activo") === "activo");
  const mrr = active.reduce((s, c) => s + (c.monthlyFee ?? 0), 0);
  const collected = payments
    .filter((p) => p.status === "pagado" && (p.paidDate ?? "").startsWith(month))
    .reduce((s, p) => s + p.amount, 0);
  const overdue = payments
    .filter((p) => paymentStatus(p, today) === "vencido")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueTotal = overdue.reduce((s, p) => s + p.amount, 0);
  const toCollect = payments
    .filter((p) => paymentStatus(p, today) === "pendiente" && p.dueDate.startsWith(month))
    .reduce((s, p) => s + p.amount, 0);
  const renewals = active
    .filter((c) => c.contractEndDate && c.contractEndDate <= in30)
    .sort((a, b) => (a.contractEndDate ?? "").localeCompare(b.contractEndDate ?? ""));
  const toReview = tasks.filter((t) => t.status === "revision");
  const newLeads = leads.filter((l) => (l.status ?? "nuevo") === "nuevo");
  const followUps = leads.filter(
    (l) => l.followUpDate && l.followUpDate <= today && !["ganado", "perdido"].includes(l.status ?? "nuevo")
  );

  return (
    <>
      <PageHeader title="Resumen" subtitle="Lo que necesita atención hoy." />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Cobrado este mes" value={money(collected)} hint={`Por cobrar este mes: ${money(toCollect)}`} />
        <Stat
          label="Vencido"
          value={<span className={overdueTotal > 0 ? "text-red-600" : ""}>{money(overdueTotal)}</span>}
          hint={`${overdue.length} cobro(s) atrasados`}
        />
        <Stat label="Ingreso mensual recurrente" value={money(mrr)} hint={`${active.length} clientes activos`} />
        {session.canAssign ? (
          <Stat
            label="Tareas por revisar"
            value={toReview.length}
            hint={`${newLeads.length} leads nuevos sin contactar`}
          />
        ) : (
          <Stat label="Leads nuevos" value={newLeads.length} hint="Sin contactar" />
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {!session.canAssign && myTasksCard}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Cobros atrasados</h2>
            <Link href="/admin/cobros" className="text-xs text-azul hover:underline">
              Ver cobros →
            </Link>
          </div>
          {overdue.length === 0 ? (
            <Empty>Nadie tiene pagos atrasados.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-ink/10">
              {overdue.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    <b>{clientName(p.clientId)}</b> · {p.concept}
                  </span>
                  <span className="text-xs text-red-600">desde {formatDate(p.dueDate)}</span>
                  <b>{money(p.amount)}</b>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Por renovar (30 días)</h2>
            <Link href="/admin/clientes" className="text-xs text-azul hover:underline">
              Ver clientes →
            </Link>
          </div>
          {renewals.length === 0 ? (
            <Empty>Ningún contrato vence pronto.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-ink/10">
              {renewals.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    <b>{c.name}</b> · {money(c.monthlyFee)}/mes
                  </span>
                  <span className={`text-xs ${(c.contractEndDate ?? "") < today ? "text-red-600" : "text-ink/50"}`}>
                    {(c.contractEndDate ?? "") < today ? "Venció " : ""}
                    {formatDate(c.contractEndDate)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {session.canAssign && (
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Tareas por revisar</h2>
              <Link href="/admin/tareas" className="text-xs text-azul hover:underline">
                Ver tareas →
              </Link>
            </div>
            {toReview.length === 0 ? (
              <Empty>Nada por revisar.</Empty>
            ) : (
              <ul className="mt-3 divide-y divide-ink/10">
                {toReview.slice(0, 8).map((t) => (
                  <li key={t.id} className="py-2 text-sm">
                    <b>{t.title}</b>
                    {t.extra && <span className="ml-2 text-xs text-azul">Extra</span>}
                    {t.clientId && <span className="text-ink/50"> · {clientName(t.clientId)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {upcoming}

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Ventas</h2>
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
                    Seguimiento {l.followUpDate === today ? "hoy" : formatDate(l.followUpDate)}
                  </span>
                </li>
              ))}
              {newLeads
                .filter((l) => !followUps.includes(l))
                .slice(0, 6)
                .map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                    <span>
                      <b>{l.name}</b> <span className="text-ink/50">· nuevo</span>
                    </span>
                    <span className="text-xs text-ink/50">{new Date(l.createdAt).toLocaleDateString("es-MX")}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="font-display text-lg font-bold">Desde el portal de clientes</h2>
          {(() => {
            const receipts = payments.filter((p) => p.receiptPath && p.status === "pendiente");
            const portalTickets = tickets.filter((t) => t.fromPortal && t.status === "abierto");
            if (receipts.length + portalTickets.length + changes.length === 0)
              return <Empty>Nada nuevo de tus clientes.</Empty>;
            return (
              <ul className="mt-3 divide-y divide-ink/10 text-sm">
                {receipts.map((p) => (
                  <li key={p.id} className="py-2">
                    <Link href="/admin/cobros" className="hover:underline">
                      💳 <b>{clientName(p.clientId)}</b> subió comprobante de {p.concept} ({money(p.amount)})
                    </Link>
                  </li>
                ))}
                {changes.map((p) => (
                  <li key={p.id} className="py-2">
                    <Link href={`/admin/contenido?cliente=${p.clientId}`} className="hover:underline">
                      ✏️ <b>{clientName(p.clientId)}</b> pidió cambios en &quot;{p.title}&quot;
                    </Link>
                  </li>
                ))}
                {portalTickets.map((t) => (
                  <li key={t.id} className="py-2">
                    <Link href="/admin/proyectos" className="hover:underline">
                      🎫 <b>{clientName(t.clientId)}</b> abrió el ticket &quot;{t.title}&quot;
                    </Link>
                  </li>
                ))}
              </ul>
            );
          })()}
        </Card>

        {session.canAssign && myTasks.length > 0 && myTasksCard}
      </div>
    </>
  );
}
