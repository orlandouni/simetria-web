import type { ReactNode } from "react";

export type ShownSignature = { name: string; image: string; at: string };

/**
 * Contrato listo para leer o imprimir. El texto usa marcas sencillas:
 * "# " título, "## " cláusula y "- " lista.
 */
export default function ContractDocument({
  number,
  body,
  signerName,
  clientSignature,
  agencySignature,
  onSignHere,
}: {
  number: string;
  body: string;
  signerName?: string | null;
  clientSignature?: ShownSignature | null;
  agencySignature?: ShownSignature | null;
  /** Pone la marca "Firma aquí" en el lugar de quien falta por firmar. */
  onSignHere?: { side: "client" | "agency"; sign: () => void };
}) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];

  function flush() {
    if (paragraph.length) {
      blocks.push(
        <p key={blocks.length} className="mt-3 whitespace-pre-line">
          {paragraph.join("\n")}
        </p>
      );
    }
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="mt-3 list-disc space-y-1 pl-6">
          {list.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      );
    }
    paragraph = [];
    list = [];
  }

  for (const line of body.split(/\r?\n/)) {
    if (line.startsWith("## ")) {
      flush();
      blocks.push(
        <h3 key={blocks.length} className="mt-6 break-after-avoid font-display text-base font-bold">
          {line.slice(3)}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      flush();
      blocks.push(
        <h2 key={blocks.length} className="mt-6 text-center font-display text-xl font-bold">
          {line.slice(2)}
        </h2>
      );
    } else if (line.startsWith("- ")) {
      if (paragraph.length) flush();
      list.push(line.slice(2));
    } else if (line.trim() === "") {
      flush();
    } else {
      if (list.length) flush();
      paragraph.push(line);
    }
  }
  flush();

  return (
    <article className="mx-auto mt-6 max-w-3xl rounded-sm border border-ink/10 bg-white p-6 text-sm leading-relaxed text-ink shadow-sm sm:p-10 print:mt-0 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between border-b border-ink/10 pb-4">
        <p className="font-display text-2xl font-bold tracking-tight">
          SIMETRÍA<span className="text-azul">.</span>
        </p>
        <p className="font-mono text-xs text-ink/60">{number}</p>
      </header>
      <div className="break-words">{blocks}</div>
      <section className="mt-20 grid break-inside-avoid grid-cols-2 gap-10 text-center">
        <SignatureLine label="Por La Agencia" name="Simetría" signature={agencySignature}
          onSign={onSignHere?.side === "agency" ? onSignHere.sign : undefined}
        />
        <SignatureLine label="Por El Cliente" name={signerName} signature={clientSignature}
          onSign={onSignHere?.side === "client" ? onSignHere.sign : undefined}
        />
      </section>
    </article>
  );
}

function SignatureLine({
  label,
  name,
  signature,
  onSign,
}: {
  label: string;
  name?: string | null;
  signature?: ShownSignature | null;
  onSign?: () => void;
}) {
  return (
    <div className="flex flex-col justify-end">
      {signature && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={signature.image} alt={`Firma de ${signature.name}`} className="mx-auto h-16 object-contain" />
      )}
      {onSign && !signature && (
        <button
          id="firma-aqui"
          type="button"
          onClick={onSign}
          className="mx-auto mb-2 rounded-sm border-2 border-amber-400 bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-200 print:hidden"
        >
          Firma aquí
        </button>
      )}
      <div className="border-t border-ink pt-2">
        <p className="font-medium">{label}</p>
        <p className="text-xs text-ink/60">{signature?.name ?? name}</p>
        {signature && (
          <p className="text-[10px] text-ink/50">Firmado el {new Date(signature.at).toLocaleString("es-MX")}</p>
        )}
      </div>
    </div>
  );
}
