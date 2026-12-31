"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type Project,
  type TeamMember,
  type Ticket,
  type TicketComment,
} from "@/lib/admin/client";
import {
  PRIORITIES,
  PROJECT_KINDS,
  PROJECT_STATUSES,
  TICKET_KINDS,
  TICKET_STATUSES,
  findOption,
  formatDate,
  labelOf,
  money,
  toISODate,
} from "@/lib/admin/constants";
import { useSession } from "@/lib/admin/session";
import { Badge, Button, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

type Tab = "proyectos" | "tickets";

export default function ProyectosPage() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("proyectos");
  const [projects, setProjects] = useState<Project[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState("todos");
  const [editingProject, setEditingProject] = useState<Project | "new" | null>(null);
  const [openTicket, setOpenTicket] = useState<Ticket | "new" | null>(null);
  const [today] = useState(() => toISODate(new Date()));

  const load = useCallback(async () => {
    const [p, t, c, m] = await Promise.all([
      listAll((nextToken) =>
        session.isAdmin
          ? adminClient.models.Project.list({ nextToken })
          : (adminClient.models.Project.list({
              nextToken,
              selectionSet: [
                "id",
                "clientId",
                "name",
                "kind",
                "status",
                "url",
                "stagingUrl",
                "description",
                "startDate",
                "dueDate",
                "progress",
                "visibleToClient",
                "createdAt",
                "updatedAt",
              ],
            }) as unknown as ReturnType<typeof adminClient.models.Project.list>)
      ),
      listAll((nextToken) => adminClient.models.Ticket.list({ nextToken })),
      listClients(session.isAdmin),
      listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
    ]);
    setProjects(p);
    setTickets(t.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setClients(c);
    setMembers(m.filter((x) => x.active !== false));
    setLoading(false);
  }, [session.isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const fp = projects.filter((p) => clientFilter === "todos" || p.clientId === clientFilter);
  const ft = tickets.filter((t) => clientFilter === "todos" || t.clientId === clientFilter);
  const openTickets = tickets.filter((t) => t.status !== "resuelto").length;

  async function moveProject(p: Project, status: string) {
    setProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, status } : x)));
    const { errors } = await adminClient.models.Project.update({ id: p.id, status });
    if (errors) {
      alert("Error: " + errorMessage(errors));
      load();
    }
  }

  async function moveTicket(t: Ticket, status: string) {
    setTickets((prev) => prev.map((x) => (x.id === t.id ? { ...x, status } : x)));
    const { errors } = await adminClient.models.Ticket.update({
      id: t.id,
      status,
      resolvedAt: status === "resuelto" ? new Date().toISOString() : null,
    });
    if (errors) {
      alert("Error: " + errorMessage(errors));
      load();
    }
  }

  return (
    <>
      <PageHeader
        title="Proyectos y tickets"
        subtitle={`${projects.filter((p) => !["publicado", "pausado"].includes(p.status)).length} proyectos en curso · ${openTickets} tickets abiertos`}
        actions={
          tab === "proyectos" ? (
            session.isAdmin && (
              <Button onClick={() => setEditingProject("new")}>
                <span className="flex items-center gap-1">
                  <Plus size={14} /> Nuevo proyecto
                </span>
              </Button>
            )
          ) : (
            session.isAdmin && (
              <Button onClick={() => setOpenTicket("new")}>
                <span className="flex items-center gap-1">
                  <Plus size={14} /> Nuevo ticket
                </span>
              </Button>
            )
          )
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-ink/15 p-0.5">
          {(
            [
              ["proyectos", `Proyectos (${projects.length})`],
              ["tickets", `Tickets (${openTickets} abiertos)`],
            ] as [Tab, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setTab(v)}
              className={`rounded-full px-3 py-1 text-xs ${tab === v ? "bg-ink text-paper" : "text-ink/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="todos">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Empty>Cargando...</Empty>
      ) : tab === "proyectos" ? (
        <Board
          columns={PROJECT_STATUSES}
          items={fp}
          statusOf={(p) => p.status}
          render={(p) => {
            const overdue = p.dueDate && p.dueDate < today && !["publicado", "pausado"].includes(p.status);
            return (
              <article
                key={p.id}
                onClick={() => session.isAdmin && setEditingProject(p)}
                className={`rounded-sm border border-ink/10 bg-card p-4 shadow-sm ${
                  session.isAdmin ? "cursor-pointer hover:border-azul/50" : ""
                }`}
              >
                <p className="font-display font-bold text-ink">{p.name}</p>
                <p className="text-xs text-ink/60">
                  {clientById.get(p.clientId)?.name} · {labelOf(PROJECT_KINDS, p.kind ?? "web")}
                </p>
                {p.progress != null && (
                  <div className="mt-2 h-1.5 w-full rounded-full bg-ink/10">
                    <div className="h-1.5 rounded-full bg-azul" style={{ width: `${Math.min(p.progress, 100)}%` }} />
                  </div>
                )}
                {p.dueDate && (
                  <p className={`mt-2 text-xs ${overdue ? "font-semibold text-red-600" : "text-ink/50"}`}>
                    Entrega {formatDate(p.dueDate)}
                    {overdue ? " (atrasado)" : ""}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  {p.stagingUrl && (
                    <a
                      href={p.stagingUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 text-azul hover:underline"
                    >
                      <ExternalLink size={12} /> Prueba
                    </a>
                  )}
                  {p.url && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 text-azul hover:underline"
                    >
                      <ExternalLink size={12} /> Sitio
                    </a>
                  )}
                  <span className="text-ink/40">
                    {tickets.filter((t) => t.projectId === p.id && t.status !== "resuelto").length} tickets
                  </span>
                </div>
                {session.isAdmin && (
                  <select
                    value={p.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => moveProject(p, e.target.value)}
                    className="mt-3 w-full rounded-sm border border-ink/15 bg-paper px-2 py-1 text-xs text-ink"
                    aria-label="Mover a"
                  >
                    {PROJECT_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        Mover a: {s.label}
                      </option>
                    ))}
                  </select>
                )}
              </article>
            );
          }}
        />
      ) : (
        <Board
          columns={TICKET_STATUSES}
          items={ft}
          statusOf={(t) => t.status}
          render={(t) => (
            <article
              key={t.id}
              onClick={() => setOpenTicket(t)}
              className="cursor-pointer rounded-sm border border-ink/10 bg-card p-4 shadow-sm hover:border-azul/50"
            >
              <div className="flex flex-wrap items-center gap-1">
                {t.fromPortal && (
                  <span className="rounded-full border border-azul/30 px-2 py-0.5 font-mono text-[10px] uppercase text-azul">
                    Cliente
                  </span>
                )}
                {t.priority === "alta" && <Badge option={findOption(PRIORITIES, "alta")} />}
              </div>
              <p className="mt-1 font-display font-bold text-ink">{t.title}</p>
              <p className="text-xs text-ink/60">
                {clientById.get(t.clientId)?.name} · {labelOf(TICKET_KINDS, t.kind ?? "otro")}
              </p>
              <p className="mt-2 text-xs text-ink/40">
                {new Date(t.createdAt).toLocaleDateString("es-MX")}
                {t.assigneeId ? ` · ${memberById.get(t.assigneeId)?.name ?? ""}` : ""}
                {(t.comments?.length ?? 0) > 0 ? ` · ${t.comments!.length} mensajes` : ""}
              </p>
              <select
                value={t.status}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => moveTicket(t, e.target.value)}
                className="mt-3 w-full rounded-sm border border-ink/15 bg-paper px-2 py-1 text-xs text-ink"
                aria-label="Mover a"
              >
                {TICKET_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    Mover a: {s.label}
                  </option>
                ))}
              </select>
            </article>
          )}
        />
      )}

      {editingProject && (
        <ProjectModal
          project={editingProject === "new" ? undefined : editingProject}
          clients={clients}
          onClose={() => setEditingProject(null)}
          onSaved={async () => {
            setEditingProject(null);
            await load();
          }}
        />
      )}
      {openTicket && (
        <TicketModal
          ticket={openTicket === "new" ? undefined : openTicket}
          clients={clients}
          projects={projects}
          members={members}
          onClose={() => setOpenTicket(null)}
          onSaved={async () => {
            setOpenTicket(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Board<T extends { id: string }>({
  columns,
  items,
  statusOf,
  render,
}: {
  columns: { value: string; label: string; color: string }[];
  items: T[];
  statusOf: (item: T) => string;
  render: (item: T) => React.ReactNode;
}) {
  return (
    <div className="mt-6 flex gap-4 overflow-x-auto pb-4">
      {columns.map((col) => {
        const colItems = items.filter((i) => statusOf(i) === col.value);
        return (
          <section key={col.value} className="w-64 shrink-0">
            <header className="mb-3 flex items-center justify-between">
              <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider ${col.color}`}>
                {col.label}
              </span>
              <span className="font-mono text-xs text-ink/40">{colItems.length}</span>
            </header>
            <div className="space-y-3">
              {colItems.length === 0 && (
                <p className="rounded-sm border border-dashed border-ink/15 p-4 text-center text-xs text-ink/40">Vacío</p>
              )}
              {colItems.map(render)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ProjectModal({
  project,
  clients,
  onClose,
  onSaved,
}: {
  project?: Project;
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clientId, setClientId] = useState(project?.clientId ?? "");
  const [name, setName] = useState(project?.name ?? "");
  const [kind, setKind] = useState(project?.kind ?? "web");
  const [status, setStatus] = useState(project?.status ?? "planeacion");
  const [description, setDescription] = useState(project?.description ?? "");
  const [url, setUrl] = useState(project?.url ?? "");
  const [stagingUrl, setStagingUrl] = useState(project?.stagingUrl ?? "");
  const [startDate, setStartDate] = useState(project?.startDate ?? "");
  const [dueDate, setDueDate] = useState(project?.dueDate ?? "");
  const [progress, setProgress] = useState(project?.progress != null ? String(project.progress) : "0");
  const [budget, setBudget] = useState(project?.budget != null ? String(project.budget) : "");
  const [visibleToClient, setVisibleToClient] = useState(project?.visibleToClient !== false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      clientId,
      name: name.trim(),
      kind,
      status,
      description: description.trim() || null,
      url: url.trim() || null,
      stagingUrl: stagingUrl.trim() || null,
      startDate: startDate || null,
      dueDate: dueDate || null,
      progress: Math.max(0, Math.min(100, Number(progress) || 0)),
      budget: budget ? Number(budget) : null,
      visibleToClient,
    };
    try {
      const res = project
        ? await adminClient.models.Project.update({ id: project.id, ...payload })
        : await adminClient.models.Project.create(payload);
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!project || !confirm(`¿Eliminar el proyecto "${project.name}"?`)) return;
    const { errors } = await adminClient.models.Project.delete({ id: project.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal wide title={project ? `Editar ${project.name}` : "Nuevo proyecto"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cliente *">
            <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputClass}>
              <option value="" disabled>
                Selecciona un cliente
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nombre del proyecto *">
            <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Tipo">
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputClass}>
              {PROJECT_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Etapa">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Inicio">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Entrega">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label={`Avance: ${progress}%`}>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={progress}
              onChange={(e) => setProgress(e.target.value)}
              className="mt-3 w-full"
            />
          </Field>
          <Field label="Presupuesto (MXN, solo admin)">
            <input
              type="number"
              min="0"
              step="any"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className={inputClass}
            />
            {budget && <span className="mt-1 block text-xs text-ink/40">{money(Number(budget))}</span>}
          </Field>
          <Field label="Link de prueba (para que el cliente revise)">
            <input type="url" value={stagingUrl} onChange={(e) => setStagingUrl(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Sitio publicado">
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Descripción / alcance" className="sm:col-span-2">
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink/70">
          <input type="checkbox" checked={visibleToClient} onChange={(e) => setVisibleToClient(e.target.checked)} />
          Mostrar en el portal del cliente (etapa, avance y links)
        </label>
        <div className="flex justify-between gap-2">
          <div>
            {project && (
              <Button type="button" variant="danger" onClick={handleDelete}>
                Eliminar
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function TicketModal({
  ticket,
  clients,
  projects,
  members,
  onClose,
  onSaved,
}: {
  ticket?: Ticket;
  clients: Client[];
  projects: Project[];
  members: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const session = useSession();
  const [clientId, setClientId] = useState(ticket?.clientId ?? "");
  const [projectId, setProjectId] = useState(ticket?.projectId ?? "");
  const [title, setTitle] = useState(ticket?.title ?? "");
  const [description, setDescription] = useState(ticket?.description ?? "");
  const [kind, setKind] = useState(ticket?.kind ?? "cambio");
  const [priority, setPriority] = useState(ticket?.priority ?? "normal");
  const [status, setStatus] = useState(ticket?.status ?? "abierto");
  const [assigneeId, setAssigneeId] = useState(ticket?.assigneeId ?? "");
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);
  const comments = (ticket?.comments ?? []).filter((c): c is TicketComment => !!c);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const newComments = reply.trim()
      ? [
          ...comments,
          { author: session.memberName || "Simetría", fromClient: false, text: reply.trim(), at: new Date().toISOString() },
        ]
      : comments;
    const payload = {
      clientId,
      projectId: projectId || null,
      title: title.trim(),
      description: description.trim() || null,
      kind,
      priority,
      status,
      assigneeId: assigneeId || null,
      comments: newComments,
      resolvedAt: status === "resuelto" ? ticket?.resolvedAt ?? new Date().toISOString() : null,
    };
    try {
      const res = ticket
        ? await adminClient.models.Ticket.update({ id: ticket.id, ...payload })
        : await adminClient.models.Ticket.create({ ...payload, fromPortal: false });
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!ticket || !confirm(`¿Eliminar el ticket "${ticket.title}"?`)) return;
    const { errors } = await adminClient.models.Ticket.delete({ id: ticket.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  const clientProjects = projects.filter((p) => p.clientId === clientId);
  const canEditMain = session.isAdmin || !ticket;
  // Diseño puede tomar el ticket, pero no pasárselo a otra persona
  const assignable =
    session.role === "disenador"
      ? members.filter((m) => m.id === session.memberId || m.id === ticket?.assigneeId)
      : members;

  return (
    <Modal wide title={ticket ? ticket.title : "Nuevo ticket"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cliente *">
            <select
              required
              disabled={!canEditMain}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className={inputClass}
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
          </Field>
          <Field label="Proyecto">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClass}>
              <option value="">Ninguno</option>
              {clientProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Título *" className="sm:col-span-2">
            <input
              required
              disabled={!canEditMain}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Descripción" className="sm:col-span-2">
            <textarea
              rows={3}
              disabled={!canEditMain}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Tipo">
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputClass}>
              {TICKET_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Prioridad">
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className={inputClass}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Estado">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {TICKET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Responsable">
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputClass}>
              <option value="">Sin asignar</option>
              {assignable.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {ticket && (
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Conversación</p>
            <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
              {comments.length === 0 && <p className="text-xs text-ink/40">Sin mensajes todavía.</p>}
              {comments.map((c, i) => (
                <div
                  key={i}
                  className={`rounded-sm p-3 text-sm ${c.fromClient ? "bg-azul/10" : "ml-8 bg-paper"}`}
                >
                  <p className="text-xs text-ink/50">
                    <b className="text-ink">{c.author}</b>
                    {c.fromClient ? " (cliente)" : ""} · {new Date(c.at).toLocaleString("es-MX")}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-ink/80">{c.text}</p>
                </div>
              ))}
            </div>
            <textarea
              rows={2}
              value={reply}
              placeholder={ticket.fromPortal ? "Responder al cliente (lo verá en su portal)" : "Agregar nota"}
              onChange={(e) => setReply(e.target.value)}
              className={inputClass}
            />
          </div>
        )}

        <div className="flex justify-between gap-2">
          <div>
            {ticket && session.isAdmin && (
              <Button type="button" variant="danger" onClick={handleDelete}>
                Eliminar
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
