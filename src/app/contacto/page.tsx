"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mail, AtSign, MessageCircle, Send } from "lucide-react";
import { client } from "@/lib/amplifyClient";

export default function ContactoPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  // Si viene de "Lo quiero" en /servicios, deja escrito el paquete elegido
  useEffect(() => {
    const paquete = new URLSearchParams(window.location.search).get("paquete");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (paquete) setMessage(`Hola, me interesa el paquete "${paquete.slice(0, 100)}". `);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      await client.models.ContactSubmission.create({ name, email, message });
      setSent(true);
      setName("");
      setEmail("");
      setMessage("");
    } catch (err) {
      console.error(err);
      setError("Algo salió mal. Intenta de nuevo o escríbenos directo por correo.");
    } finally {
      setSending(false);
    }
  }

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
          Simetría — Contacto
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl"
        >
          Hablemos de tu{" "}
          <span className="text-azul italic">marca.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mx-auto mt-6 max-w-xl text-balance text-ink/60"
        >
          Cuéntanos qué necesitas y te respondemos con una propuesta clara,
          sin vueltas.
        </motion.p>
      </section>

      {/* Content */}
      <section className="mx-auto mt-16 grid max-w-5xl gap-8 md:grid-cols-[1fr_1.3fr]">
        {/* Info */}
        <motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.6, delay: 0.3 }}
  className="space-y-6"
>
  
  <a href="mailto:hola@simetria.com" className="block rounded-sm border border-ink/10 bg-card p-6 shadow-sm transition-colors hover:border-azul/40">
  <Mail size={22} className="text-azul" strokeWidth={1.5} />
  <p className="mt-3 font-display font-bold text-ink">Correo</p>
  <p className="mt-1 text-sm text-ink/60">hola@simetria.com</p>
</a>
<a href="https://instagram.com/simetria_agencia" target="_blank" className="block rounded-sm border border-ink/10 bg-card p-6 shadow-sm transition-colors hover:border-azul/40">
  <AtSign size={22} className="text-azul" strokeWidth={1.5} />
  <p className="mt-3 font-display font-bold text-ink">Instagram</p>
  <p className="mt-1 text-sm text-ink/60">@simetria_agencia</p>
</a>
<a href="https://wa.me/52XXXXXXXXXX" target="_blank" className="block rounded-sm border border-ink/10 bg-card p-6 shadow-sm transition-colors hover:border-azul/40">
  <MessageCircle size={22} className="text-azul" strokeWidth={1.5} />
  <p className="mt-3 font-display font-bold text-ink">WhatsApp</p>
  <p className="mt-1 text-sm text-ink/60">+52 XXX XXX XXXX</p>
</a>
</motion.div>

        {/* Form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
        >
          {sent ? (
            <div className="flex h-full flex-col items-center justify-center rounded-sm border border-ink/10 bg-card p-12 text-center shadow-sm">
              <Send size={32} className="text-azul" strokeWidth={1.5} />
              <h2 className="mt-4 font-display text-xl font-bold text-ink">
                Mensaje enviado
              </h2>
              <p className="mt-2 max-w-xs text-sm text-ink/60">
                Te respondemos pronto. Gracias por escribirnos.
              </p>
              <button
                onClick={() => setSent(false)}
                className="mt-6 font-mono text-xs uppercase tracking-wider text-azul hover:underline"
              >
                Enviar otro mensaje
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-sm border border-ink/10 bg-card p-6 shadow-sm"
            >
              <div>
                <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                  Nombre
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                />
              </div>
              <div>
                <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                  Correo
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                />
              </div>
              <div>
                <label className="block font-mono text-xs uppercase tracking-wider text-ink/50">
                  Mensaje
                </label>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1 w-full resize-none rounded-sm border border-ink/15 bg-paper px-3 py-2 text-ink outline-none focus:border-azul"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={sending}
                className="w-full rounded-full bg-azul px-6 py-3 font-mono text-xs uppercase tracking-wider text-paper transition-transform hover:scale-105 disabled:opacity-50"
              >
                {sending ? "Enviando..." : "Enviar mensaje"}
              </button>
            </form>
          )}
        </motion.div>
      </section>
    </main>
  );
}