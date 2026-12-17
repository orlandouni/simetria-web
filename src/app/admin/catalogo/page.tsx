"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Plus, Star } from "lucide-react";
import { adminClient, listAll, type ServicePackage } from "@/lib/admin/client";
import { SERVICES, labelOf, money } from "@/lib/admin/constants";
import { Button, Card, Empty, PageHeader } from "@/components/admin/ui";
import PackageModal from "@/components/admin/PackageModal";

/**
 * Catálogo de servicios y paquetes. Los precios de aquí se usan al armar
 * cotizaciones y, si el paquete tiene "Mostrar en el sitio", en /servicios.
 */
export default function CatalogoPage() {
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ServicePackage | "new" | null>(null);
  const [filter, setFilter] = useState("todos");

  const load = useCallback(async () => {
    const p = await listAll((nextToken) => adminClient.models.ServicePackage.list({ nextToken }));
    setPackages(p.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, "es")));
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const visible = packages.filter((p) => filter === "todos" || p.category === filter);
  const onWeb = packages.filter((p) => p.showOnWeb && p.active !== false).length;

  return (
    <>
      <PageHeader
        title="Catálogo y precios"
        subtitle="Tus servicios y paquetes. Se usan en las cotizaciones y, si quieres, se muestran en el sitio."
        actions={
          <Button onClick={() => setEditing("new")}>
            <span className="flex items-center gap-1">
              <Plus size={14} /> Nuevo paquete
            </span>
          </Button>
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex w-fit rounded-full border border-ink/15 p-0.5">
          {[{ value: "todos", label: "Todos" }, ...SERVICES].map((s) => (
            <button
              key={s.value}
              onClick={() => setFilter(s.value)}
              className={`rounded-full px-3 py-1 text-xs ${filter === s.value ? "bg-ink text-paper" : "text-ink/60"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-ink/50">
          {onWeb} en el sitio ·{" "}
          <Link href="/servicios" target="_blank" className="text-azul hover:underline">
            ver /servicios
          </Link>{" "}
          ·{" "}
          <Link href="/admin/cotizaciones" className="text-azul hover:underline">
            ir a cotizaciones
          </Link>
        </span>
      </div>

      {loading ? (
        <Empty>Cargando...</Empty>
      ) : visible.length === 0 ? (
        <Empty>Agrega tus paquetes (ej. &quot;Redes Básico: 8 posts al mes&quot;) para cotizar más rápido.</Empty>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((p) => (
            <Card key={p.id} className={p.active === false ? "opacity-50" : ""}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-ink/40">
                    {labelOf(SERVICES, p.category)}
                    {p.showOnWeb && p.active !== false && (
                      <span className="flex items-center gap-0.5 text-azul" title="Se muestra en el sitio">
                        <Globe size={11} /> sitio
                      </span>
                    )}
                    {p.featured && p.showOnWeb && (
                      <span className="flex items-center gap-0.5 text-amber-600">
                        <Star size={11} /> destacado
                      </span>
                    )}
                    {p.active === false && <span>· inactivo</span>}
                  </p>
                  <h3 className="font-display text-lg font-bold text-ink">{p.name}</h3>
                </div>
                <Button variant="ghost" className="px-3 py-1" onClick={() => setEditing(p)}>
                  Editar
                </Button>
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink">
                {p.priceLabel && <span className="text-sm font-normal text-ink/50">{p.priceLabel} </span>}
                {money(p.price)}
                <span className="text-sm font-normal text-ink/50">
                  {p.billing === "mensual" ? " / mes" : " pago único"}
                </span>
              </p>
              {p.description && <p className="mt-2 text-sm text-ink/60">{p.description}</p>}
              {(p.includes ?? []).length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-ink/70">
                  {(p.includes ?? []).map((i, k) => (
                    <li key={k}>• {i}</li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <PackageModal
          pkg={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </>
  );
}
