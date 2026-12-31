import type { ReactNode } from "react";

/**
 * Contrato listo para leer o imprimir. El texto usa marcas sencillas:
 * "# " título, "## " cláusula y "- " lista.
 */
export default function ContractDocument({
  number,
  body,
  signerName,
}: {
  number: string;
  body: string;
  signerName?: string | null;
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
        <div className="border-t border-ink pt-2">
          <p className="font-medium">Por La Agencia</p>
          <p className="text-xs text-ink/60">Simetría</p>
        </div>
        <div className="border-t border-ink pt-2">
          <p className="font-medium">Por El Cliente</p>
          <p className="text-xs text-ink/60">{signerName}</p>
        </div>
      </section>
    </article>
  );
}
