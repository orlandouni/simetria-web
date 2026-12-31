"use client";

import { useState } from "react";
import { adminClient, errorMessage, type Client } from "@/lib/admin/client";
import { CLIENT_STATUSES, SERVICES, toISODate } from "@/lib/admin/constants";
import { Button, Field, inputClass } from "./ui";

export type ClientDraft = {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  legalName: string;
  taxId: string;
  address: string;
  industry: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  website: string;
  services: string[];
  plan: string;
  monthlyFee: string;
  billingDay: string;
  contractEndDate: string;
  postsPerMonth: string;
  startDate: string;
  status: string;
  notes: string;
};

export function emptyClientDraft(): ClientDraft {
  return {
    name: "",
    contactName: "",
    email: "",
    phone: "",
    legalName: "",
    taxId: "",
    address: "",
    industry: "",
    instagram: "",
    tiktok: "",
    facebook: "",
    website: "",
    services: ["redes"],
    plan: "",
    monthlyFee: "",
    billingDay: "1",
    contractEndDate: "",
    postsPerMonth: "",
    startDate: toISODate(new Date()),
    status: "activo",
    notes: "",
  };
}

export function draftFromClient(c: Client): ClientDraft {
  return {
    name: c.name ?? "",
    contactName: c.contactName ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    legalName: c.legalName ?? "",
    taxId: c.taxId ?? "",
    address: c.address ?? "",
    industry: c.industry ?? "",
    instagram: c.instagram ?? "",
    tiktok: c.tiktok ?? "",
    facebook: c.facebook ?? "",
    website: c.website ?? "",
    services: (c.services ?? []).filter((s): s is string => !!s),
    plan: c.plan ?? "",
    monthlyFee: c.monthlyFee != null ? String(c.monthlyFee) : "",
    billingDay: c.billingDay != null ? String(c.billingDay) : "",
    contractEndDate: c.contractEndDate ?? "",
    postsPerMonth: c.postsPerMonth != null ? String(c.postsPerMonth) : "",
    startDate: c.startDate ?? "",
    status: c.status ?? "activo",
    notes: c.notes ?? "",
  };
}

const orNull = (s: string) => (s.trim() === "" ? null : s.trim());
const numOrNull = (s: string) => (s.trim() === "" || isNaN(Number(s)) ? null : Number(s));

/** Formulario para crear o editar un cliente. Devuelve el cliente guardado. */
export default function ClientForm({
  initial,
  clientId,
  onSaved,
  onCancel,
}: {
  initial: ClientDraft;
  clientId?: string;
  onSaved: (client: Client) => void;
  onCancel: () => void;
}) {
  const [d, setD] = useState<ClientDraft>(initial);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof ClientDraft>(k: K, v: ClientDraft[K]) =>
    setD((prev) => ({ ...prev, [k]: v }));

  function toggleService(value: string) {
    set(
      "services",
      d.services.includes(value) ? d.services.filter((s) => s !== value) : [...d.services, value]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: d.name.trim(),
      contactName: orNull(d.contactName),
      email: orNull(d.email),
      phone: orNull(d.phone),
      legalName: orNull(d.legalName),
      taxId: orNull(d.taxId.toUpperCase()),
      address: orNull(d.address),
      industry: orNull(d.industry),
      instagram: orNull(d.instagram.replace(/^@/, "")),
      tiktok: orNull(d.tiktok.replace(/^@/, "")),
      facebook: orNull(d.facebook),
      website: orNull(d.website),
      services: d.services,
      plan: orNull(d.plan),
      monthlyFee: numOrNull(d.monthlyFee),
      billingDay: numOrNull(d.billingDay),
      contractEndDate: orNull(d.contractEndDate),
      postsPerMonth: numOrNull(d.postsPerMonth),
      startDate: orNull(d.startDate),
      status: d.status,
      notes: orNull(d.notes),
    };
    try {
      const res = clientId
        ? await adminClient.models.Client.update({ id: clientId, ...payload })
        : await adminClient.models.Client.create(payload);
      if (res.errors) throw res.errors;
      if (res.data) onSaved(res.data);
    } catch (err) {
      alert("Error al guardar el cliente: " + errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Marca o negocio *" className="sm:col-span-2">
          <input required value={d.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Persona de contacto">
          <input value={d.contactName} onChange={(e) => set("contactName", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Giro">
          <input
            value={d.industry}
            placeholder="Restaurante, clínica, tienda..."
            onChange={(e) => set("industry", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Correo">
          <input type="email" value={d.email} onChange={(e) => set("email", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Teléfono / WhatsApp">
          <input value={d.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} />
        </Field>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Datos para el contrato</p>
        <div className="mt-1 grid gap-4 sm:grid-cols-2">
          <Field label="Razón social o nombre completo">
            <input value={d.legalName} onChange={(e) => set("legalName", e.target.value)} className={inputClass} />
          </Field>
          <Field label="RFC">
            <input value={d.taxId} onChange={(e) => set("taxId", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Domicilio" className="sm:col-span-2">
            <input value={d.address} onChange={(e) => set("address", e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Redes</p>
        <div className="mt-1 grid gap-4 sm:grid-cols-2">
          <Field label="Instagram (@usuario)">
            <input value={d.instagram} onChange={(e) => set("instagram", e.target.value)} className={inputClass} />
          </Field>
          <Field label="TikTok (@usuario)">
            <input value={d.tiktok} onChange={(e) => set("tiktok", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Facebook (página o link)">
            <input value={d.facebook} onChange={(e) => set("facebook", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Sitio web">
            <input value={d.website} onChange={(e) => set("website", e.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Servicios contratados</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {SERVICES.map((s) => (
            <button
              type="button"
              key={s.value}
              onClick={() => toggleService(s.value)}
              className={`rounded-full border px-3 py-1 text-xs ${
                d.services.includes(s.value)
                  ? "border-azul bg-azul text-paper"
                  : "border-ink/15 text-ink/60"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Plan" className="sm:col-span-2">
          <input
            value={d.plan}
            placeholder="Ej. 12 posts + 8 historias al mes"
            onChange={(e) => set("plan", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Mensualidad (MXN)">
          <input
            type="number"
            min="0"
            step="any"
            value={d.monthlyFee}
            onChange={(e) => set("monthlyFee", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Día de cobro (1 a 28)">
          <input
            type="number"
            min="1"
            max="28"
            value={d.billingDay}
            onChange={(e) => set("billingDay", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Renovación / fin de contrato">
          <input
            type="date"
            value={d.contractEndDate}
            onChange={(e) => set("contractEndDate", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Publicaciones al mes">
          <input
            type="number"
            min="0"
            value={d.postsPerMonth}
            onChange={(e) => set("postsPerMonth", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Inicio">
          <input type="date" value={d.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} />
        </Field>
        <Field label="Estado">
          <select value={d.status} onChange={(e) => set("status", e.target.value)} className={inputClass}>
            {CLIENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notas" className="sm:col-span-2">
          <textarea
            rows={3}
            value={d.notes}
            placeholder="Tono de marca, horarios, cosas a evitar..."
            onChange={(e) => set("notes", e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando..." : clientId ? "Guardar cambios" : "Crear cliente"}
        </Button>
      </div>
    </form>
  );
}
