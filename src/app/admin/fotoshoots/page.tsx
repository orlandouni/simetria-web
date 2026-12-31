"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import { ArrowLeft, Copy, ExternalLink, Heart, ImagePlus, Plus, Send, Trash2 } from "lucide-react";
import {
  adminClient,
  errorMessage,
  listAll,
  listClients,
  type Client,
  type GalleryPhoto,
  type PhotoGallery,
  type Task,
} from "@/lib/admin/client";
import { GALLERY_STATUSES, fileSize, findOption, formatDate, toISODate } from "@/lib/admin/constants";
import { Badge, Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";
import { useSession } from "@/lib/admin/session";

const photosOf = (g: PhotoGallery) => (g.photos ?? []).filter((p): p is GalleryPhoto => !!p);

/** Quita lo que el cliente ya opinó para mandar solo lo que guarda el equipo. */
const clean = (p: GalleryPhoto): GalleryPhoto => ({
  path: p.path,
  previewPath: p.previewPath ?? null,
  name: p.name,
  size: p.size ?? null,
  selected: p.selected ?? null,
  comment: p.comment ?? null,
});

/** Desde dic-2026 solo se guarda la versión ligera; las galerías viejas conservan su original. */
const isLight = (p: GalleryPhoto) => p.path.includes("/previews/");

/**
 * Versión ligera (máx. 1600 px, JPG), que es lo único que se guarda en la nube.
 * Si el navegador no puede leer la imagen (HEIC, RAW...), regresa null y esa
 * foto no se sube.
 */
async function makePreview(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    // Fondo blanco: el JPG no tiene transparencia y un PNG saldría con fondo negro
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82));
  } catch {
    return null;
  }
}

const safeName = (name: string) => name.replace(/[^\w.\-]+/g, "_");

export default function FotoshootsPage() {
  const session = useSession();
  const canEdit = session.isAdmin || session.role === "fotografo";
  const [galleries, setGalleries] = useState<PhotoGallery[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<PhotoGallery | "new" | null>(null);

  const load = useCallback(async () => {
    const [g, c] = await Promise.all([
      listAll((nextToken) => adminClient.models.PhotoGallery.list({ nextToken })),
      listClients(session.isAdmin),
    ]);
    setGalleries(
      g.sort((a, b) => (b.shootDate ?? b.createdAt).localeCompare(a.shootDate ?? a.createdAt))
    );
    setClients(c);
    setLoading(false);
  }, [session.isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const clientName = useCallback(
    (id: string) => clients.find((c) => c.id === id)?.name ?? "Cliente",
    [clients]
  );
  const open = galleries.find((g) => g.id === openId);

  if (open) {
    return (
      <GalleryDetail
        gallery={open}
        client={clients.find((c) => c.id === open.clientId)}
        canEdit={canEdit}
        isAdmin={session.isAdmin}
        onBack={() => setOpenId(null)}
        onEdit={() => setEditing(open)}
        onChanged={load}
        modal={
          editing && (
            <GalleryModal
              gallery={editing === "new" ? undefined : editing}
              clients={clients}
              isAdmin={session.isAdmin}
              onClose={() => setEditing(null)}
              onSaved={async (id) => {
                setEditing(null);
                await load();
                setOpenId(id);
              }}
            />
          )
        }
      />
    );
  }

  const visible = galleries.filter((g) => !clientFilter || g.clientId === clientFilter);

  return (
    <>
      <PageHeader
        title="Fotoshoots"
        subtitle="Sube las fotos de cada sesión: el cliente las ve, elige y aprueba en su portal, y las originales se entregan con link de Drive."
        actions={
          canEdit && (
            <Button onClick={() => setEditing("new")}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Nueva galería
              </span>
            </Button>
          )
        }
      />

      <div className="mt-6">
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className={`${inputClass} mt-0 w-auto`}
        >
          <option value="">Todos los clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Empty>Cargando...</Empty>
      ) : visible.length === 0 ? (
        <Empty>Todavía no hay galerías. Crea una después de cada fotoshoot.</Empty>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((g) => {
            const photos = photosOf(g);
            const chosen = photos.filter((p) => p.selected).length;
            return (
              <button key={g.id} onClick={() => setOpenId(g.id)} className="text-left">
                <Card className="h-full transition hover:border-azul/40">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-ink/40">
                      {clientName(g.clientId)}
                    </p>
                    <Badge option={findOption(GALLERY_STATUSES, g.status)} />
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-ink">{g.title}</h3>
                  <p className="mt-1 text-sm text-ink/60">
                    {g.shootDate ? formatDate(g.shootDate) : "Sin fecha"} · {photos.length} fotos
                    {chosen > 0 && ` · ${chosen} elegidas`}
                  </p>
                  {g.status === "cambios" && g.clientComment && (
                    <p className="mt-2 line-clamp-2 rounded-sm bg-amber-50 p-2 text-xs text-amber-800">
                      “{g.clientComment}”
                    </p>
                  )}
                </Card>
              </button>
            );
          })}
        </div>
      )}

      {editing && (
        <GalleryModal
          gallery={editing === "new" ? undefined : editing}
          clients={clients}
          isAdmin={session.isAdmin}
          onClose={() => setEditing(null)}
          onSaved={async (id) => {
            setEditing(null);
            await load();
            setOpenId(id);
          }}
        />
      )}
    </>
  );
}

// ---------------- Detalle de una galería ----------------

function GalleryDetail({
  gallery,
  client,
  canEdit,
  isAdmin,
  onBack,
  onEdit,
  onChanged,
  modal,
}: {
  gallery: PhotoGallery;
  client?: Client;
  canEdit: boolean;
  isAdmin: boolean;
  onBack: () => void;
  onEdit: () => void;
  onChanged: () => Promise<void>;
  modal: React.ReactNode;
}) {
  const photos = photosOf(gallery);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState("");
  const [onlyChosen, setOnlyChosen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const requested = useRef(new Set<string>());

  // Links para ver las miniaturas (los pide una sola vez por foto)
  useEffect(() => {
    photos.forEach((p) => {
      const key = p.previewPath || p.path;
      if (requested.current.has(key)) return;
      requested.current.add(key);
      getUrl({ path: key, options: { expiresIn: 3600 } })
        .then(({ url }) => setUrls((prev) => ({ ...prev, [key]: url.toString() })))
        .catch(() => requested.current.delete(key));
    });
  }, [photos]);

  const chosen = photos.filter((p) => p.selected);
  const shown = onlyChosen ? chosen : photos;
  const missingLink = !gallery.downloadLink && photos.some(isLight);

  async function save(fields: Partial<PhotoGallery>) {
    const { errors } = await adminClient.models.PhotoGallery.update({ id: gallery.id, ...fields });
    if (errors) throw errors;
  }

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    let current = photos.map(clean);
    const base = `galerias/${gallery.clientId}/${gallery.id}`;
    const unreadable: string[] = [];
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        setProgress(`Subiendo ${i + 1} de ${list.length}: ${file.name}`);
        const preview = await makePreview(file);
        if (!preview) {
          unreadable.push(file.name);
          continue;
        }
        const stamp = `${Date.now()}-${safeName(file.name)}`;
        const path = `${base}/previews/${stamp.replace(/\.[^.]+$/, "")}.jpg`;
        await uploadData({ path, data: preview, options: { contentType: "image/jpeg" } }).result;
        // El nombre es el del archivo original, para encontrarlo después en Drive
        current = [
          ...current,
          { path, previewPath: null, name: file.name, size: preview.size, selected: false, comment: null },
        ];
        // Se guarda después de cada foto para no perder nada si se corta la subida
        await save({ photos: current });
      }
    } catch (err) {
      alert("Error al subir: " + errorMessage(err));
    } finally {
      setProgress("");
      if (fileInput.current) fileInput.current.value = "";
      await onChanged();
      if (unreadable.length > 0) {
        alert(
          `Fotos que no se subieron: ${unreadable.length}. El navegador no puede leer su formato (HEIC, RAW...). ` +
            `Expórtalas a JPG y vuelve a subirlas; las originales van en Drive.\n\n${unreadable.join("\n")}`
        );
      }
    }
  }

  async function removePhoto(p: GalleryPhoto) {
    if (!confirm(`¿Quitar "${p.name}" de la galería?`)) return;
    try {
      await save({ photos: photos.filter((x) => x.path !== p.path).map(clean) });
      await Promise.all(
        [p.path, p.previewPath].filter((x): x is string => !!x).map((path) => remove({ path }).catch(() => {}))
      );
      await onChanged();
    } catch (err) {
      alert("Error: " + errorMessage(err));
    }
  }

  async function publish() {
    if (photos.length === 0) return alert("Sube al menos una foto antes de publicar.");
    if (
      missingLink &&
      !confirm("Esta galería no tiene el link de Drive, así que el cliente solo podrá descargar la versión ligera. ¿Publicar de todos modos?")
    ) {
      return;
    }
    setBusy(true);
    try {
      await save({ status: "publicada", publishedAt: new Date().toISOString() });
      if (
        isAdmin &&
        client?.email &&
        confirm(`Galería publicada. ¿Avisarle por correo a ${client.contactName || client.name} (${client.email})?`)
      ) {
        const { errors } = await adminClient.mutations.sendEmail({
          to: client.email,
          subject: `Tus fotos están listas: ${gallery.title}`,
          body:
            `Hola${client.contactName ? ` ${client.contactName.split(" ")[0]}` : ""},\n\n` +
            `Ya puedes ver las fotos de "${gallery.title}" en tu portal:\n` +
            `${window.location.origin}/portal\n\n` +
            (gallery.downloadLink ? "Ahí mismo está el link para descargar las originales.\n\n" : "") +
            (gallery.maxSelections
              ? `Elige tus ${gallery.maxSelections} favoritas y apruébalas desde ahí.\n\n`
              : "Cuando las revises, apruébalas o dinos qué cambiar desde ahí.\n\n") +
            "Saludos,\nSimetría",
        });
        if (errors) alert("La galería se publicó, pero el correo no salió: " + errorMessage(errors));
      }
      await onChanged();
    } catch (err) {
      alert("Error: " + errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function backToDraft() {
    if (!confirm("El cliente dejará de ver esta galería hasta que la vuelvas a publicar. ¿Continuar?")) return;
    try {
      await save({ status: "borrador" });
      await onChanged();
    } catch (err) {
      alert("Error: " + errorMessage(err));
    }
  }

  async function handleDelete() {
    if (!confirm(`¿Eliminar la galería "${gallery.title}" y sus ${photos.length} fotos? No se puede deshacer.`)) return;
    setBusy(true);
    try {
      const paths = photos.flatMap((p) => [p.path, p.previewPath]).filter((x): x is string => !!x);
      for (const path of paths) await remove({ path }).catch(() => {});
      const { errors } = await adminClient.models.PhotoGallery.delete({ id: gallery.id });
      if (errors) throw errors;
      await onChanged();
      onBack();
    } catch (err) {
      alert("Error al eliminar: " + errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function copyChosen() {
    navigator.clipboard
      .writeText(chosen.map((p) => p.name).join("\n"))
      .then(() => alert(`Se copiaron ${chosen.length} nombres de archivo.`))
      .catch(() => alert(chosen.map((p) => p.name).join("\n")));
  }

  return (
    <>
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-ink/60 hover:text-ink">
        <ArrowLeft size={16} /> Fotoshoots
      </button>
      <PageHeader
        title={gallery.title}
        subtitle={`${client?.name ?? "Cliente"} · ${gallery.shootDate ? formatDate(gallery.shootDate) : "sin fecha"} · ${photos.length} fotos`}
        actions={
          canEdit && (
            <>
              <Button variant="ghost" onClick={onEdit}>
                Editar datos
              </Button>
              {gallery.status === "borrador" || gallery.status === "cambios" ? (
                <Button onClick={publish} disabled={busy}>
                  <span className="flex items-center gap-1">
                    <Send size={14} /> {gallery.status === "cambios" ? "Volver a enviar al cliente" : "Publicar al cliente"}
                  </span>
                </Button>
              ) : (
                <Button variant="ghost" onClick={backToDraft}>
                  Ocultar al cliente
                </Button>
              )}
            </>
          )
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Badge option={findOption(GALLERY_STATUSES, gallery.status)} />
        {gallery.maxSelections ? (
          <span className="text-sm text-ink/60">
            El cliente eligió {chosen.length} de {gallery.maxSelections}
          </span>
        ) : chosen.length > 0 ? (
          <span className="text-sm text-ink/60">El cliente eligió {chosen.length}</span>
        ) : null}
        {gallery.clientDecisionAt && (
          <span className="text-xs text-ink/40">
            Respuesta del cliente: {new Date(gallery.clientDecisionAt).toLocaleString("es-MX")}
          </span>
        )}
      </div>
      {gallery.clientComment && (
        <Card className="mt-3 text-sm">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink/50">Comentario del cliente</p>
          <p className="mt-1 whitespace-pre-line text-ink/80">{gallery.clientComment}</p>
        </Card>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {canEdit && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
            <Button onClick={() => fileInput.current?.click()} disabled={!!progress}>
              <span className="flex items-center gap-1">
                <ImagePlus size={14} /> Subir fotos
              </span>
            </Button>
          </>
        )}
        {chosen.length > 0 && (
          <>
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input type="checkbox" checked={onlyChosen} onChange={(e) => setOnlyChosen(e.target.checked)} />
              Solo las elegidas
            </label>
            <Button variant="ghost" className="px-3 py-1" onClick={copyChosen}>
              <span className="flex items-center gap-1">
                <Copy size={13} /> Copiar nombres elegidos
              </span>
            </Button>
          </>
        )}
        {gallery.downloadLink && (
          <a
            href={gallery.downloadLink}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-sm text-azul hover:underline"
          >
            <ExternalLink size={14} /> Originales en Drive
          </a>
        )}
        {progress && <span className="text-sm text-azul">{progress}</span>}
      </div>
      {canEdit && (
        <p className="mt-2 text-xs text-ink/50">
          Aquí se guarda solo una versión ligera de cada foto. Sube las originales a Drive.
        </p>
      )}
      {canEdit && missingLink && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-sm border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <span className="flex-1">Falta el link de Drive con las originales.</span>
          <Button variant="ghost" className="px-3 py-1" onClick={onEdit}>
            Agregar link
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <Empty>{canEdit ? "Sube las fotos editadas de la sesión." : "Esta galería todavía no tiene fotos."}</Empty>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => {
            const src = urls[p.previewPath || p.path];
            return (
              <div key={p.path} className="group relative overflow-hidden rounded-sm border border-ink/10 bg-card">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />
                ) : (
                  <div className="aspect-square w-full animate-pulse bg-ink/5" />
                )}
                {p.selected && (
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-azul px-2 py-0.5 text-[10px] text-paper">
                    <Heart size={11} fill="currentColor" /> Elegida
                  </span>
                )}
                {canEdit && (
                  <button
                    onClick={() => removePhoto(p)}
                    aria-label="Quitar foto"
                    className="absolute right-2 top-2 hidden rounded-full bg-paper/90 p-1.5 text-red-600 group-hover:block"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
                <p className="truncate px-2 py-1 text-[11px] text-ink/60" title={p.name}>
                  {p.name} <span className="text-ink/30">{fileSize(p.size)}</span>
                </p>
                {p.comment && <p className="px-2 pb-2 text-[11px] text-amber-700">“{p.comment}”</p>}
              </div>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <div className="mt-10 border-t border-ink/10 pt-4">
          <Button variant="danger" onClick={handleDelete} disabled={busy}>
            Eliminar galería
          </Button>
        </div>
      )}
      {modal}
    </>
  );
}

// ---------------- Alta / edición ----------------

function GalleryModal({
  gallery,
  clients,
  isAdmin,
  onClose,
  onSaved,
}: {
  gallery?: PhotoGallery;
  clients: Client[];
  isAdmin: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [clientId, setClientId] = useState(gallery?.clientId ?? "");
  const [title, setTitle] = useState(gallery?.title ?? "");
  const [shootDate, setShootDate] = useState(gallery?.shootDate ?? toISODate(new Date()));
  const [description, setDescription] = useState(gallery?.description ?? "");
  const [maxSelections, setMaxSelections] = useState(gallery?.maxSelections ? String(gallery.maxSelections) : "");
  const [downloadLink, setDownloadLink] = useState(gallery?.downloadLink ?? "");
  const [taskId, setTaskId] = useState(gallery?.taskId ?? "");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [saving, setSaving] = useState(false);

  // Fotoshoots del calendario de este cliente, para ligar la galería con su tarea
  useEffect(() => {
    if (!clientId) return;
    listAll((nextToken) =>
      adminClient.models.Task.list({ filter: { clientId: { eq: clientId }, type: { eq: "fotoshoot" } }, nextToken })
    )
      .then((t) => setTasks(t.sort((a, b) => (b.dueDate ?? "").localeCompare(a.dueDate ?? ""))))
      .catch(() => setTasks([]));
  }, [clientId]);

  const sortedClients = useMemo(() => clients.filter((c) => c.status !== "terminado"), [clients]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      clientId,
      title: title.trim(),
      shootDate: shootDate || null,
      description: description.trim() || null,
      maxSelections: maxSelections ? Number(maxSelections) : null,
      downloadLink: downloadLink.trim() || null,
      taskId: taskId || null,
    };
    try {
      // Al editar solo se manda lo que cambió: el fotógrafo no tiene permiso de
      // enviar campos vacíos, aunque ya estuvieran vacíos.
      const changed = Object.fromEntries(
        Object.entries(payload).filter(([key, value]) => value !== (gallery?.[key as keyof typeof payload] ?? null))
      ) as Partial<typeof payload>;
      const res = gallery
        ? await adminClient.models.PhotoGallery.update({ id: gallery.id, ...changed })
        : await adminClient.models.PhotoGallery.create({ ...payload, status: "borrador", photos: [] });
      if (res.errors || !res.data) throw res.errors ?? new Error("No se guardó");
      onSaved(res.data.id);
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={gallery ? "Editar galería" : "Nueva galería"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Cliente *">
          <select
            required
            disabled={!!gallery}
            value={clientId}
            onChange={(e) => {
              setClientId(e.target.value);
              setTaskId("");
            }}
            className={inputClass}
          >
            <option value="" disabled>
              Selecciona
            </option>
            {sortedClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Título *" className="sm:col-span-2">
            <input
              required
              value={title}
              placeholder="Ej. Fotoshoot de producto diciembre"
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fecha de la sesión">
            <input type="date" value={shootDate} onChange={(e) => setShootDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
        {tasks.length > 0 && (
          <Field label="Fotoshoot del calendario (opcional)">
            <select value={taskId} onChange={(e) => setTaskId(e.target.value)} className={inputClass}>
              <option value="">Ninguno</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} {t.dueDate ? `· ${formatDate(t.dueDate)}` : ""}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Mensaje para el cliente">
          <textarea
            rows={3}
            value={description}
            placeholder="Ej. Aquí están las 60 fotos editadas. Elige tus 20 favoritas para retoque final."
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fotos que puede elegir">
            <input
              type="number"
              min="1"
              value={maxSelections}
              placeholder="Sin límite"
              onChange={(e) => setMaxSelections(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Link de Drive con las originales">
            <input
              type="url"
              value={downloadLink}
              placeholder="https://drive.google.com/..."
              onChange={(e) => setDownloadLink(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <p className="text-xs text-ink/50">
          En Drive, comparte la carpeta como “Cualquier persona con el enlace” para que el cliente pueda abrirla. Puedes
          agregar el link después.
        </p>
        {!isAdmin && !gallery && (
          <p className="text-xs text-ink/50">Solo un admin puede eliminar galerías.</p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
