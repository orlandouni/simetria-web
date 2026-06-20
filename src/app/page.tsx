"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import Link from "next/link";
import { Camera, Globe, Megaphone } from "lucide-react";

const collageCards = [
  { label: "ESTRATEGIA", className: "left-[1%] top-[10%] -rotate-6", accent: false },
  { label: "FOTOSHOOTS", className: "right-[2%] top-[6%] rotate-3", accent: true },
  { label: "IDENTIDAD VISUAL", className: "left-[3%] top-[34%] rotate-3", accent: false },
  { label: "REDES SOCIALES", className: "right-[3%] top-[32%] -rotate-2", accent: false },
  { label: "BRANDING", className: "left-[6%] top-[60%] -rotate-3", accent: true },
  { label: "PÁGINAS WEB", className: "right-[5%] top-[58%] rotate-2", accent: false },
  { label: "CONTENIDO", className: "left-[10%] top-[84%] rotate-6", accent: false },
];

const floatingDots = [
  { left: "18%", top: "20%", size: 10, duration: 4 },
  { left: "82%", top: "24%", size: 8, duration: 5 },
  { left: "16%", top: "70%", size: 6, duration: 3.5 },
  { left: "84%", top: "76%", size: 12, duration: 4.5 },
];

const headlineLines = ["Convierte tu marca", "en algo", "inolvidable."];

const services = [
  {
    icon: Megaphone,
    title: "Redes sociales",
    description:
      "Estrategia de contenido, calendarios y comunidad para marcas que quieren ser vistas, no solo publicar.",
  },
  {
    icon: Camera,
    title: "Fotoshoots",
    description:
      "Producción fotográfica que captura producto, equipo y espacio con dirección de arte propia.",
  },
  {
    icon: Globe,
    title: "Páginas web",
    description:
      "Sitios rápidos, hechos a la medida, pensados para convertir visitas en clientes.",
  },
];

function SpinningBadge() {
  return (
    <div className="absolute right-[8%] top-[44%] z-20 hidden h-28 w-28 animate-[spin_16s_linear_infinite] lg:block">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <path
            id="badgePath"
            d="M 50,50 m -38,0 a 38,38 0 1,1 76,0 a 38,38 0 1,1 -76,0"
            fill="none"
          />
        </defs>
        <text className="fill-ink/60 font-mono" style={{ fontSize: "7.5px", letterSpacing: "0.15em" }}>
          <textPath href="#badgePath">
            SIMETRÍA • ADVERTISING & MARKETING • SIMETRÍA • ADVERTISING & MARKETING •
          </textPath>
        </text>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-3.5 w-3.5 rounded-full bg-azul" />
      </div>
    </div>
  );
}

export default function Home() {
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const ribbonY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const cardsY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const headlineY = useTransform(scrollYProgress, [0, 1], ["0%", "12%"]);
  const headlineOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  return (
    <main>
      {/* Hero */}
      <section
        ref={heroRef}
        className="dot-grid relative flex min-h-screen flex-col overflow-hidden px-6 pb-16 pt-33"
      >
        <motion.svg
          style={{ y: ribbonY }}
          className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[160%] w-[160%] -translate-x-1/2 -translate-y-1/2 opacity-50"
          viewBox="0 0 500 500"
          fill="none"
        >
          <path
            d="M60 260 C 140 100, 320 100, 280 260 C 240 410, 80 410, 110 260 C 130 160, 270 150, 280 270 C 290 380, 150 420, 90 350"
            stroke="var(--color-azul-soft)"
            strokeWidth="14"
            strokeLinecap="round"
          />
        </motion.svg>

        {floatingDots.map((dot, i) => (
          <motion.div
            key={i}
            animate={{ y: [0, -14, 0] }}
            transition={{ duration: dot.duration, repeat: Infinity, ease: "easeInOut" }}
            className="absolute z-10 hidden rounded-full bg-azul-soft lg:block"
            style={{ left: dot.left, top: dot.top, width: dot.size, height: dot.size }}
          />
        ))}

        <SpinningBadge />

        <motion.div style={{ y: cardsY }} className="absolute inset-0 z-10">
          {collageCards.map((card, i) => (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: -60 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: 0.6 + i * 0.08,
                ease: "easeOut",
              }}
              className={`absolute hidden w-44 lg:block ${card.className}`}
            >
              <motion.div
                animate={{ y: [0, -7, 0] }}
                transition={{
                  duration: 3 + i * 0.35,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: 1.3 + i * 0.1,
                }}
                className={`rounded-sm px-5 py-4 shadow-xl ${
                  card.accent ? "bg-azul" : "bg-card"
                }`}
              >
                <span
                  className={`font-display text-lg font-bold leading-tight ${
                    card.accent ? "text-paper" : "text-ink"
                  }`}
                >
                  {card.label}
                </span>
              </motion.div>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="relative z-20 flex items-center justify-between border-b border-ink/15 pb-4 font-mono text-xs uppercase tracking-[0.25em] text-ink/50"
        >
          <span>Simetría — Nº 01</span>
          <span className="hidden sm:inline">Advertising &amp; Marketing</span>
        </motion.div>

        <motion.div
          style={{ y: headlineY, opacity: headlineOpacity }}
          className="relative z-20 mx-auto mt-12 flex max-w-4xl flex-1 flex-col justify-center"
        >
          {headlineLines.map((line, i) => (
            <div key={line} className="overflow-hidden">
              <motion.span
                initial={{ y: "100%" }}
                animate={{ y: "0%" }}
                transition={{
                  duration: 0.9,
                  delay: 0.3 + i * 0.12,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`block font-display text-[13vw] font-bold leading-[0.92] tracking-tight sm:text-[8vw] lg:text-[6rem] ${
                  i === headlineLines.length - 1
                    ? "text-azul italic"
                    : "text-ink"
                }`}
              >
                {line}
              </motion.span>
            </div>
          ))}

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.8 }}
            className="mt-6 max-w-md text-balance text-lg text-ink/60"
          >
            Nosotros la elevamos: redes sociales, fotoshoots y páginas web
            desde un mismo equipo.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.95 }}
            className="mt-8 flex gap-4"
          >
            <Link
              href="/contacto"
              className="rounded-full bg-azul px-6 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
            >
              Empezar proyecto
            </Link>
            <Link
              href="/portafolio"
              className="rounded-full border border-ink/20 px-6 py-3 font-mono text-xs uppercase tracking-wider text-ink transition-colors hover:border-ink"
            >
              Ver trabajo
            </Link>
          </motion.div>

          <div className="mt-10 flex flex-wrap gap-2 lg:hidden">
            {collageCards.map((c) => (
              <span
                key={c.label}
                className="rounded-full border border-ink/15 bg-card px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-ink/70"
              >
                {c.label}
              </span>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 1.2 }}
          className="relative z-20 mt-12 flex justify-center"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            className="font-mono text-[10px] uppercase tracking-[0.3em] text-ink/40"
          >
            Scroll ↓
          </motion.div>
        </motion.div>
      </section>

      {/* Services */}
      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="mb-12 flex items-end justify-between">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Qué hacemos
          </h2>
          <Link
            href="/servicios"
            className="hidden font-mono text-xs uppercase tracking-wider text-ink/50 transition-colors hover:text-ink sm:block"
          >
            Ver todos los servicios →
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {services.map((service) => {
            const Icon = service.icon;
            return (
              <motion.div
                key={service.title}
                whileHover={{ y: -6 }}
                transition={{ duration: 0.3 }}
                className="group flex aspect-square flex-col justify-between rounded-sm border border-ink/10 bg-card p-8 shadow-sm"
              >
                <Icon
                  className="text-ink/30 transition-colors group-hover:text-azul"
                  size={28}
                  strokeWidth={1.5}
                />
                <div>
                  <h3 className="mb-2 font-display text-xl font-bold tracking-tight">
                    {service.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-ink/60">
                    {service.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-6 pb-32">
        <div className="rounded-sm border border-ink/10 bg-card px-8 py-16 text-center shadow-sm">
          <h2 className="mx-auto max-w-xl font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Hablemos de tu marca
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink/60">
            Cuéntanos qué necesitas y te respondemos con una propuesta clara,
            sin vueltas.
          </p>
          <Link
            href="/contacto"
            className="mt-8 inline-block rounded-full bg-azul px-8 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
          >
            Contactar
          </Link>
        </div>
      </section>
    </main>
  );
}