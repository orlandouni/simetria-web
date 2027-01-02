"use client";

import { useEffect, useRef, useState } from "react";
import localFont from "next/font/local";
import { errorMessage } from "@/lib/admin/client";
import { Button, Field, Modal, inputClass } from "@/components/admin/ui";

// Letra manuscrita para quien prefiere escribir su firma
const script = localFont({
  src: "../app/fonts/dancing-script-latin-600-normal.woff2",
  weight: "600",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

/** Firma dibujada con el dedo o el mouse, o escrita con letra manuscrita. La usan el cliente en su portal y la agencia en el admin. */
export default function SignatureModal({
  title,
  defaultName,
  consent,
  onSign,
  onClose,
}: {
  title: string;
  defaultName: string;
  consent: string;
  onSign: (name: string, image: string) => Promise<void>;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [mode, setMode] = useState<"dibujar" | "escribir">("dibujar");
  const [drawn, setDrawn] = useState(false);
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const [saving, setSaving] = useState(false);

  // Firma escrita: se pinta en el mismo lienzo, así se guarda igual que la dibujada
  useEffect(() => {
    if (mode !== "escribir") return;
    let cancelled = false;
    const family = script.style.fontFamily;
    document.fonts.load(`600 80px ${family}`, name).catch(() => null).then(() => {
      const ctx = canvas.current?.getContext("2d");
      if (cancelled || !ctx) return;
      ctx.clearRect(0, 0, 600, 200);
      let size = 90;
      do ctx.font = `600 ${size}px ${family}`;
      while (ctx.measureText(name.trim()).width > 560 && (size -= 4) > 16);
      ctx.fillStyle = "#161616";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(name.trim(), 300, 100);
    });
    return () => {
      cancelled = true;
    };
  }, [mode, name]);

  const ready = mode === "escribir" ? !!name.trim() : drawn;

  // De la posición en pantalla a la del lienzo, que siempre mide 600 x 200
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * 600) / r.width, y: ((e.clientY - r.top) * 200) / r.height };
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext("2d");
    if (!ctx || mode === "escribir") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const { x, y } = point(e);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#161616";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d");
    const { x, y } = point(e);
    ctx?.lineTo(x, y);
    ctx?.stroke();
    setDrawn(true);
  }

  function clear() {
    canvas.current?.getContext("2d")?.clearRect(0, 0, 600, 200);
    setDrawn(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canvas.current || !ready) return;
    setSaving(true);
    try {
      await onSign(name.trim(), canvas.current.toDataURL("image/png"));
    } catch (err) {
      alert("No se pudo firmar: " + errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nombre completo de quien firma *">
          <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <div>
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink/50">Tu firma *</p>
            {mode === "dibujar" && (
              <button type="button" onClick={clear} className="text-xs text-ink/60 hover:text-ink">
                Borrar
              </button>
            )}
          </div>
          <div className="mt-1 flex gap-2">
            {(["dibujar", "escribir"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  if (m === mode) return;
                  clear();
                  setMode(m);
                }}
                className={`rounded-full border px-3 py-1 text-xs ${
                  mode === m ? "border-azul bg-azul text-paper" : "border-ink/15 text-ink/60"
                }`}
              >
                {m === "dibujar" ? "Dibujar" : "Escribir"}
              </button>
            ))}
          </div>
          <canvas
            ref={canvas}
            width={600}
            height={200}
            aria-label="Espacio para firmar"
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={() => (drawing.current = false)}
            onPointerCancel={() => (drawing.current = false)}
            className={`mt-2 aspect-[3/1] w-full rounded-sm border border-ink/20 bg-white ${
              mode === "dibujar" ? "cursor-crosshair touch-none" : ""
            }`}
          />
          <p className="mt-1 text-xs text-ink/50">{mode === "dibujar" ? "Dibújala con el dedo o con el mouse." : "Se arma con el nombre que escribiste arriba."}</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-ink/80">
          <input required type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
          {consent}
        </label>
        <p className="text-xs text-ink/50">
          Junto con la firma se guardan la fecha, la hora, tu cuenta, la dirección IP y el dispositivo.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving || !ready || !agree || !name.trim()}>
            {saving ? "Firmando..." : "Firmar contrato"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
