"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, ImageIcon, SlidersHorizontal } from "lucide-react";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type ContentPost,
  type Task,
  type TeamMember,
} from "@/lib/admin/client";
import { TaskDetails, TaskModal } from "@/components/admin/TaskModal";
import { canSeeTask, isMyTask, useSession } from "@/lib/admin/session";
import {
  NETWORKS,
  POST_FORMATS,
  POST_STATUSES,
  TASK_STATUSES,
  TASK_TYPES,
  findOption,
  labelOf,
  monthKey,
  monthLabel,
  toISODate,
} from "@/lib/admin/constants";
import { Badge, Button, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export default function ContenidoPage() {
  return (
    <Suspense fallback={<Empty>Cargando...</Empty>}>
      <Calendario />
    </Suspense>
  );
}

function Calendario() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const clientFilter = params.get("cliente") ?? "todos";

  const [clients, setClients] = useState<Client[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [postNetworks, setPostNetworks] = useState<Record<string, string>>({}); // red de cada publicación, por id
  const [undated, setUndated] = useState<Task[]>([]); // tareas abiertas sin fecha
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [view, setView] = useState<"calendario" | "lista">("calendario");
  const [show, setShow] = useState<"todo" | "publicaciones" | "actividades">("todo");
  const [person, setPerson] = useState(session.canAssign ? "todos" : "yo");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [networkFilter, setNetworkFilter] = useState("todas"); // red, "todas" o "ninguna"
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editing, setEditing] = useState<{ post?: ContentPost; date?: string } | null>(null);
  const [editingTask, setEditingTask] = useState<{ task?: Task; date?: string } | null>(null);
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [y, m] = month.split("-").map(Number);
    const first = `${month}-01`;
    const last = toISODate(new Date(y, m, 0));
    const byClient = clientFilter !== "todos" ? { clientId: { eq: clientFilter } } : {};
    const [p, allTasks] = await Promise.all([
      listAll((nextToken) =>
        adminClient.models.ContentPost.list({
          filter: { date: { between: [first, last] }, ...byClient },
          nextToken,
        })
      ),
      listAll((nextToken) =>
        adminClient.models.Task.list({
          ...(clientFilter !== "todos" ? { filter: byClient } : {}),
          nextToken,
        })
      ),
    ]);
    const t = allTasks.filter((x) => canSeeTask(session, x));
    const inMonth = t.filter((x) => x.dueDate && x.dueDate >= first && x.dueDate <= last);
    const open = t.filter((x) => !x.dueDate && x.status !== "completada");
    // Una tarea ligada a una publicación usa su red, aunque la publicación sea de otro mes
    const networks: Record<string, string> = Object.fromEntries(p.map((x) => [x.id, x.network]));
    const missing = new Set(
      [...inMonth, ...open].flatMap((x) => (x.postId && !x.network && !networks[x.postId] ? [x.postId] : []))
    );
    await Promise.all(
      [...missing].map(async (id) => {
        const { data } = await adminClient.models.ContentPost.get({ id });
        if (data) networks[id] = data.network;
      })
    );
    setPostNetworks(networks);
    setPosts(p.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))));
    setUndated(open);
    setTasks(inMonth.sort((a, b) => ((a.dueDate ?? "") + (a.startTime ?? "")).localeCompare((b.dueDate ?? "") + (b.startTime ?? ""))));
    setLoading(false);
  }, [month, clientFilter, session]);

  useEffect(() => {
    listClients(session.isAdmin).then(setClients);
    listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })).then((m) =>
      setMembers(m.filter((x) => x.active !== false && !!x.owner).sort((a, b) => a.name.localeCompare(b.name, "es")))
    );
  }, [session.isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const selectedClient = clientFilter !== "todos" ? clientById.get(clientFilter) : undefined;

  const networkOf = (t: Task) => t.network ?? (t.postId ? postNetworks[t.postId] : undefined);
  const matchesNetwork = (network?: string | null) =>
    networkFilter === "todas" || (network || "ninguna") === networkFilter;
  // Lo nuevo se crea con la red que se está viendo
  const defaultNetwork = NETWORKS.find((n) => n.value === networkFilter)?.value;

  // Filtros puestos dentro del menú "Más filtros"
  const activeFilters = [
    show !== "todo",
    show !== "publicaciones" && person !== "todos",
    show !== "actividades" && statusFilter !== "todos",
  ].filter(Boolean).length;

  const visiblePosts =
    show === "actividades"
      ? []
      : posts.filter((p) => (statusFilter === "todos" || p.status === statusFilter) && matchesNetwork(p.network));
  const matchesTask = (t: Task) => {
    if (!matchesNetwork(networkOf(t))) return false;
    if (person === "yo") return isMyTask(session, t);
    if (person !== "todos") return t.assigneeId === person;
    return true;
  };
  const visibleTasks = show === "publicaciones" ? [] : tasks.filter(matchesTask);
  const visibleUndated = show === "publicaciones" ? [] : undated.filter(matchesTask);

  function setClient(id: string) {
    router.replace(id === "todos" ? "/admin/contenido" : `/admin/contenido?cliente=${id}`);
  }

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    setMonth(monthKey(new Date(y, m - 1 + delta, 1)));
  }

  function openTask(t: Task) {
    const mine = isMyTask(session, t);
    if (session.canAssign || (mine && t.extra && t.status === "pendiente")) setEditingTask({ task: t });
    else setViewingTask(t);
  }

  // Celdas del mes empezando en lunes
  const cells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(y, m, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= days; d++) out.push(toISODate(new Date(y, m - 1, d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const today = toISODate(new Date());
  // Cada cosa se cuenta una vez, por el color con el que se ve: su red o, si no tiene, su tipo
  const networkCounts = NETWORKS.map((o) => ({
    ...o,
    n:
      visiblePosts.filter((p) => p.network === o.value).length +
      visibleTasks.filter((t) => networkOf(t) === o.value).length,
  })).filter((o) => o.n > 0);
  const typeCounts = TASK_TYPES.map((o) => ({
    ...o,
    n: visibleTasks.filter((t) => !networkOf(t) && (t.type ?? "otro") === o.value).length,
  })).filter((o) => o.n > 0);

  const taskChip = (t: Task) => {
    const type = findOption(TASK_TYPES, t.type ?? "otro");
    const network = networkOf(t);
    const color = network ? findOption(NETWORKS, network).color : type.color;
    const done = t.status === "completada";
    return (
      <button
        key={t.id}
        onClick={() => openTask(t)}
        className={`block w-full truncate rounded-sm border border-dashed px-1.5 py-0.5 text-left text-[11px] ${color} ${
          done ? "line-through opacity-50" : ""
        }`}
        style={network ? { borderColor: "rgb(255 255 255 / 0.8)" } : undefined}
        title={`${network ? `${labelOf(NETWORKS, network)} · ` : ""}${type.label}: ${t.title} · ${memberById.get(t.assigneeId)?.name ?? ""}`}
      >
        {t.startTime && <b>{t.startTime} </b>}
        {clientFilter === "todos" && t.clientId && <b>{clientById.get(t.clientId)?.name}: </b>}
        {t.title}
        <span className="opacity-60"> · {memberById.get(t.assigneeId)?.name.split(" ")[0] ?? ""}</span>
      </button>
    );
  };

  type Row = { date: string; time: string; post?: ContentPost; task?: Task };
  const rows: Row[] = [
    ...visiblePosts.map((p) => ({ date: p.date, time: p.time ?? "", post: p })),
    ...visibleTasks.map((t) => ({ date: t.dueDate ?? "", time: t.startTime ?? "", task: t })),
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  return (
    <>
      <PageHeader
        title="Calendario"
        subtitle={
          selectedClient
            ? `${selectedClient.name}: ${posts.length}${
                selectedClient.postsPerMonth ? ` de ${selectedClient.postsPerMonth}` : ""
              } publicaciones y ${tasks.length} actividades este mes`
            : "Publicaciones, fotoshoots, contenido, cambios de página y todo el trabajo del equipo."
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => setEditingTask({ date: today })}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> {session.canAssign ? "Actividad" : "Actividad extra"}
              </span>
            </Button>
            <Button onClick={() => setEditing({ date: today })}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Publicación
              </span>
            </Button>
          </>
        }
      />

      <div className="relative mt-6 flex flex-wrap items-center gap-3">
        <select value={clientFilter} onChange={(e) => setClient(e.target.value)} aria-label="Cliente" className={`${inputClass} mt-0 w-auto! max-w-48`}>
          <option value="todos">Todos los clientes</option>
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
        <select
          value={networkFilter}
          onChange={(e) => setNetworkFilter(e.target.value)}
          aria-label="Red social"
          className={`${inputClass} mt-0 w-auto!`}
        >
          <option value="todas">Todas las redes</option>
          {NETWORKS.map((n) => (
            <option key={n.value} value={n.value}>
              {n.value === "otro" ? "Otra red" : n.label}
            </option>
          ))}
          <option value="ninguna">Sin red social</option>
        </select>
        <div className="sm:relative" onKeyDown={(e) => e.key === "Escape" && setFiltersOpen(false)}>
          <button
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className={`flex items-center gap-2 rounded-sm border px-3 py-2 text-sm ${
              activeFilters > 0 ? "border-azul text-azul" : "border-ink/15 text-ink"
            }`}
          >
            <SlidersHorizontal size={14} /> Más filtros{activeFilters > 0 ? ` (${activeFilters})` : ""}
          </button>
          {filtersOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setFiltersOpen(false)} />
              <div className="absolute inset-x-0 top-full z-20 mt-1 sm:right-auto sm:w-72 space-y-3 rounded-sm border border-ink/10 bg-card p-4 shadow-xl">
                <Field label="Mostrar">
                  <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} className={inputClass}>
                    <option value="todo">Publicaciones y actividades</option>
                    <option value="publicaciones">Solo publicaciones</option>
                    <option value="actividades">Solo actividades</option>
                  </select>
                </Field>
                {show !== "publicaciones" && (
                  <Field label="Persona">
                    <select value={person} onChange={(e) => setPerson(e.target.value)} className={inputClass}>
                      <option value="todos">Todo el equipo</option>
                      <option value="yo">Solo lo mío</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {show !== "actividades" && (
                  <Field label="Estado de la publicación">
                    <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
                      <option value="todos">Todos los estados</option>
                      {POST_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {activeFilters > 0 && (
                  <button
                    onClick={() => {
                      setShow("todo");
                      setPerson("todos");
                      setStatusFilter("todos");
                    }}
                    className="text-xs text-azul hover:underline"
                  >
                    Quitar estos filtros
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        <div className="ml-auto flex rounded-full border border-ink/15 p-0.5">
          {(["calendario", "lista"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${
                view === v ? "bg-ink text-paper" : "text-ink/60"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        {show !== "actividades" && (
          <span className="rounded-full border border-ink/15 px-2.5 py-0.5 text-ink/60">
            Publicaciones: {visiblePosts.length}
          </span>
        )}
        {networkCounts.map((n) => (
          <span key={n.value} className={`rounded-full border px-2.5 py-0.5 ${n.color}`}>
            {n.label}: {n.n}
          </span>
        ))}
        {typeCounts.map((t) => (
          <span key={t.value} className={`rounded-full border border-dashed px-2.5 py-0.5 ${t.color}`}>
            {t.label}: {t.n}
          </span>
        ))}
      </div>

      {visibleUndated.length > 0 && (
        <div className="mt-4 rounded-sm border border-ink/10 bg-card p-3">
          <p className="text-xs text-ink/60">Tareas sin fecha</p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-4">{visibleUndated.map(taskChip)}</div>
        </div>
      )}

      {loading ? (
        <Empty>Cargando calendario...</Empty>
      ) : view === "calendario" ? (
        <div className="mt-4 overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-7 border-l border-t border-ink/10 bg-card">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="border-b border-r border-ink/10 px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink/40"
              >
                {d}
              </div>
            ))}
            {cells.map((date, i) => (
              <div
                key={i}
                className={`group min-h-28 border-b border-r border-ink/10 p-1.5 ${date ? "" : "bg-paper/60"}`}
              >
                {date && (
                  <>
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs ${
                          date === today ? "rounded-full bg-azul px-1.5 font-bold text-paper" : "text-ink/50"
                        }`}
                      >
                        {Number(date.slice(8))}
                      </span>
                      <button
                        onClick={() => setChoosing(date)}
                        aria-label={`Agregar el ${date}`}
                        className="rounded p-0.5 text-ink/30 opacity-0 hover:bg-ink/5 hover:text-azul group-hover:opacity-100"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <div className="mt-1 space-y-1">
                      {visibleTasks.filter((t) => t.dueDate === date).map(taskChip)}
                      {visiblePosts
                        .filter((p) => p.date === date)
                        .map((p) => (
                          <button
                            key={p.id}
                            onClick={() => setEditing({ post: p })}
                            className={`block w-full truncate rounded-sm border px-1.5 py-0.5 text-left text-[11px] ${
                              findOption(NETWORKS, p.network).color
                            }`}
                            title={`${labelOf(NETWORKS, p.network)}: ${p.title} · ${labelOf(POST_STATUSES, p.status)}`}
                          >
                            {clientFilter === "todos" && <b>{clientById.get(p.clientId)?.name ?? "?"}: </b>}
                            {p.title}
                            <span className="block truncate text-[10px] opacity-80">
                              {labelOf(POST_STATUSES, p.status)}
                            </span>
                          </button>
                        ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink/40">
            Color fuerte = red social · color claro = actividad sin red · borde punteado = actividad del equipo · borde
            sólido = publicación.
          </p>
        </div>
      ) : rows.length === 0 ? (
        <Empty>{networkFilter === "todas" ? "No hay nada este mes." : "No hay nada de esa red este mes."}</Empty>
      ) : (
        <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {rows.map((r) =>
            r.post ? (
              <button
                key={r.post.id}
                onClick={() => setEditing({ post: r.post })}
                className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-paper"
              >
                <span className="w-24 font-mono text-xs text-ink/50">
                  {r.date.slice(8)}/{r.date.slice(5, 7)} {r.time}
                </span>
                <Badge option={findOption(NETWORKS, r.post.network)} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-ink">{r.post.title}</span>
                  {clientFilter === "todos" && (
                    <span className="ml-2 text-xs text-ink/50">{clientById.get(r.post.clientId)?.name}</span>
                  )}
                </span>
                {r.post.format && <span className="text-xs text-ink/50">{r.post.format}</span>}
                {(r.post.assetPaths?.length ?? 0) > 0 && <ImageIcon size={14} className="text-ink/40" />}
                <Badge option={findOption(POST_STATUSES, r.post.status)} />
              </button>
            ) : (
              <button
                key={r.task!.id}
                onClick={() => openTask(r.task!)}
                className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-paper"
              >
                <span className="w-24 font-mono text-xs text-ink/50">
                  {r.date.slice(8)}/{r.date.slice(5, 7)} {r.time}
                </span>
                {networkOf(r.task!) && <Badge option={findOption(NETWORKS, networkOf(r.task!))} />}
                <Badge option={findOption(TASK_TYPES, r.task!.type ?? "otro")} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-ink">{r.task!.title}</span>
                  <span className="ml-2 text-xs text-ink/50">
                    {memberById.get(r.task!.assigneeId)?.name}
                    {r.task!.clientId ? ` · ${clientById.get(r.task!.clientId)?.name ?? ""}` : ""}
                    {r.task!.location ? ` · ${r.task!.location}` : ""}
                  </span>
                </span>
                <Badge option={findOption(TASK_STATUSES, r.task!.status)} />
              </button>
            )
          )}
        </div>
      )}

      {choosing && (
        <Modal title="¿Qué quieres agregar?" onClose={() => setChoosing(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              onClick={() => {
                setEditing({ date: choosing });
                setChoosing(null);
              }}
              className="rounded-sm border border-ink/15 p-4 text-left hover:border-azul"
            >
              <p className="font-display font-bold text-ink">Publicación</p>
              <p className="text-xs text-ink/50">Post, reel, historia con copy y artes.</p>
            </button>
            <button
              onClick={() => {
                setEditingTask({ date: choosing });
                setChoosing(null);
              }}
              className="rounded-sm border border-ink/15 p-4 text-left hover:border-azul"
            >
              <p className="font-display font-bold text-ink">Actividad</p>
              <p className="text-xs text-ink/50">Fotoshoot, creación de contenido, cambio en página, diseño...</p>
            </button>
          </div>
        </Modal>
      )}

      {editing && (
        <PostModal
          post={editing.post}
          defaultDate={editing.date ?? today}
          defaultNetwork={defaultNetwork}
          defaultClientId={clientFilter !== "todos" ? clientFilter : clients[0]?.id ?? ""}
          clients={clients}
          members={session.canAssign ? members : []}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
      {editingTask && (
        <TaskModal
          task={editingTask.task}
          defaults={{
            dueDate: editingTask.date,
            clientId: clientFilter !== "todos" ? clientFilter : undefined,
            network: defaultNetwork,
          }}
          members={members}
          clients={clients}
          onClose={() => setEditingTask(null)}
          onSaved={async () => {
            setEditingTask(null);
            await load();
          }}
        />
      )}
      {viewingTask && (
        <TaskDetails
          task={viewingTask}
          network={networkOf(viewingTask)}
          member={memberById.get(viewingTask.assigneeId)}
          client={viewingTask.clientId ? clientById.get(viewingTask.clientId) : undefined}
          onClose={() => setViewingTask(null)}
        />
      )}
    </>
  );
}

function PostModal({
  members,
  post,
  defaultDate,
  defaultNetwork = "instagram",
  defaultClientId,
  clients,
  onClose,
  onSaved,
}: {
  post?: ContentPost;
  defaultDate: string;
  defaultNetwork?: string;
  defaultClientId: string;
  clients: Client[];
  members: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [assignTo, setAssignTo] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const session = useSession();
  const [clientId, setClientId] = useState(post?.clientId ?? defaultClientId);
  const [date, setDate] = useState(post?.date ?? defaultDate);
  const [time, setTime] = useState(post?.time ?? "");
  const [network, setNetwork] = useState(post?.network ?? defaultNetwork);
  const [format, setFormat] = useState(post?.format ?? "Post");
  const [title, setTitle] = useState(post?.title ?? "");
  const [copy, setCopy] = useState(post?.copy ?? "");
  const [hashtags, setHashtags] = useState(post?.hashtags ?? "");
  const [status, setStatus] = useState(post?.status ?? "idea");
  const [notes, setNotes] = useState(post?.notes ?? "");
  const [assets, setAssets] = useState<string[]>(
    (post?.assetPaths ?? []).filter((p): p is string => !!p)
  );
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    assets.forEach((path) => {
      if (previews[path]) return;
      getUrl({ path })
        .then(({ url }) => setPreviews((prev) => ({ ...prev, [path]: url.toString() })))
        .catch(() => {});
    });
  }, [assets, previews]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clientId) {
      alert("Primero crea un cliente en la sección Clientes.");
      return;
    }
    setSaving(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const path = `contenido/${clientId}/${Date.now()}-${file.name}`;
        await uploadData({ path, data: file }).result;
        uploaded.push(path);
      }
      const payload = {
        clientId,
        date,
        time: time || null,
        network,
        format,
        title: title.trim(),
        copy: copy.trim() || null,
        hashtags: hashtags.trim() || null,
        status,
        notes: notes.trim() || null,
        assetPaths: [...assets, ...uploaded],
      };
      const res = post
        ? await adminClient.models.ContentPost.update({ id: post.id, ...payload })
        : await adminClient.models.ContentPost.create(payload);
      if (res.errors) throw res.errors;
      const member = members.find((m) => m.id === assignTo);
      if (member && res.data) {
        const t = await adminClient.models.Task.create({
          title: `${format} de ${labelOf(NETWORKS, network)}: ${title.trim()}`,
          description: copy.trim() || null,
          clientId,
          postId: res.data.id,
          assigneeId: member.id,
          assigneeOwner: member.owner!,
          dueDate: taskDue || date,
          type: "publicacion",
          priority: "normal",
          status: "pendiente",
          extra: false,
          createdById: session.memberId || null,
        });
        if (t.errors) throw t.errors;
      }
      await Promise.all(removed.map((path) => remove({ path }).catch(() => {})));
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function removeAsset(path: string) {
    setAssets((prev) => prev.filter((p) => p !== path));
    setRemoved((prev) => [...prev, path]); // se borra de S3 al guardar
  }

  async function handleDelete() {
    if (!post || !confirm(`¿Eliminar "${post.title}"? No se puede deshacer.`)) return;
    await Promise.all([...assets, ...removed].map((path) => remove({ path }).catch(() => {})));
    const { errors } = await adminClient.models.ContentPost.delete({ id: post.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  async function handleDuplicate() {
    if (!post) return;
    const { errors } = await adminClient.models.ContentPost.create({
      clientId,
      date,
      time: time || null,
      network,
      format,
      title: `${title} (copia)`,
      copy: copy || null,
      hashtags: hashtags || null,
      status: "idea",
      notes: notes || null,
      assetPaths: [],
    });
    if (errors) alert("Error al duplicar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal wide title={post ? "Editar publicación" : "Nueva publicación"} onClose={onClose}>
      {post?.clientApproval && (
        <p
          className={`mb-4 rounded-sm p-3 text-sm ${
            post.clientApproval === "aprobado" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"
          }`}
        >
          <b>{post.clientApproval === "aprobado" ? "El cliente la aprobó" : "El cliente pidió cambios"}</b>
          {post.clientApprovalAt ? ` el ${new Date(post.clientApprovalAt).toLocaleString("es-MX")}` : ""}
          {post.clientComment ? `: “${post.clientComment}”` : ""}
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cliente *" className="sm:col-span-3">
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
          <Field label="Fecha *">
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Hora">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Estado">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
              {POST_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Red">
            <select value={network} onChange={(e) => setNetwork(e.target.value)} className={inputClass}>
              {NETWORKS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Formato">
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputClass}>
              {POST_FORMATS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </Field>
          <Field label="Título / idea *" className="sm:col-span-3">
            <input
              required
              value={title}
              placeholder="Ej. Promo 2x1 de los jueves"
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Copy" className="sm:col-span-3">
            <textarea rows={5} value={copy} onChange={(e) => setCopy(e.target.value)} className={inputClass} />
            <span className="mt-1 block text-right text-[11px] text-ink/40">{copy.length} caracteres</span>
          </Field>
          <Field label="Hashtags" className="sm:col-span-3">
            <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Artes</p>
          {assets.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {assets.map((path) => (
                <div key={path} className="relative h-24 w-24 overflow-hidden rounded-sm border border-ink/10 bg-paper">
                  {previews[path] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previews[path]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="m-auto mt-8 text-ink/30" size={20} />
                  )}
                  <button
                    type="button"
                    onClick={() => removeAsset(path)}
                    className="absolute right-1 top-1 rounded-full bg-ink/70 px-1.5 text-xs text-paper"
                    aria-label="Quitar arte"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <input
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className={`${inputClass} mt-2`}
          />
        </div>

        {members.length > 0 && (
          <div className="grid gap-4 rounded-sm bg-paper p-3 sm:grid-cols-2">
            <Field label="Asignar tarea a (opcional)">
              <select value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className={`${inputClass} bg-card`}>
                <option value="">Nadie</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Para cuándo">
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className={`${inputClass} bg-card`}
              />
            </Field>
            <p className="text-xs text-ink/40 sm:col-span-2">
              Se crea una tarea en &quot;Tareas&quot; ligada a esta publicación. Si no pones fecha, vence el día de la publicación.
            </p>
          </div>
        )}

        <Field label="Notas internas / comentarios del cliente">
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {post && (
              <>
                <Button type="button" variant="danger" onClick={handleDelete}>
                  Eliminar
                </Button>
                <Button type="button" variant="ghost" onClick={handleDuplicate}>
                  Duplicar
                </Button>
              </>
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
