"use client";

import { useEffect, useState } from "react";
import { getUrl, uploadData } from "aws-amplify/storage";
import { ExternalLink, FileIcon } from "lucide-react";
import { adminClient, errorMessage, type Client, type Task, type TeamMember } from "@/lib/admin/client";
import { NETWORKS, PRIORITIES, ROLES, TASK_STATUSES, TASK_TYPES, findOption, formatDate, labelOf } from "@/lib/admin/constants";
import { useSession } from "@/lib/admin/session";
import { Badge, Button, Field, Modal, inputClass } from "./ui";

/** Crear o editar una tarea / actividad (fotoshoot, contenido, web...). */
export function TaskModal({
  task,
  defaults,
  members,
  clients,
  onClose,
  onSaved,
}: {
  task?: Task;
  defaults?: { dueDate?: string; clientId?: string; type?: string; network?: string };
  members: TeamMember[];
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const session = useSession();
  const [title, setTitle] = useState(task?.title ?? "");
  const [type, setType] = useState(task?.type ?? defaults?.type ?? "contenido");
  const [network, setNetwork] = useState(task ? (task.network ?? "") : (defaults?.network ?? ""));
  const [description, setDescription] = useState(task?.description ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? (session.canAssign ? "" : session.memberId));
  const [clientId, setClientId] = useState(task?.clientId ?? defaults?.clientId ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? defaults?.dueDate ?? "");
  const [startTime, setStartTime] = useState(task?.startTime ?? "");
  const [endTime, setEndTime] = useState(task?.endTime ?? "");
  const [location, setLocation] = useState(task?.location ?? "");
  const [priority, setPriority] = useState(task?.priority ?? "normal");
  const [saving, setSaving] = useState(false);

  const isEvent = type === "fotoshoot" || type === "reunion";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const member = members.find((m) => m.id === assigneeId);
    const assigneeOwner = session.canAssign ? member?.owner : session.ownerKey;
    // Sin permiso de asignar, al editar no se manda el responsable (se queda el que tenía)
    const assignee =
      session.canAssign || !task
        ? { assigneeId: session.canAssign ? assigneeId : session.memberId, assigneeOwner: assigneeOwner ?? "" }
        : null;
    if (assignee && !assignee.assigneeOwner) {
      alert("Esa persona todavía no completa su perfil en el panel.");
      return;
    }
    setSaving(true);
    const payload = {
      title: title.trim(),
      type,
      network: network || null,
      description: description.trim() || null,
      clientId: clientId || null,
      dueDate: dueDate || null,
      startTime: startTime || null,
      endTime: endTime || null,
      location: location.trim() || null,
      priority,
    };
    try {
      const res = task
        ? await adminClient.models.Task.update({ id: task.id, ...payload, ...assignee })
        : await adminClient.models.Task.create({
            ...payload,
            ...assignee!,
            status: "pendiente",
            extra: !session.canAssign,
            createdById: session.memberId || null,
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
    if (!task || !confirm(`¿Eliminar "${task.title}"?`)) return;
    const { errors } = await adminClient.models.Task.delete({ id: task.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal wide title={task ? "Editar actividad" : session.canAssign ? "Nueva actividad" : "Actividad extra"} onClose={onClose}>
      {!session.canAssign && !task && (
        <p className="mb-4 text-sm text-ink/60">
          Registra algo extra que hiciste o vas a hacer. Quedará a tu nombre y pasará por revisión.
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {TASK_TYPES.map((t) => (
            <button
              type="button"
              key={t.value}
              onClick={() => setType(t.value)}
              className={`rounded-full border px-3 py-1 text-xs ${
                type === t.value ? "border-ink bg-ink text-paper" : "border-ink/15 text-ink/60"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <Field label="Qué hay que hacer *">
          <input
            required
            value={title}
            placeholder={
              type === "fotoshoot"
                ? "Ej. Fotoshoot de platillos nuevos"
                : type === "web"
                  ? "Ej. Cambiar precios en la página"
                  : "Ej. Grabar 3 reels de la promo"
            }
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Detalles / brief">
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {session.canAssign && (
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
          <Field label="Red social">
            <select value={network} onChange={(e) => setNetwork(e.target.value)} className={inputClass}>
              <option value="">{task?.postId ? "La de su publicación" : "Ninguna"}</option>
              {NETWORKS.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={isEvent ? "Día *" : "Fecha de entrega *"}>
            <input
              type="date"
              required // sin fecha no aparece en su día del calendario
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={isEvent ? "Hora inicio" : "Hora"}>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Hora fin">
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputClass} />
            </Field>
          </div>
          {(isEvent || location) && (
            <Field label={type === "reunion" ? "Lugar o link" : "Dirección / locación"} className="sm:col-span-2">
              <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} />
            </Field>
          )}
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
            {task && session.canAssign && (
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

/** Vista de solo lectura de una actividad, con sus entregables. */
export function TaskDetails({
  task,
  network = task.network,
  member,
  client,
  onClose,
}: {
  task: Task;
  /** Red de la tarea, o la de su publicación si la tarea no tiene una propia. */
  network?: string | null;
  member?: TeamMember;
  client?: Client;
  onClose: () => void;
}) {
  return (
    <Modal title={task.title} onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        {network && <Badge option={findOption(NETWORKS, network)} />}
        <Badge option={findOption(TASK_TYPES, task.type ?? "otro")} />
        <Badge option={findOption(TASK_STATUSES, task.status)} />
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        <Row label="Responsable" value={member?.name} />
        <Row label="Cliente" value={client?.name} />
        <Row
          label="Cuándo"
          value={
            task.dueDate
              ? `${formatDate(task.dueDate)}${task.startTime ? ` · ${task.startTime}` : ""}${
                  task.endTime ? ` a ${task.endTime}` : ""
                }`
              : undefined
          }
        />
        <Row label="Lugar" value={task.location} />
      </dl>
      {task.description && <p className="mt-4 whitespace-pre-line text-sm text-ink/70">{task.description}</p>}
      <Deliverables task={task} />
    </Modal>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink/40">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}

/** Lista de entregables (link y archivos) de una tarea. */
export function Deliverables({ task }: { task: Task }) {
  const paths = (task.deliveryPaths ?? []).filter((p): p is string => !!p);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    paths.forEach((path) =>
      getUrl({ path })
        .then(({ url }) => setUrls((u) => ({ ...u, [path]: url.toString() })))
        .catch(() => {})
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, paths.length]);

  if (!task.deliveryLink && paths.length === 0 && !task.deliveryNote) return null;
  return (
    <div className="mt-3 rounded-sm bg-paper p-3 text-sm">
      <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">Entrega</p>
      {task.deliveryNote && <p className="mt-1 whitespace-pre-line text-ink/70">{task.deliveryNote}</p>}
      {task.deliveryLink && (
        <a
          href={task.deliveryLink}
          target="_blank"
          rel="noreferrer"
          className="mt-1 flex items-center gap-1 text-azul hover:underline"
        >
          <ExternalLink size={13} /> Abrir link de entrega
        </a>
      )}
      {paths.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {paths.map((p) => {
            const name = p.split("/").pop()?.replace(/^\d+-/, "") ?? p;
            const isImg = /\.(jpe?g|png|webp|gif|heic)$/i.test(p);
            return (
              <a
                key={p}
                href={urls[p]}
                target="_blank"
                rel="noreferrer"
                className="flex h-20 w-20 flex-col items-center justify-center overflow-hidden rounded-sm border border-ink/10 bg-card text-[10px] text-ink/60"
                title={name}
              >
                {isImg && urls[p] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[p]} alt={name} className="h-full w-full object-cover" />
                ) : (
                  <>
                    <FileIcon size={18} />
                    <span className="mt-1 w-full truncate px-1 text-center">{name}</span>
                  </>
                )}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** La persona asignada entrega su trabajo: nota, link y archivos. */
export function DeliveryModal({
  task,
  onClose,
  onSaved,
}: {
  task: Task;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [note, setNote] = useState(task.deliveryNote ?? "");
  const [link, setLink] = useState(task.deliveryLink ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Los links pegados sin "https://" también valen
    const cleanLink = link.trim() && !/^https?:\/\//i.test(link.trim()) ? `https://${link.trim()}` : link.trim();
    setSaving(true);
    try {
      const paths = (task.deliveryPaths ?? []).filter((p): p is string => !!p);
      for (let i = 0; i < files.length; i++) {
        setProgress(`Subiendo ${i + 1} de ${files.length}...`);
        const path = `contenido/entregas/${task.id}/${Date.now()}-${files[i].name}`;
        await uploadData({ path, data: files[i] }).result;
        paths.push(path);
      }
      const { errors } = await adminClient.models.Task.update({
        id: task.id,
        status: "revision",
        deliveryNote: note.trim() || null,
        deliveryLink: cleanLink || null,
        deliveryPaths: paths,
      });
      if (errors) throw errors;
      onSaved();
    } catch (err) {
      alert("Error al entregar: " + errorMessage(err));
    } finally {
      setSaving(false);
      setProgress("");
    }
  }

  return (
    <Modal title={`Entregar: ${task.title}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-ink/60">Todo es opcional: puedes entregarla sin nota, link ni archivos.</p>
        <Field label="Nota de entrega (opcional)">
          <textarea
            rows={3}
            value={note}
            placeholder="Qué hiciste, qué falta, comentarios..."
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Link de Drive, WeTransfer, Canva... (opcional)">
          <input
            inputMode="url"
            pattern="\s*\S+\.\S+\s*"
            title="Pega un link, por ejemplo drive.google.com/..."
            value={link}
            onChange={(e) => setLink(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Fotos, artes o videos cortos (opcional)">
          <input
            type="file"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-ink/40">
            Para sesiones de fotos completas o videos pesados es mejor mandar link de Drive.
          </span>
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? progress || "Enviando..." : "Enviar a revisión"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
