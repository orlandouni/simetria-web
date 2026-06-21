"use client";

import { motion } from "framer-motion";
import { Sparkles, Target, Users } from "lucide-react";

const values = [
  {
    icon: Sparkles,
    title: "Diseño con propósito",
    description:
      "Cada pieza visual tiene una razón de ser — nada se hace solo porque se ve bien.",
  },
  {
    icon: Target,
    title: "Resultados medibles",
    description:
      "Estrategia respaldada por datos, no solo intuición. Si no se puede medir, lo ajustamos.",
  },
  {
    icon: Users,
    title: "Un solo equipo",
    description:
      "Redes, fotografía y desarrollo web trabajando juntos, no como proveedores separados.",
  },
];

const team = [
 
  {
    name: "Por agregar",
    role: "Dirección creativa",
  },
  {
    name: "Por agregar",
    role: "Fotografía",
  },
   {
    name: "Por agregar",
    role: "Diseño",
  },
   {
    name: "Orlando",
    role: "Desarrollador",
  },
  
];

export default function NosotrosPage() {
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
          Simetría — Nosotros
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl"
        >
          Equilibrio entre instinto y{" "}
          <span className="text-azul italic">estrategia.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mx-auto mt-6 max-w-xl text-balance text-ink/60"
        >
          Somos una agencia pequeña que cree que marketing, fotografía y
          desarrollo web no deberían vivir en equipos separados — por eso los
          juntamos en uno solo.
        </motion.p>
      </section>

      {/* Values */}
      <section className="mx-auto mt-24 max-w-6xl">
        <div className="grid gap-4 md:grid-cols-3">
          {values.map((value, i) => {
            const Icon = value.icon;
            return (
              <motion.div
                key={value.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-80px" }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="rounded-sm border border-ink/10 bg-card p-8 shadow-sm"
              >
                <Icon size={28} strokeWidth={1.5} className="text-azul" />
                <h3 className="mt-5 font-display text-lg font-bold tracking-tight text-ink">
                  {value.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/60">
                  {value.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Story */}
      <section className="mx-auto mt-32 max-w-3xl">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
        >
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-azul">
            Cómo trabajamos
          </span>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            De la estrategia a la imagen final, sin perder el hilo.
          </h2>
          <p className="mt-4 text-ink/60">
            Empezamos entendiendo tu marca: qué vendes, a quién le hablas, y
            qué la hace diferente. De ahí sale la estrategia de contenido, el
            estilo fotográfico, y la forma en la que tu sitio web debería
            sentirse — todo construido sobre la misma idea, no piezas sueltas
            que alguien más tiene que coordinar.
          </p>
        </motion.div>
      </section>

      {/* Team */}
      <section className="mx-auto mt-32 max-w-6xl">
        <h2 className="text-center font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          El equipo
        </h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {team.map((member, i) => (
            <motion.div
              key={member.name + i}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="rounded-sm border border-ink/10 bg-card p-6 text-center shadow-sm"
            >
              <div className="mx-auto h-20 w-20 rounded-full bg-azul/10" />
              <p className="mt-4 font-display font-bold text-ink">
                {member.name}
              </p>
              <p className="font-mono text-xs uppercase tracking-wider text-ink/50">
                {member.role}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto mt-32 max-w-6xl">
        <div className="rounded-sm border border-ink/10 bg-card px-8 py-16 text-center shadow-sm">
          <h2 className="mx-auto max-w-xl font-display text-2xl font-bold tracking-tight sm:text-3xl">
            ¿Te gustaría trabajar con nosotros?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-ink/60">
            Cuéntanos sobre tu marca y empecemos a construir algo juntos.
          </p>
          <a
            href="/contacto"
            className="mt-8 inline-block rounded-full bg-azul px-8 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105"
          >
            Contactar
          </a>
        </div>
      </section>
    </main>
  );
}