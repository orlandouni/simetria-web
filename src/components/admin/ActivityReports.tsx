"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ClipboardList, Plus, Printer, Send, Trash2 } from "lucide-react";
import { adminClient, errorMessage, type ActivityReport, type Client } from "@/lib/admin/client";
import { NETWORKS, formatDate, labelOf, monthKey, toISODate } from "@/lib/admin/constants";
import { ACTIVITY_KINDS, activityEmail, groupActivities, periodLabel, type ActivityItem } from "@/lib/activities";
import { useSession } from "@/lib/admin/session";
import { Button, Card, Empty, Field, inputClass } from "@/components/admin/ui";
import ActivityReportDoc from "@/components/ActivityReportDoc";

type Row = ActivityItem & { id: string; include: boolean; hint?: string };

/** Como listAll, pero si algo falla se detiene: un reporte a medias no se debe mandar. */
async function listStrict<T>(
  fetchPage: (nextToken?: string | null) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  let token: string | null | undefined;
  do {
    const res = await fetchPage(token);
    if (res.errors) throw res.errors;
    all.push(...res.data.filter(Boolean));
    token = res.nextToken;
  } while (token);
  return all;
}

const localDay = (iso: string) => toISODate(new Date(iso));

/** Junta lo hecho para el cliente en el periodo, de todas las personas del equipo. */
async function collect(clientId: string, from: string, to: string): Promise<Row[]> {
  const filter = { clientId: { eq: clientId } };
  const [posts, tasks, galleries, tickets, team] = await Promise.all([
    listStrict((nextToken) =>
      adminClient.models.ContentPost.list({ filter: { ...filter, date: { between: [from, to] } }, nextToken })
    ),
    listStrict((nextToken) => adminClient.models.Task.list({ filter, nextToken })),
    listStrict((nextToken) => adminClient.models.PhotoGallery.list({ filter, nextToken })),
    listStrict((nextToken) => adminClient.models.Ticket.list({ filter, nextToken })),
    listStrict((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
  ]);
  const inPeriod = (day?: string | null): day is string => !!day && day >= from && day <= to;
  const nameOf = (id?: string | null) => team.find((m) => m.id === id)?.name ?? null;
  const rows: Row[] = [];

  const done = tasks.filter((t) => t.status === "completada");
  const published = posts.filter((p) => p.status === "publicado");
  for (const p of published) {
    const people = [...new Set(done.filter((t) => t.postId === p.id).map((t) => nameOf(t.assigneeId)))];
    rows.push({
      id: p.id,
      kind: "publicacion",
      date: p.date,
      title: p.title,
      detail: [labelOf(NETWORKS, p.network), p.format].filter(Boolean).join(" · "),
      person: people.filter(Boolean).join(", ") || null,
      include: true,
    });
  }

  const shoots = galleries
    .filter((g) => g.status !== "borrador")
    .map((g) => ({ g, day: g.shootDate ?? (g.publishedAt ? localDay(g.publishedAt) : null) }))
    .filter((x) => inPeriod(x.day));
  for (const { g, day } of shoots) {
    const count = (g.photos ?? []).filter(Boolean).length;
    rows.push({
      id: g.id,
      kind: "fotoshoot",
      date: day!,
      title: g.title,
      detail: count === 0 ? null : count === 1 ? "1 foto entregada" : `${count} fotos entregadas`,
      person: nameOf(tasks.find((t) => t.id === g.taskId)?.assigneeId),
      include: true,
    });
  }

  for (const t of done) {
    const day = t.completedAt ? localDay(t.completedAt) : t.dueDate;
    if (!inPeriod(day)) continue;
    // Lo que ya sale como publicación o fotoshoot no se cuenta dos veces
    const repeated = t.postId && published.some((p) => p.id === t.postId)
      ? "Ya va incluida en su publicación"
      : shoots.some((x) => x.g.taskId === t.id)
        ? "Ya va incluida en su fotoshoot"
        : undefined;
    rows.push({
      id: t.id,
      kind: t.type ?? "otro",
      date: day,
      title: t.title,
      detail: t.network ? labelOf(NETWORKS, t.network) : null,
      person: nameOf(t.assigneeId),
      include: !repeated,
      hint: repeated,
    });
  }

  for (const t of tickets) {
    const day = t.resolvedAt ? localDay(t.resolvedAt) : null;
    if (t.status !== "resuelto" || !inPeriod(day)) continue;
    rows.push({
      id: t.id,
      kind: "soporte",
      date: day,
      title: t.title,
      detail: null,
      person: nameOf(t.assigneeId),
      include: true,
    });
  }
  return rows;
}

const itemsOf = (r: ActivityReport) => (r.items ?? []).filter((i): i is NonNullable<typeof i> => !!i);

/** Reportes de actividades de un cliente: los ya mandados y el armado de uno nuevo. */
export default function ActivityReports({ client }: { client: Client }) {
  const [reports, setReports] = useState<ActivityReport[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<ActivityReport | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await listStrict((nextToken) =>
        adminClient.models.ActivityReport.list({ filter: { clientId: { eq: client.id } }, nextToken })
      );
      setReports(data.sort((a, b) => b.to.localeCompare(a.to) || b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [client.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function handleDelete(r: ActivityReport) {
    if (!confirm(`¿Eliminar el reporte de ${periodLabel(r.from, r.to)}? El cliente deja de verlo en su portal.`)) return;
    const { errors } = await adminClient.models.ActivityReport.delete({ id: r.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else await load();
  }

  if (open === "new") {
    return (
      <Builder
        client={client}
        onBack={() => setOpen(null)}
        onSent={() => {
          setOpen(null);
          load();
        }}
      />
    );
  }
  if (open) {
    return (
      <div className="mt-6 max-w-3xl print:mt-0 print:max-w-none">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <BackButton onClick={() => setOpen(null)} />
          <PrintButton />
        </div>
        <ActivityReportDoc
          clientName={client.name}
          from={open.from}
          to={open.to}
          message={open.message}
          items={itemsOf(open)}
        />
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink/60">Todo lo que el equipo hizo para {client.name}, en un solo reporte.</p>
        <Button onClick={() => setOpen("new")}>
          <span className="flex items-center gap-1">
            <Plus size={14} /> Nuevo reporte
          </span>
        </Button>
      </div>
      {error ? (
        <Empty>No se pudieron cargar los reportes: {error}</Empty>
      ) : !reports ? (
        <Empty>Cargando reportes...</Empty>
      ) : reports.length === 0 ? (
        <Empty>Todavía no le has mandado reportes de actividades a {client.name}.</Empty>
      ) : (
        <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {reports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <ClipboardList size={18} className="shrink-0 text-azul" />
              <button onClick={() => setOpen(r)} className="min-w-0 flex-1 text-left hover:underline">
                <span className="block font-medium text-ink">{periodLabel(r.from, r.to)}</span>
                <span className="block break-words text-xs text-ink/50">
                  {itemsOf(r).length} actividades · mandado el {formatDate(localDay(r.createdAt))}
                  {r.createdBy ? ` por ${r.createdBy}` : ""}
                  {r.emailedTo ? ` · correo a ${r.emailedTo}` : " · solo en el portal"}
                </span>
              </button>
              <button
                onClick={() => handleDelete(r)}
                aria-label={`Eliminar reporte de ${periodLabel(r.from, r.to)}`}
                className="rounded p-1.5 text-ink/40 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
      <ArrowLeft size={16} /> Reportes de actividades
    </button>
  );
}

function PrintButton() {
  return (
    <Button variant="ghost" onClick={() => window.print()}>
      <span className="flex items-center gap-1">
        <Printer size={14} /> Descargar PDF
      </span>
    </Button>
  );
}

function Builder({ client, onBack, onSent }: { client: Client; onBack: () => void; onSent: () => void }) {
  const session = useSession();
  const now = new Date();
  // Por defecto el mes pasado, que es el que normalmente se reporta
  const [from, setFrom] = useState(`${monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))}-01`);
  const [to, setTo] = useState(toISODate(new Date(now.getFullYear(), now.getMonth(), 0)));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [showPeople, setShowPeople] = useState(false);
  const [message, setMessage] = useState("");
  const [byEmail, setByEmail] = useState(!!client.email);
  const [email, setEmail] = useState(client.email ?? "");
  const [sending, setSending] = useState(false);

  const validPeriod = !!from && !!to && from <= to;

  useEffect(() => {
    let current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(null);
    setError("");
    if (!validPeriod) return;
    collect(client.id, from, to)
      .then((r) => current && setRows(r))
      .catch((err) => current && setError(errorMessage(err)));
    return () => {
      current = false;
    };
  }, [client.id, from, to, validPeriod]);

  const update = (id: string, patch: Partial<Row>) =>
    setRows((prev) => prev && prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const items: ActivityItem[] = (rows ?? [])
    .filter((r) => r.include && r.title.trim())
    .map((r) => ({
      kind: r.kind,
      date: r.date,
      title: r.title.trim(),
      detail: r.detail || null,
      // Sin la casilla, los nombres ni siquiera se guardan en el reporte
      person: showPeople ? r.person || null : null,
    }));

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) return;
    const to_ = email.trim();
    setSending(true);
    try {
      const report = { from, to, message: message.trim() || null, items };
      const { data, errors } = await adminClient.models.ActivityReport.create({
        clientId: client.id,
        ...report,
        createdBy: session.memberName || session.email,
      });
      if (errors || !data) throw errors ?? new Error("No se guardó el reporte");
      if (byEmail) {
        try {
          const res = await adminClient.mutations.sendEmail({ to: to_, ...activityEmail(report, client) });
          if (res.errors) throw res.errors;
          await adminClient.models.ActivityReport.update({ id: data.id, emailedTo: to_ });
        } catch (err) {
          alert("El reporte ya está en el portal del cliente, pero el correo no salió: " + errorMessage(err));
        }
      }
      onSent();
    } catch (err) {
      alert("No se pudo mandar: " + errorMessage(err));
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSend} className="mt-6 print:mt-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackButton onClick={onBack} />
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Desde">
            <input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Hasta">
            <input type="date" required value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      {!validPeriod ? (
        <Empty>Revisa las fechas: &quot;Desde&quot; tiene que ser antes que &quot;Hasta&quot;.</Empty>
      ) : error ? (
        <Empty>No se pudieron juntar las actividades: {error}</Empty>
      ) : !rows ? (
        <Empty>Juntando actividades...</Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2 print:block">
          <div className="space-y-4 print:hidden">
            <Card>
              <p className="text-sm text-ink/60">
                {rows.length === 0
                  ? "No hay publicaciones, tareas, fotoshoots ni tickets terminados en este periodo. Puedes agregar actividades a mano."
                  : "Quita lo que no quieras mostrar y corrige los títulos: el cliente los ve como están aquí."}
              </p>
              {groupActivities(rows).map((g) => (
                <div key={g.value} className="mt-5">
                  <h3 className="font-display font-bold text-ink">{g.label}</h3>
                  {g.items.map((r) => (
                    <div key={r.id} className="mt-2 flex items-start gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Incluir ${r.title || "actividad"}`}
                        checked={r.include}
                        onChange={(e) => update(r.id, { include: e.target.checked })}
                        className="mt-3"
                      />
                      <div className="min-w-0 flex-1">
                        <input
                          aria-label="Título de la actividad"
                          value={r.title}
                          placeholder="¿Qué se hizo?"
                          onChange={(e) => update(r.id, { title: e.target.value })}
                          className={`${inputClass} mt-0 ${r.include ? "" : "opacity-50"}`}
                        />
                        <p className="mt-0.5 text-xs text-ink/50">
                          {[formatDate(r.date), r.detail, r.person, r.hint].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              <AddActivity
                key={`${from}${to}`}
                from={from}
                to={to}
                onAdd={(item) =>
                  setRows((prev) => [...(prev ?? []), { ...item, id: `manual-${Date.now()}`, include: true }])
                }
              />
            </Card>

            <Card className="space-y-4">
              <Field label="Mensaje para el cliente (opcional)">
                <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} />
              </Field>
              <label className="flex items-center gap-2 text-sm text-ink/80">
                <input type="checkbox" checked={showPeople} onChange={(e) => setShowPeople(e.target.checked)} />
                Mostrarle al cliente quién hizo cada actividad
              </label>
              <label className="flex items-center gap-2 text-sm text-ink/80">
                <input type="checkbox" checked={byEmail} onChange={(e) => setByEmail(e.target.checked)} />
                Mandarlo también por correo
              </label>
              {byEmail && (
                <Field label="Correo del cliente">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </Field>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={sending || items.length === 0}>
                  <span className="flex items-center gap-1">
                    <Send size={14} /> {sending ? "Mandando..." : "Mandar al cliente"}
                  </span>
                </Button>
                <Button type="button" variant="ghost" onClick={() => window.print()}>
                  <span className="flex items-center gap-1">
                    <Printer size={14} /> Descargar PDF
                  </span>
                </Button>
              </div>
              <p className="text-xs text-ink/50">
                Al mandarlo aparece en la sección Reportes de su portal{byEmail ? " y le llega por correo" : ""}.
              </p>
            </Card>
          </div>

          <ActivityReportDoc clientName={client.name} from={from} to={to} message={message} items={items} />
        </div>
      )}
    </form>
  );
}

function AddActivity({ from, to, onAdd }: { from: string; to: string; onAdd: (item: ActivityItem) => void }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("otro");
  const [date, setDate] = useState(to);
  function add() {
    if (!title.trim() || !date) return;
    onAdd({ kind, date, title: title.trim() });
    setTitle("");
  }
  return (
    <div className="mt-6 border-t border-ink/10 pt-4">
      <p className="text-sm font-medium text-ink">Agregar algo que no está registrado</p>
      <input
        aria-label="Actividad nueva"
        value={title}
        placeholder="¿Qué se hizo?"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          // Enter agrega la actividad en lugar de mandar el reporte
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
        className={inputClass}
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)} className={`${inputClass} mt-0`}>
          {ACTIVITY_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Fecha"
          min={from}
          max={to}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={`${inputClass} mt-0`}
        />
      </div>
      <Button type="button" variant="ghost" className="mt-2" onClick={add} disabled={!title.trim() || !date}>
        Agregar
      </Button>
    </div>
  );
}
