"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, ImageIcon } from "lucide-react";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type ContentPost,
  type TeamMember,
} from "@/lib/admin/client";
import { useSession } from "@/lib/admin/session";
import {
  NETWORKS,
  POST_FORMATS,
  POST_STATUSES,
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
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [view, setView] = useState<"calendario" | "lista">("calendario");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [editing, setEditing] = useState<{ post?: ContentPost; date?: string } | null>(null);

  const loadPosts = useCallback(async () => {
    const [y, m] = month.split("-").map(Number);
    const first = `${month}-01`;
    const last = toISODate(new Date(y, m, 0));
    const data = await listAll((nextToken) =>
      adminClient.models.ContentPost.list({
        filter: {
          date: { between: [first, last] },
          ...(clientFilter !== "todos" ? { clientId: { eq: clientFilter } } : {}),
        },
        nextToken,
      })
    );
    setPosts(data.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))));
    setLoading(false);
  }, [month, clientFilter]);

  useEffect(() => {
    listClients(session.isAdmin).then(setClients);
    if (session.isAdmin)
      listAll((nextToken) => adminClient.models.TeamMember.list({ nextToken })).then((m) =>
        setMembers(m.filter((x) => x.active !== false && !!x.owner))
      );
  }, [session.isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPosts();
  }, [loadPosts]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const selectedClient = clientFilter !== "todos" ? clientById.get(clientFilter) : undefined;
  const visible = posts.filter((p) => statusFilter === "todos" || p.status === statusFilter);

  function setClient(id: string) {
    router.replace(id === "todos" ? "/admin/contenido" : `/admin/contenido?cliente=${id}`);
  }

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    setMonth(monthKey(new Date(y, m - 1 + delta, 1)));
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
  const counts = POST_STATUSES.map((s) => ({ ...s, n: posts.filter((p) => p.status === s.value).length }));

  return (
    <>
      <PageHeader
        title="Calendario de contenido"
        subtitle={
          selectedClient
            ? `${selectedClient.name}: ${posts.length}${
                selectedClient.postsPerMonth ? ` de ${selectedClient.postsPerMonth}` : ""
              } publicaciones planeadas este mes`
            : "Planea, diseña y aprueba las publicaciones de cada cliente."
        }
        actions={
          <Button onClick={() => setEditing({ date: today })}>
            <span className="flex items-center gap-1">
              <Plus size={14} /> Nueva publicación
            </span>
          </Button>
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <select value={clientFilter} onChange={(e) => setClient(e.target.value)} className={`${inputClass} mt-0 w-auto`}>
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="todos">Todos los estados</option>
          {POST_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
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

      <div className="mt-4 flex flex-wrap gap-2">
        {counts.map((s) => (
          <span key={s.value} className={`rounded-full border px-2.5 py-0.5 text-xs ${s.color}`}>
            {s.label}: {s.n}
          </span>
        ))}
      </div>

      {loading ? (
        <Empty>Cargando publicaciones...</Empty>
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
                          date === today
                            ? "rounded-full bg-azul px-1.5 font-bold text-paper"
                            : "text-ink/50"
                        }`}
                      >
                        {Number(date.slice(8))}
                      </span>
                      <button
                        onClick={() => setEditing({ date })}
                        aria-label={`Agregar publicación el ${date}`}
                        className="rounded p-0.5 text-ink/30 opacity-0 hover:bg-ink/5 hover:text-azul group-hover:opacity-100"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <div className="mt-1 space-y-1">
                      {visible
                        .filter((p) => p.date === date)
                        .map((p) => (
                          <button
                            key={p.id}
                            onClick={() => setEditing({ post: p })}
                            className={`block w-full truncate rounded-sm border px-1.5 py-0.5 text-left text-[11px] ${
                              findOption(POST_STATUSES, p.status).color
                            }`}
                            title={`${p.title} · ${labelOf(POST_STATUSES, p.status)}`}
                          >
                            {clientFilter === "todos" && (
                              <b>{clientById.get(p.clientId)?.name ?? "?"}: </b>
                            )}
                            {labelOf(NETWORKS, p.network).slice(0, 2)} · {p.title}
                          </button>
                        ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : visible.length === 0 ? (
        <Empty>No hay publicaciones este mes.</Empty>
      ) : (
        <div className="mt-4 divide-y divide-ink/10 rounded-sm border border-ink/10 bg-card">
          {visible.map((p) => (
            <button
              key={p.id}
              onClick={() => setEditing({ post: p })}
              className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-paper"
            >
              <span className="w-24 font-mono text-xs text-ink/50">
                {p.date.slice(8)}/{p.date.slice(5, 7)} {p.time ?? ""}
              </span>
              <Badge option={findOption(NETWORKS, p.network)} />
              <span className="min-w-0 flex-1">
                <span className="font-medium text-ink">{p.title}</span>
                {clientFilter === "todos" && (
                  <span className="ml-2 text-xs text-ink/50">{clientById.get(p.clientId)?.name}</span>
                )}
              </span>
              {p.format && <span className="text-xs text-ink/50">{p.format}</span>}
              {(p.assetPaths?.length ?? 0) > 0 && <ImageIcon size={14} className="text-ink/40" />}
              <Badge option={findOption(POST_STATUSES, p.status)} />
            </button>
          ))}
        </div>
      )}

      {editing && (
        <PostModal
          post={editing.post}
          defaultDate={editing.date ?? today}
          defaultClientId={clientFilter !== "todos" ? clientFilter : clients[0]?.id ?? ""}
          clients={clients}
          members={members}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await loadPosts();
          }}
        />
      )}
    </>
  );
}

function PostModal({
  members,
  post,
  defaultDate,
  defaultClientId,
  clients,
  onClose,
  onSaved,
}: {
  post?: ContentPost;
  defaultDate: string;
  defaultClientId: string;
  clients: Client[];
  members: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [assignTo, setAssignTo] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [clientId, setClientId] = useState(post?.clientId ?? defaultClientId);
  const [date, setDate] = useState(post?.date ?? defaultDate);
  const [time, setTime] = useState(post?.time ?? "");
  const [network, setNetwork] = useState(post?.network ?? "instagram");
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
          priority: "normal",
          status: "pendiente",
          extra: false,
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
