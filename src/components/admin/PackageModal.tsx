"use client";

import { useState } from "react";
import { adminClient, errorMessage, type ServicePackage } from "@/lib/admin/client";
import { BILLING, SERVICES } from "@/lib/admin/constants";
import { Button, Field, Modal, inputClass } from "@/components/admin/ui";

/** Alta y edición de un paquete del catálogo (alimenta cotizaciones y /servicios). */
export default function PackageModal({
  pkg,
  onClose,
  onSaved,
}: {
  pkg?: ServicePackage;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(pkg?.name ?? "");
  const [category, setCategory] = useState(pkg?.category ?? "redes");
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [includes, setIncludes] = useState((pkg?.includes ?? []).join("\n"));
  const [price, setPrice] = useState(pkg ? String(pkg.price) : "");
  const [billing, setBilling] = useState(pkg?.billing ?? "mensual");
  const [order, setOrder] = useState(pkg?.order != null ? String(pkg.order) : "");
  const [active, setActive] = useState(pkg?.active !== false);
  const [showOnWeb, setShowOnWeb] = useState(!!pkg?.showOnWeb);
  const [featured, setFeatured] = useState(!!pkg?.featured);
  const [priceLabel, setPriceLabel] = useState(pkg?.priceLabel ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: name.trim(),
      category,
      description: description.trim() || null,
      includes: includes
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      price: Number(price),
      billing,
      order: order ? Number(order) : null,
      active,
      showOnWeb: active && showOnWeb,
      featured,
      priceLabel: priceLabel.trim() || null,
    };
    try {
      const res = pkg
        ? await adminClient.models.ServicePackage.update({ id: pkg.id, ...payload })
        : await adminClient.models.ServicePackage.create(payload);
      if (res.errors) throw res.errors;
      onSaved();
    } catch (err) {
      alert("Error al guardar: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!pkg || !confirm(`¿Eliminar el paquete "${pkg.name}"? Las cotizaciones ya hechas no cambian.`)) return;
    const { errors } = await adminClient.models.ServicePackage.delete({ id: pkg.id });
    if (errors) alert("Error al eliminar: " + errorMessage(errors));
    else onSaved();
  }

  return (
    <Modal title={pkg ? "Editar paquete" : "Nuevo paquete"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nombre *">
          <input
            required
            value={name}
            placeholder="Ej. Redes Básico"
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Servicio">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
              {SERVICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Precio (MXN) *">
            <input
              required
              type="number"
              min="0"
              step="any"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Cobro">
            <select value={billing} onChange={(e) => setBilling(e.target.value)} className={inputClass}>
              {BILLING.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Descripción corta">
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Qué incluye (una cosa por línea)">
          <textarea
            rows={5}
            value={includes}
            placeholder={"8 publicaciones al mes\n8 historias\nReporte mensual"}
            onChange={(e) => setIncludes(e.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Orden en la lista">
            <input type="number" value={order} onChange={(e) => setOrder(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Texto antes del precio">
            <input
              value={priceLabel}
              placeholder='Ej. "Desde"'
              onChange={(e) => setPriceLabel(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="space-y-2 rounded-sm bg-paper p-3 text-sm text-ink/70">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Activo (se puede usar en cotizaciones)
          </label>
          <label className={`flex items-center gap-2 ${active ? "" : "opacity-40"}`}>
            <input
              type="checkbox"
              disabled={!active}
              checked={active && showOnWeb}
              onChange={(e) => setShowOnWeb(e.target.checked)}
            />
            Mostrar en la página de Servicios del sitio (con su precio)
          </label>
          <label className={`flex items-center gap-2 ${active && showOnWeb ? "" : "opacity-40"}`}>
            <input
              type="checkbox"
              disabled={!active || !showOnWeb}
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            Destacarlo como &quot;el más pedido&quot;
          </label>
        </div>
        <div className="flex justify-between gap-2">
          <div>
            {pkg && (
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

