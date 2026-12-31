"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  adminClient,
  listAll,
  listClients,
  type Client,
  type Task,
  type TeamMember,
} from "@/lib/admin/client";
import {
  ROLES,
  TASK_TYPES,
  findOption,
  formatDate,
  labelOf,
  monthLabel,
  toISODate,
} from "@/lib/admin/constants";
import { canSeeTask, useSession } from "@/lib/admin/session";
import { Badge, Button, Card, Empty, PageHeader, inputClass } from "@/components/admin/ui";
import { Deliverables } from "@/components/admin/TaskModal";

const PAGE_SIZE = 20;

/** Día en que se aprobó, en hora local. Las más viejas pueden no tener completedAt. */
function doneDay(t: Task): string {
  return toISODate(new Date(t.completedAt ?? t.updatedAt));
}

function hasProof(t: Task): boolean {
  return Boolean(t.deliveryNote || t.deliveryLink || t.deliveryPaths?.some(Boolean));
}

/** Minúsculas y sin acentos, para buscar. */
function plain(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Historial de tareas hechas, con el comprobante de cada una (nota, link y archivos).
 * Admin y desarrollador ven el de todo el equipo; los demás (también disenador) solo el suyo.
 */
export default function HistorialPage() {
  const session = useSession();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState("todos");
  const [clientId, setClientId] = useState("todos");
  const [month, setMonth] = useState("todos");
  const [proof, setProof] = useState("todos");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const load = useCallback(async () => {
    try {
      const [t, m, c] = await Promise.all([
        listAll((nextToken) =>
          adminClient.models.Task.list({ filter: { status: { eq: "completada" } }, nextToken })
        ),
        listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })),
        listClients(session.isAdmin),
      ]);
      setTasks(
        t
          .filter((x) => canSeeTask(session, x))
          .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt))
      );
      setMembers(m.sort((a, b) => a.name.localeCompare(b.name, "es")));
      setClients(c);
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const months = useMemo(() => [...new Set(tasks.map((t) => doneDay(t).slice(0, 7)))], [tasks]);

  const found = useMemo(() => {
    const words = plain(search).split(/\s+/).filter(Boolean);
    return tasks.filter((t) => {
      if (person !== "todos" && t.assigneeId !== person) return false;
      if (clientId !== "todos" && (t.clientId ?? "") !== clientId) return false;
      if (month !== "todos" && !doneDay(t).startsWith(month)) return false;
      if (proof !== "todos" && hasProof(t) !== (proof === "con")) return false;
      const text = plain([t.title, t.description, t.deliveryNote].filter(Boolean).join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [tasks, search, person, clientId, month, proof]);

  // Las visibles, separadas por mes
  const groups = useMemo(() => {
    const byMonth = new Map<string, Task[]>();
    for (const t of found.slice(0, limit)) {
      const key = doneDay(t).slice(0, 7);
      byMonth.set(key, [...(byMonth.get(key) ?? []), t]);
    }
    return [...byMonth];
  }, [found, limit]);

  /** Cambia un filtro y vuelve al principio de la lista. */
  const filterBy = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setLimit(PAGE_SIZE);
  };

  return (
    <>
      <PageHeader
        title="Historial de tareas"
        subtitle={
          session.canAssign
            ? "Todo lo que ha terminado el equipo, con su comprobante."
            : "Todo lo que has terminado, con tu comprobante."
        }
        actions={
          <Button variant="ghost" onClick={() => router.push("/admin/tareas")}>
            Volver a tareas
          </Button>
        }
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="search"
          aria-label="Buscar en el historial"
          placeholder="Buscar tarea..."
          value={search}
          onChange={filterBy(setSearch)}
          className={inputClass}
        />
        {session.canAssign && (
          <select aria-label="Persona" value={person} onChange={filterBy(setPerson)} className={inputClass}>
            <option value="todos">Todas las personas</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Mes" value={month} onChange={filterBy(setMonth)} className={inputClass}>
          <option value="todos">Todos los meses</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
        <select aria-label="Cliente" value={clientId} onChange={filterBy(setClientId)} className={inputClass}>
          <option value="todos">Todos los clientes</option>
          <option value="">Interno / sin cliente</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select aria-label="Comprobante" value={proof} onChange={filterBy(setProof)} className={inputClass}>
          <option value="todos">Con y sin comprobante</option>
          <option value="con">Con comprobante</option>
          <option value="sin">Sin comprobante</option>
        </select>
      </div>

      {loading ? (
        <Empty>Cargando historial...</Empty>
      ) : failed ? (
        <Empty>No se pudo cargar el historial. Recarga la página.</Empty>
      ) : found.length === 0 ? (
        <Empty>
          {tasks.length === 0
            ? "Aún no hay tareas terminadas. Aparecen aquí cuando se aprueban."
            : "Ninguna tarea coincide con los filtros."}
        </Empty>
      ) : (
        <>
          <p className="mt-4 text-xs text-ink/50">
            {found.length} {found.length === 1 ? "tarea terminada" : "tareas terminadas"}
          </p>
          {groups.map(([key, list]) => (
            <section key={key} className="mt-6">
              <h2 className="font-display text-lg font-bold text-ink">{monthLabel(key)}</h2>
              <div className="mt-3 space-y-3">
                {list.map((t) => {
                  const member = memberById.get(t.assigneeId);
                  const client = t.clientId ? clientById.get(t.clientId) : undefined;
                  return (
                    <Card key={t.id}>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-ink">{t.title}</h3>
                        <Badge option={findOption(TASK_TYPES, t.type ?? "otro")} />
                        {t.extra && (
                          <span className="rounded-full border border-azul/30 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-azul">
                            Extra
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink/50">
                        {session.canAssign &&
                          `${member ? `${member.name} (${labelOf(ROLES, member.role)})` : "Persona sin perfil"} · `}
                        {client ? `${client.name} · ` : ""}
                        Terminada {formatDate(doneDay(t))}
                        {t.dueDate ? ` · Fecha límite ${formatDate(t.dueDate)}` : ""}
                      </p>
                      {t.description && (
                        <p className="mt-2 whitespace-pre-line text-sm text-ink/70">{t.description}</p>
                      )}
                      {hasProof(t) ? (
                        <Deliverables task={t} />
                      ) : (
                        <p className="mt-3 text-xs text-ink/40">Se entregó sin comprobante.</p>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
          {found.length > limit && (
            <div className="mt-6 text-center">
              <Button variant="ghost" onClick={() => setLimit(limit + PAGE_SIZE)}>
                Ver más
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
