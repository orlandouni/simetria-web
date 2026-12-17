"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { Schema } from "../../amplify/data/resource";
import { client } from "@/lib/amplifyClient";

type ServicePackage = Schema["ServicePackage"]["type"];

const CATEGORY_LABELS: Record<string, string> = {
  redes: "Redes sociales",
  fotoshoot: "Fotoshoots",
  web: "Páginas web",
  otro: "Otros servicios",
};

const money = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);

/**
 * Paquetes y precios del catálogo del admin (solo los marcados "Mostrar en el
 * sitio"). Si no hay ninguno, la sección no aparece.
 */
export default function PublicPackages() {
  const [packages, setPackages] = useState<ServicePackage[]>([]);

  useEffect(() => {
    client.models.ServicePackage.list({ filter: { showOnWeb: { eq: true } }, limit: 200 })
      .then(({ data }) =>
        setPackages(
          data
            .filter((p) => p.active !== false)
            .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.price - b.price)
        )
      )
      .catch(() => setPackages([]));
  }, []);

  if (packages.length === 0) return null;

  const categories = Object.keys(CATEGORY_LABELS).filter((c) => packages.some((p) => p.category === c));

  return (
    <section className="mx-auto mt-32 max-w-6xl">
      <div className="text-center">
        <span className="font-mono text-xs uppercase tracking-[0.25em] text-ink/50">Paquetes</span>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Precios claros, <span className="text-azul italic">sin sorpresas.</span>
        </h2>
        <p className="mx-auto mt-3 max-w-md text-ink/60">
          Elige un paquete como punto de partida; lo ajustamos a lo que tu marca necesita.
        </p>
      </div>

      {categories.map((cat) => (
        <div key={cat} className="mt-14">
          <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-azul">{CATEGORY_LABELS[cat]}</h3>
          <div className="mt-4 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packages
              .filter((p) => p.category === cat)
              .map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.08 }}
                  className={`relative flex flex-col rounded-sm border bg-card p-7 shadow-sm ${
                    p.featured ? "border-azul" : "border-ink/10"
                  }`}
                >
                  {p.featured && (
                    <span className="absolute -top-3 left-7 rounded-full bg-azul px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-paper">
                      El más pedido
                    </span>
                  )}
                  <h4 className="font-display text-xl font-bold text-ink">{p.name}</h4>
                  {p.description && <p className="mt-2 text-sm text-ink/60">{p.description}</p>}
                  <p className="mt-5 font-display text-3xl font-bold text-ink">
                    {p.priceLabel && <span className="mr-1 text-sm font-normal text-ink/50">{p.priceLabel}</span>}
                    {money(p.price)}
                    <span className="text-sm font-normal text-ink/50">
                      {p.billing === "mensual" ? " / mes" : " pago único"}
                    </span>
                  </p>
                  {(p.includes ?? []).length > 0 && (
                    <ul className="mt-5 flex-1 space-y-2">
                      {(p.includes ?? []).filter(Boolean).map((inc) => (
                        <li key={inc} className="flex items-start gap-2 text-sm text-ink/70">
                          <Check size={15} className="mt-0.5 shrink-0 text-azul" strokeWidth={2.5} />
                          {inc}
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link
                    href={`/contacto?paquete=${encodeURIComponent(p.name)}`}
                    className={`mt-6 inline-block rounded-full px-6 py-3 text-center font-mono text-xs uppercase tracking-wider transition-transform hover:scale-105 ${
                      p.featured ? "bg-azul text-paper" : "border border-ink/20 text-ink"
                    }`}
                  >
                    Lo quiero
                  </Link>
                </motion.div>
              ))}
          </div>
        </div>
      ))}
      <p className="mt-8 text-center text-xs text-ink/40">Precios en pesos mexicanos, no incluyen IVA.</p>
    </section>
  );
}
