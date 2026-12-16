"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type Task,
  type TeamMember,
} from "@/lib/admin/client";
import {
  PRIORITIES,
  ROLES,
  TASK_STATUSES,
  findOption,
  formatDate,
  labelOf,
  toISODate,
} from "@/lib/admin/constants";
import { useSession } from "@/lib/admin/session";
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

type View = "mias" | "revisar" | "todas";

export default function TareasPage() {
  const session = useSession();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>(session.isAdmin ? "todas" : "mias");
  const [person, setPerson] = useState("todos");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [today] = useState(() => toISODate(new Date()));

  const load = useCallback(async () => {
    const [t, m, c] = await Promise.all([
      listAll((nextToken) => adminClient.models.Task.list({ nextToken })),
      listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
      listClients(session.isAdmin),
    ]);
    setTasks(t);
    setMembers(m.sort((a, b) => a.name.localeCompare(b.name, "es")));
    setClients(c);
    setLoading(false);
  }, [session.isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const isMine = (t: Task) => t.assigneeOwner === session.ownerKey;

  const visible = useMemo(() => {
    return tasks
      .filter((t) => {
        if (view === "mias" && !isMine(t)) return false;
        if (view === "revisar" && t.status !== "revision") return false;
        if (person !== "todos" && t.assigneeId !== person) return false;
        if (!showDone && t.status === "completada" && view !== "revisar") return false;
        return true;
      })
      .sort((a, b) => {
        const order = ["revision", "en_progreso", "pendiente", "completada"];
        const s = order.indexOf(a.status) - order.indexOf(b.status);
        if (s) return s;
        return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, view, person, showDone, session.ownerKey]);

  const pendingReview = tasks.filter((t) => t.status === "revision").length;
  const myOpen = tasks.filter((t) => isMine(t) && t.status !== "completada").length;

  async function update(t: Task, changes: Partial<Task>) {
    const { errors } = await adminClient.models.Task.update({ id: t.id, ...changes });
    if (errors) alert("Error: " + errorMessage(errors));
    await load();
  }

  async function sendToReview(t: Task) {
    const note = prompt("¿Quieres dejar una nota de entrega? (link al archivo, comentarios...)", t.deliveryNote ?? "");
    if (note === null) return;
    await update(t, { status: "revision", deliveryNote: note.trim() || null });
  }

  async function returnTask(t: Task) {
    const fb = prompt("¿Qué hay que corregir?", "");
    if (fb === null) return;
    await update(t, { status: "en_progreso", feedback: fb.trim() || null });
  }

  return (
    <>
      <PageHeader
        title="Tareas"
        subtitle={
          session.isAdmin
            ? `${pendingReview} por revisar · ${myOpen} tuyas abiertas`
            : `${myOpen} tareas abiertas a tu nombre`
        }
        actions={
          <Button onClick={() => setEditing("new")}>
            <span className="flex items-center gap-1">
              <Plus size={14} /> {session.isAdmin ? "Nueva tarea" : "Agregar tarea extra"}
            </span>
          </Button>
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-ink/15 p-0.5">
          {(
            [
              ["mias", "Mis tareas"],
              ...(session.isAdmin ? [["revisar", `Por revisar (${pendingReview})`]] : []),
              ["todas", "Todo el equipo"],
            ] as [View, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-full px-3 py-1 text-xs ${view === v ? "bg-ink text-paper" : "text-ink/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "todas" && (
          <select value={person} onChange={(e) => setPerson(e.target.value)} className={`${inputClass} mt-0 w-auto`}>
            <option value="todos">Todas las personas</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 text-xs text-ink/60">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          Mostrar completadas
        </label>
      </div>

      <div className="mt-4 space-y-3">
        {loading ? (
          <Empty>Cargando tareas...</Empty>
        ) : visible.length === 0 ? (
          <Empty>{view === "revisar" ? "Nada por revisar." : "No hay tareas aquí."}</Empty>
        ) : (
          visible.map((t) => {
            const member = memberById.get(t.assigneeId);
            const client = t.clientId ? clientById.get(t.clientId) : undefined;
            const overdue = t.dueDate && t.dueDate < today && t.status !== "completada";
            const mine = isMine(t);
            const canEdit = session.isAdmin || (mine && t.extra && t.status === "pendiente");
            return (
              <Card key={t.id} className={t.status === "completada" ? "opacity-60" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-ink">{t.title}</h3>
                      <Badge option={findOption(TASK_STATUSES, t.status)} />
                      {t.priority === "alta" && <Badge option={findOption(PRIORITIES, "alta")} />}
                      {t.extra && (
                        <span className="rounded-full border border-azul/30 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-azul">
                          Extra
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink/50">
                      {member ? `${member.name} (${labelOf(ROLES, member.role)})` : "Sin asignar"}
                      {client ? ` · ${client.name}` : ""}
                      {t.dueDate && (
                        <span className={overdue ? "font-semibold text-red-600" : ""}>
                          {" "}
                          · Entrega {formatDate(t.dueDate)}
                          {overdue ? " (vencida)" : ""}
                        </span>
                      )}
                    </p>
                    {t.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/70">{t.description}</p>}
                    {t.feedback && t.status !== "completada" && (
                      <p className="mt-2 rounded-sm bg-red-50 p-2 text-sm text-red-700">
                        <b>Correcciones:</b> {t.feedback}
                      </p>
                    )}
                    {t.deliveryNote && (
                      <p className="mt-2 rounded-sm bg-paper p-2 text-sm text-ink/70">
                        <b>Nota de entrega:</b> {t.deliveryNote}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {mine && t.status === "pendiente" && (
                      <Button variant="ghost" onClick={() => update(t, { status: "en_progreso" })}>
                        Empezar
                      </Button>
                    )}
                    {mine && (t.status === "pendiente" || t.status === "en_progreso") && (
                      <Button onClick={() => sendToReview(t)}>Enviar a revisión</Button>
                    )}
                    {session.isAdmin && t.status === "revision" && (
                      <>
                        <Button variant="ghost" onClick={() => returnTask(t)}>
                          Regresar
                        </Button>
                        <Button
                          onClick={() =>
                            update(t, {
                              status: "completada",
                              completedAt: new Date().toISOString(),
                              feedback: null,
                            })
                          }
                        >
                          Aprobar
                        </Button>
                      </>
                    )}
                    {canEdit && (
                      <Button variant="ghost" onClick={() => setEditing(t)}>
                        Editar
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {editing && (
        <TaskModal
          task={editing === "new" ? undefined : editing}
          members={members.filter((m) => m.active !== false)}
          clients={clients}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function TaskModal({
  task,
  members,
  clients,
  onClose,
  onSaved,
}: {
  task?: Task;
  members: TeamMember[];
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const session = useSession();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? (session.isAdmin ? "" : session.memberId));
  const [clientId, setClientId] = useState(task?.clientId ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [priority, setPriority] = useState(task?.priority ?? "normal");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const member = members.find((m) => m.id === assigneeId);
    const assigneeOwner = session.isAdmin ? member?.owner : session.ownerKey;
    if (!assigneeOwner) {
      alert("Esa persona todavía no completa su perfil en el panel.");
      return;
    }
    setSaving(true);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      assigneeId: session.isAdmin ? assigneeId : session.memberId,
      assigneeOwner,
      clientId: clientId || null,
      dueDate: dueDate || null,
      priority,
    };
    try {
      const res = task
        ? await adminClient.models.Task.update({ id: task.id, ...payload })
        : await adminClient.models.Task.create({
            ...payload,
            status: "pendiente",
            extra: !session.isAdmin,
          });
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task || !confirm(`¿Eliminar la tarea "${task.title}"?`)) return;
    const { errors } = await adminClient.models.Task.delete({ id: task.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={task ? "Editar tarea" : session.isAdmin ? "Nueva tarea" : "Tarea extra"} onClose={onClose}>
      {!session.isAdmin && !task && (
        <p className="mb-4 text-sm text-ink/60">
          Registra algo extra que hiciste o vas a hacer. Quedará a tu nombre y pasará por revisión.
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Qué hay que hacer *">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Detalles">
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {session.isAdmin && (
            <Field label="Responsable *">
              <select required value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputClass}>
                <option value="" disabled>
                  Elige a alguien
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {labelOf(ROLES, m.role)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Cliente">
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputClass}>
              <option value="">Interno / sin cliente</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fecha de entrega">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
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
        </div>
        <div className="flex justify-between gap-2">
          <div>
            {task && session.isAdmin && (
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
