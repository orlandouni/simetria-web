"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { Camera, Globe, Megaphone, Check } from "lucide-react";
import PublicPackages from "@/components/PublicPackages";

const services = [
  {
    icon: Megaphone,
    image: "https://simetria-media.s3.us-east-1.amazonaws.com/fotoshoot.webp",
    title: "Redes sociales",
    tagline: "Que tu marca se vea, no solo que publique.",
    description:
      "Armamos la estrategia, el calendario de contenido y la comunidad alrededor de tu marca, con una línea visual consistente en cada plataforma.",
    features: [
      "Estrategia y calendario de contenido",
      "Diseño de piezas para feed e historias",
      "Manejo de comunidad y respuesta a mensajes",
      "Reportes mensuales de desempeño",
    ],
    tags: ["Instagram", "TikTok", "Estrategia"],
  },
  {
    icon: Camera,
    image: null as string | null,
    title: "Fotoshoots",
    tagline: "Producción fotográfica con dirección de arte propia.",
    description:
      "Capturamos producto, equipo y espacio con un estilo visual pensado para tu marca, listo para usarse en redes, sitio web y material impreso.",
    features: [
      "Dirección de arte y moodboard previo",
      "Producción en estudio o locación",
      "Edición y retoque profesional",
      "Entrega optimizada para cada plataforma",
    ],
    tags: ["Producto", "Equipo", "Espacio"],
  },
  {
    icon: Globe,
    image: null as string | null,
    title: "Páginas web",
    tagline: "Sitios rápidos, hechos a la medida.",
    description:
      "Construimos sitios pensados para convertir: rápidos, claros, y diseñados para que tus visitas se conviertan en clientes reales.",
    features: [
      "Diseño a la medida de tu marca",
      "Desarrollo con tecnología moderna",
      "Optimización de velocidad y SEO",
      "Hosting y mantenimiento incluido",
    ],
    tags: ["Next.js", "SEO", "Rápido"],
  },
];

export default function ServiciosPage() {
  return (
    <main className="px-6 pb-32 pt-32">
      {/* Header */}
      <section className="mx-auto max-w-4xl text-center">
        <motion.span
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="font-mono text-xs uppercase tracking-[0.25em] text-ink/50"
        >
          Simetría — Servicios
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl"
        >
          Todo lo que tu marca necesita,{" "}
          <span className="text-azul italic">en un mismo lugar.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mx-auto mt-6 max-w-xl text-balance text-ink/60"
        >
          Estrategia, fotografía y desarrollo web trabajando juntos — sin
          tener que coordinar tres equipos distintos.
        </motion.p>
      </section>

      {/* Services */}
      <section className="mx-auto mt-28 max-w-6xl space-y-32">
        {services.map((service, i) => {
          const Icon = service.icon;
          const reverse = i % 2 === 1;
          return (
            <motion.div
              key={service.title}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className="grid items-center gap-12 md:grid-cols-2"
            >
              <div className={reverse ? "md:order-2" : ""}>
                <span className="font-mono text-xs uppercase tracking-[0.2em] text-azul">
                  {service.tagline}
                </span>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                  {service.title}
                </h2>
                <p className="mt-4 max-w-md text-ink/60">
                  {service.description}
                </p>
                <ul className="mt-6 space-y-3">
                  {service.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-3 text-sm text-ink/70"
                    >
                      <Check
                        size={16}
                        className="mt-0.5 shrink-0 text-azul"
                        strokeWidth={2.5}
                      />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/contacto"
                  className="mt-8 inline-block rounded-full bg-azul px-6 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
                >
                  Cotizar este servicio
                </Link>
              </div>

              <div
                className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-sm border border-ink/10 bg-card shadow-sm ${
                  reverse ? "md:order-1" : ""
                }`}
              >
                {service.image ? (
                  <Image
                    src={service.image}
                    alt={service.title}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <Icon size={72} strokeWidth={1} className="text-ink/15" />
                )}
                {service.tags.map((tag, t) => (
                  <motion.span
                    key={tag}
                    initial={{ opacity: 0, scale: 0.8 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: 0.2 + t * 0.12 }}
                    className={`absolute rounded-full border border-ink/15 bg-paper px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-ink/70 shadow-sm ${
                      t === 0
                        ? "left-[8%] top-[12%] -rotate-6"
                        : t === 1
                          ? "right-[10%] top-[20%] rotate-3"
                          : "bottom-[14%] left-[18%] rotate-2"
                    }`}
                  >
                    {tag}
                  </motion.span>
                ))}
              </div>
            </motion.div>
          );
        })}
      </section>

      {/* Paquetes y precios (vienen del catálogo del admin) */}
      <PublicPackages />

      {/* CTA */}
      <section className="mx-auto mt-32 max-w-6xl">
        <div className="rounded-sm border border-ink/10 bg-card px-8 py-16 text-center shadow-sm">
          <h2 className="mx-auto max-w-xl font-display text-2xl font-bold tracking-tight sm:text-3xl">
            ¿No sabes cuál servicio necesitas?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink/60">
            Cuéntanos sobre tu marca y te recomendamos por dónde empezar.
          </p>
          <Link
            href="/contacto"
            className="mt-8 inline-block rounded-full bg-azul px-8 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
          >
            Hablar con nosotros
          </Link>
        </div>
      </section>
    </main>
  );
}