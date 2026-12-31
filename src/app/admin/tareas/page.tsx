"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  TASK_TYPES,
  findOption,
  formatDate,
  labelOf,
  toISODate,
} from "@/lib/admin/constants";
import { canSeeTask, isMyTask, useSession } from "@/lib/admin/session";
import { Badge, Button, Card, Empty, PageHeader, inputClass } from "@/components/admin/ui";
import { Deliverables, DeliveryModal, TaskModal } from "@/components/admin/TaskModal";

type View = "mias" | "revisar" | "todas";

export default function TareasPage() {
  return (
    <Suspense>
      <Tareas />
    </Suspense>
  );
}

function Tareas() {
  const session = useSession();
  const router = useRouter();
  // Los correos abren una sola tarea: /admin/tareas?tarea=<id>
  const focusId = useSearchParams().get("tarea");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>(session.canAssign ? "todas" : "mias");
  const [person, setPerson] = useState("todos");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [delivering, setDelivering] = useState<Task | null>(null);
  const [typeFilter, setTypeFilter] = useState("todos");
  const [today] = useState(() => toISODate(new Date()));

  const load = useCallback(async () => {
    const [t, m, c] = await Promise.all([
      listAll((nextToken) => adminClient.models.Task.list({ nextToken })),
      listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
      listClients(session.isAdmin),
    ]);
    setTasks(t.filter((x) => canSeeTask(session, x)));
    setMembers(m.sort((a, b) => a.name.localeCompare(b.name, "es")));
    setClients(c);
    setLoading(false);
  }, [session]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const isMine = (t: Task) => isMyTask(session, t);

  const visible = useMemo(() => {
    if (focusId) return tasks.filter((t) => t.id === focusId);
    return tasks
      .filter((t) => {
        if (view === "mias" && !isMine(t)) return false;
        if (view === "revisar" && t.status !== "revision") return false;
        if (person !== "todos" && t.assigneeId !== person) return false;
        if (typeFilter !== "todos" && (t.type ?? "otro") !== typeFilter) return false;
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
  }, [tasks, focusId, view, person, showDone, typeFilter, session]);

  const pendingReview = tasks.filter((t) => t.status === "revision").length;
  const myOpen = tasks.filter((t) => isMine(t) && t.status !== "completada").length;

  async function update(t: Task, changes: Partial<Task>) {
    const { errors } = await adminClient.models.Task.update({ id: t.id, ...changes });
    if (errors) alert("Error: " + errorMessage(errors));
    await load();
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
          session.canAssign
            ? `${pendingReview} por revisar · ${myOpen} tuyas abiertas`
            : `${myOpen} tareas abiertas a tu nombre`
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => router.push("/admin/tareas/historial")}>
              Historial
            </Button>
            <Button onClick={() => setEditing("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> {session.canAssign ? "Nueva tarea" : "Agregar tarea extra"}
              </span>
            </Button>
          </>
        }
      />

      {focusId ? (
        <div className="mt-6">
          <Button variant="ghost" onClick={() => router.replace("/admin/tareas")}>
            Ver todas las tareas
          </Button>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="flex rounded-full border border-ink/15 p-0.5">
            {(
              [
                ["mias", "Mis tareas"],
                ...(session.canAssign ? [["revisar", `Por revisar (${pendingReview})`]] : []),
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
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${inputClass} mt-0 w-auto`}>
            <option value="todos">Todos los tipos</option>
            {TASK_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-ink/60">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Mostrar completadas
          </label>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <Empty>Cargando tareas...</Empty>
        ) : visible.length === 0 ? (
          <Empty>
            {focusId
              ? "Esta tarea ya no existe."
              : view === "revisar"
                ? "Nada por revisar."
                : "No hay tareas aquí."}
          </Empty>
        ) : (
          visible.map((t) => {
            const member = memberById.get(t.assigneeId);
            const client = t.clientId ? clientById.get(t.clientId) : undefined;
            const overdue = t.dueDate && t.dueDate < today && t.status !== "completada";
            const mine = isMine(t);
            const canEdit = session.canAssign || (mine && t.extra && t.status === "pendiente");
            return (
              <Card key={t.id} className={t.status === "completada" && !focusId ? "opacity-60" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-ink">{t.title}</h3>
                      <Badge option={findOption(TASK_TYPES, t.type ?? "otro")} />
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
                          · {t.type === "fotoshoot" || t.type === "reunion" ? "" : "Entrega "}
                          {formatDate(t.dueDate)}
                          {t.startTime ? ` ${t.startTime}` : ""}
                          {t.endTime ? `–${t.endTime}` : ""}
                          {overdue ? " (vencida)" : ""}
                        </span>
                      )}
                      {t.location && <span> · {t.location}</span>}
                    </p>
                    {t.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/70">{t.description}</p>}
                    {t.feedback && t.status !== "completada" && (
                      <p className="mt-2 rounded-sm bg-red-50 p-2 text-sm text-red-700">
                        <b>Correcciones:</b> {t.feedback}
                      </p>
                    )}
                    <Deliverables task={t} />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {mine && t.status === "pendiente" && (
                      <Button variant="ghost" onClick={() => update(t, { status: "en_progreso" })}>
                        Empezar
                      </Button>
                    )}
                    {mine && (t.status === "pendiente" || t.status === "en_progreso") && (
                      <Button onClick={() => setDelivering(t)}>Entregar</Button>
                    )}
                    {session.canAssign && t.status === "revision" && (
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
      {delivering && (
        <DeliveryModal
          task={delivering}
          onClose={() => setDelivering(null)}
          onSaved={async () => {
            setDelivering(null);
            await load();
          }}
        />
      )}
    </>
  );
}
