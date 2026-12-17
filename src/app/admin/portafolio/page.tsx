"use client";

import { useEffect, useMemo, useState } from "react";
import { getUrl, remove, uploadData } from "aws-amplify/storage";
import { ArrowLeft, ArrowRight, Pencil, Star, Trash2, X } from "lucide-react";
import { adminClient, errorMessage, listAll, type PortfolioItem } from "@/lib/admin/client";
import { storagePath } from "@/lib/storagePath";
import { Button, Card, Empty, Field, Modal, PageHeader, inputClass } from "@/components/admin/ui";

const CATEGORIES = ["Redes sociales", "Fotoshoots", "Páginas web"];

function cleanPaths(item: PortfolioItem): string[] {
  // storagePath convierte los links temporales viejos en ruta; al guardar el
  // proyecto desde el admin, la ruta limpia queda guardada para siempre.
  return (item.imageUrls ?? []).filter((p): p is string => !!p).map(storagePath);
}

async function uploadPhotos(files: File[], onProgress: (msg: string) => void) {
  const paths: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress(`Subiendo ${i + 1} de ${files.length}...`);
    const safeName = file.name.replace(/[^\w.\-]+/g, "_");
    const path = `portafolio/${Date.now()}-${i}-${safeName}`;
    await uploadData({ path, data: file, options: { contentType: file.type } }).result;
    paths.push(path);
  }
  return paths;
}

async function removeFiles(paths: string[]) {
  for (const path of paths) {
    try {
      await remove({ path });
    } catch (err) {
      console.error("No se pudo borrar", path, err);
    }
  }
}

// Cache de URLs firmadas para no pedirlas otra vez al abrir el editor.
const urlCache = new Map<string, string>();

function usePhotoUrls(paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.join("|");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const next: Record<string, string> = {};
      for (const path of paths) {
        if (urlCache.has(path)) {
          next[path] = urlCache.get(path)!;
          continue;
        }
        try {
          const { url } = await getUrl({ path });
          urlCache.set(path, url.toString());
          next[path] = url.toString();
        } catch {
          // la foto ya no existe en S3; se muestra como faltante
        }
      }
      if (!cancelled) setUrls(next);
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return urls;
}

function Thumb({ url, className = "" }: { url?: string; className?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" loading="lazy" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`flex h-full w-full items-center justify-center bg-ink/5 text-[10px] text-ink/40 ${className}`}>
      sin foto
    </div>
  );
}

export default function PortafolioAdminPage() {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [filter, setFilter] = useState("Todos");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<PortfolioItem | null>(null);

  async function loadItems() {
    const data = await listAll((nextToken) =>
      adminClient.models.PortfolioItem.list({ nextToken })
    );
    data.sort((a, b) => a.name.localeCompare(b.name));
    setItems(data);
    setLoading(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadItems();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const paths = await uploadPhotos(files, setProgress);
      const { errors } = await adminClient.models.PortfolioItem.create({
        name,
        category,
        imageUrls: paths,
      });
      if (errors) throw errors;
      setName("");
      setFiles([]);
      (e.target as HTMLFormElement).reset();
      await loadItems();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
      setProgress("");
    }
  }

  async function handleDelete(item: PortfolioItem) {
    const count = cleanPaths(item).length;
    if (!confirm(`¿Eliminar "${item.name}" y sus ${count} foto(s) del portafolio? No se puede deshacer.`)) return;
    try {
      const { errors } = await adminClient.models.PortfolioItem.delete({ id: item.id });
      if (errors) throw errors;
      await removeFiles(cleanPaths(item));
      await loadItems();
    } catch (err) {
      alert("Error al eliminar: " + errorMessage(err));
    }
  }

  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          (filter === "Todos" || i.category === filter) &&
          i.name.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [items, filter, search]
  );

  return (
    <>
      <PageHeader
        title="Portafolio web"
        subtitle="Proyectos que se muestran en la página pública de portafolio."
      />

      <Card className="mt-6">
        <form onSubmit={handleAdd}>
          <h2 className="font-display text-lg font-bold tracking-tight text-ink">
            Agregar proyecto
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Nombre del cliente">
              <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Categoría">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Fotos (puedes seleccionar varias)" className="sm:col-span-2">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                className={inputClass}
              />
              {files.length > 0 && (
                <span className="mt-2 block text-xs text-ink/50">
                  {files.length} archivo(s) seleccionado(s)
                </span>
              )}
            </Field>
          </div>
          <Button type="submit" disabled={saving} className="mt-5">
            {saving ? progress || "Guardando..." : "Agregar"}
          </Button>
        </form>
      </Card>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          placeholder="Buscar cliente..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} max-w-xs`}
        />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className={`${inputClass} max-w-[200px]`}>
          <option>Todos</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <Empty>Cargando...</Empty>
        ) : visible.length === 0 ? (
          <Empty>{items.length === 0 ? "Todavía no hay proyectos." : "Nada coincide con el filtro."}</Empty>
        ) : (
          visible.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onEdit={() => setEditing(item)}
              onDelete={() => handleDelete(item)}
            />
          ))
        )}
      </div>

      {editing && (
        <EditModal
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await loadItems();
          }}
        />
      )}
    </>
  );
}

function ItemCard({
  item,
  onEdit,
  onDelete,
}: {
  item: PortfolioItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const paths = cleanPaths(item);
  const preview = paths.slice(0, 4);
  const urls = usePhotoUrls(preview);
  return (
    <div className="overflow-hidden rounded-sm border border-ink/10 bg-card shadow-sm">
      <button type="button" onClick={onEdit} className="grid h-40 w-full grid-cols-2 grid-rows-2 gap-0.5 bg-ink/5">
        {preview.length === 0 ? (
          <div className="col-span-2 row-span-2 flex items-center justify-center text-xs text-ink/40">
            Sin fotos
          </div>
        ) : (
          preview.map((p, i) => (
            <div
              key={p}
              className={`overflow-hidden ${preview.length === 1 ? "col-span-2 row-span-2" : preview.length === 2 ? "row-span-2" : preview.length === 3 && i === 0 ? "row-span-2" : ""}`}
            >
              <Thumb url={urls[p]} />
            </div>
          ))
        )}
      </button>
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-display font-bold text-ink">{item.name}</p>
          <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
            {item.category} · {paths.length} foto(s)
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" onClick={onEdit} title="Ver y editar fotos">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="danger" onClick={onDelete} title="Eliminar proyecto">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function EditModal({
  item,
  onClose,
  onSaved,
}: {
  item: PortfolioItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const original = cleanPaths(item);
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category);
  const [paths, setPaths] = useState<string[]>(original);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const urls = usePhotoUrls(original);

  const removed = original.filter((p) => !paths.includes(p));

  function move(index: number, delta: number) {
    setPaths((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function makeCover(index: number) {
    setPaths((prev) => [prev[index], ...prev.filter((_, i) => i !== index)]);
  }

  async function save() {
    setSaving(true);
    try {
      const added = await uploadPhotos(newFiles, setProgress);
      setProgress("Guardando...");
      const { errors } = await adminClient.models.PortfolioItem.update({
        id: item.id,
        name: name.trim() || item.name,
        category,
        imageUrls: [...paths, ...added],
      });
      if (errors) throw errors;
      if (removed.length) {
        setProgress("Borrando fotos quitadas...");
        await removeFiles(removed);
      }
      await onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
      setProgress("");
    }
  }

  return (
    <Modal title={`Editar: ${item.name}`} onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre del cliente">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Categoría">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>

      <p className="mt-5 font-mono text-xs uppercase tracking-wider text-ink/50">
        Fotos ({paths.length}) · la primera es la portada
      </p>
      {paths.length === 0 ? (
        <p className="mt-2 text-sm text-ink/50">Este proyecto no tiene fotos.</p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {paths.map((p, i) => (
            <div key={p} className="group relative aspect-square overflow-hidden rounded-sm border border-ink/10">
              <button type="button" className="h-full w-full" onClick={() => setZoom(urls[p] ?? null)}>
                <Thumb url={urls[p]} />
              </button>
              {i === 0 && (
                <span className="absolute left-1 top-1 rounded-full bg-azul px-2 py-0.5 font-mono text-[10px] uppercase text-paper">
                  Portada
                </span>
              )}
              <button
                type="button"
                title="Quitar foto"
                onClick={() => setPaths((prev) => prev.filter((x) => x !== p))}
                className="absolute right-1 top-1 rounded-full bg-paper/90 p-1 text-red-600 shadow hover:bg-paper"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/60 p-1">
                <button type="button" title="Mover a la izquierda" disabled={i === 0} onClick={() => move(i, -1)} className="p-1 text-paper disabled:opacity-30">
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button type="button" title="Hacer portada" disabled={i === 0} onClick={() => makeCover(i)} className="p-1 text-paper disabled:opacity-30">
                  <Star className="h-3.5 w-3.5" />
                </button>
                <button type="button" title="Mover a la derecha" disabled={i === paths.length - 1} onClick={() => move(i, 1)} className="p-1 text-paper disabled:opacity-30">
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {removed.length > 0 && (
        <p className="mt-3 text-xs text-red-600">
          Se borrarán {removed.length} foto(s) al guardar.{" "}
          <button type="button" className="underline" onClick={() => setPaths(original)}>
            Deshacer
          </button>
        </p>
      )}

      <Field label="Agregar más fotos" className="mt-5">
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => setNewFiles(Array.from(e.target.files ?? []))}
          className={inputClass}
        />
        {newFiles.length > 0 && (
          <span className="mt-2 block text-xs text-ink/50">
            {newFiles.length} foto(s) nueva(s) se agregarán al final
          </span>
        )}
      </Field>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? progress || "Guardando..." : "Guardar cambios"}
        </Button>
      </div>

      {zoom && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/80 p-6"
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" className="max-h-full max-w-full rounded-sm shadow-xl" />
        </div>
      )}
    </Modal>
  );
}
