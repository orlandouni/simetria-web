"use client";

import { useEffect, useState } from "react";
import { uploadData } from "aws-amplify/storage";
import { adminClient, errorMessage, listAll, type PortfolioItem } from "@/lib/admin/client";
import { Button, Card, Empty, Field, PageHeader, inputClass } from "@/components/admin/ui";

export default function PortafolioAdminPage() {
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Redes sociales");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");

  async function loadItems() {
    const data = await listAll((nextToken) =>
      adminClient.models.PortfolioItem.list({ nextToken })
    );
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
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress(`Subiendo ${i + 1} de ${files.length}...`);
        const path = `portafolio/${Date.now()}-${file.name}`;
        await uploadData({ path, data: file }).result;
        paths.push(path);
      }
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
    if (!confirm(`¿Eliminar "${item.name}" del portafolio?`)) return;
    try {
      const { errors } = await adminClient.models.PortfolioItem.delete({ id: item.id });
      if (errors) throw errors;
      await loadItems();
    } catch (err) {
      alert("Error al eliminar: " + errorMessage(err));
    }
  }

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
                <option>Redes sociales</option>
                <option>Fotoshoots</option>
                <option>Páginas web</option>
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

      <div className="mt-6 space-y-3">
        {loading ? (
          <Empty>Cargando...</Empty>
        ) : items.length === 0 ? (
          <Empty>Todavía no hay proyectos.</Empty>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-sm border border-ink/10 bg-card px-4 py-3 shadow-sm"
            >
              <div>
                <p className="font-display font-bold text-ink">{item.name}</p>
                <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
                  {item.category} · {item.imageUrls?.length ?? 0} foto(s)
                </p>
              </div>
              <Button variant="danger" onClick={() => handleDelete(item)}>
                Eliminar
              </Button>
            </div>
          ))
        )}
      </div>
    </>
  );
}
