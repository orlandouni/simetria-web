"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import type { Schema } from "../../../amplify/data/resource";
import { client } from "@/lib/amplifyClient";
import { getUrl } from "aws-amplify/storage";

type PortfolioItem = Schema["PortfolioItem"]["type"];

type Photo = {
  key: string;
  url: string;
  name: string;
  category: string;
};

const categories = ["Todos", "Redes sociales", "Fotoshoots", "Páginas web"] as const;

export default function PortafolioPage() {
  const [activeCategory, setActiveCategory] =
    useState<(typeof categories)[number]>("Todos");
  const [activeClient, setActiveClient] = useState<string>("Todos");
  const [projects, setProjects] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.models.PortfolioItem.list().then(({ data }) => {
      setProjects(data);
      setLoading(false);
    });
  }, []);

  const [photos, setPhotos] = useState<Photo[]>([]);

useEffect(() => {
  async function load() {
    const { data } = await client.models.PortfolioItem.list();
    setProjects(data);

    const resolved: Photo[] = [];
    for (const p of data) {
      const paths = (p.imageUrls ?? []).filter(
        (x): x is string => !!x
      );
      for (let i = 0; i < paths.length; i++) {
        try {
          const { url } = await getUrl({ path: paths[i] });
          resolved.push({
            key: `${p.id}-${i}`,
            url: url.toString(),
            name: p.name,
            category: p.category,
          });
        } catch (err) {
          console.error("Error resolviendo imagen:", err);
        }
      }
    }
    setPhotos(resolved);
    setLoading(false);
  }
  load();
}, []);

  const clients = useMemo(
    () => ["Todos", ...Array.from(new Set(projects.map((p) => p.name)))],
    [projects]
  );

  const filtered = photos.filter(
    (photo) =>
      (activeCategory === "Todos" || photo.category === activeCategory) &&
      (activeClient === "Todos" || photo.name === activeClient)
  );

  return (
    <main className="px-6 pb-32 pt-32">
      {/* Header */}
      <section className="mx-auto max-w-4xl text-center">
        <span className="font-mono text-xs uppercase tracking-[0.25em] text-ink/50">
          Simetría — Portafolio
        </span>
        <h1 className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
          Marcas que ya <span className="text-azul italic">elevamos.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-balance text-ink/60">
          Un vistazo a algunos de los proyectos en los que hemos trabajado.
        </p>
      </section>

      {/* Filters */}
      <div className="mx-auto mt-12 max-w-4xl space-y-4">
        <div className="flex flex-wrap justify-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`rounded-full border px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                activeCategory === cat
                  ? "border-azul bg-azul text-paper"
                  : "border-ink/15 bg-card text-ink/60 hover:border-ink/30 hover:text-ink"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {clients.length > 2 && (
          <div className="flex flex-wrap justify-center gap-2">
            {clients.map((c) => (
              <button
                key={c}
                onClick={() => setActiveClient(c)}
                className={`rounded-full border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                  activeClient === c
                    ? "border-ink bg-ink text-paper"
                    : "border-ink/15 bg-paper text-ink/50 hover:border-ink/30 hover:text-ink"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grid */}
      <section className="mx-auto mt-16 max-w-6xl">
        {loading ? (
          <p className="text-center font-mono text-xs uppercase tracking-wider text-ink/40">
            Cargando proyectos...
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-center text-ink/50">
            Todavía no hay fotos en esta selección.
          </p>
        ) : (
          <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((photo) => (
                <motion.div
                  key={photo.key}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.3 }}
                  className="group relative aspect-[4/5] overflow-hidden rounded-sm border border-ink/10 bg-card shadow-sm"
                >
                  <Image
                    src={photo.url}
                    alt={photo.name}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />

                  <span className="absolute left-4 top-4 rounded-full border border-ink/15 bg-paper px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-ink/60 shadow-sm">
                    {photo.category}
                  </span>

                  <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-ink/80 via-ink/0 to-ink/0 p-5 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    <span className="font-display text-lg font-bold text-paper">
                      {photo.name}
                    </span>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </section>

      {/* CTA */}
      <section className="mx-auto mt-32 max-w-6xl">
        <div className="rounded-sm border border-ink/10 bg-card px-8 py-16 text-center shadow-sm">
          <h2 className="mx-auto max-w-xl font-display text-2xl font-bold tracking-tight sm:text-3xl">
            ¿Quieres ser el próximo caso de éxito?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink/60">
            Cuéntanos sobre tu marca y arrancamos juntos.
          </p>
          <a
            href="/contacto"
            className="mt-8 inline-block rounded-full bg-azul px-8 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
          >
            Empezar proyecto
          </a>
        </div>
      </section>
    </main>
  );
}