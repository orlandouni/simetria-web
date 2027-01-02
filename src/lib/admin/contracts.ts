import type { Client, Contract, Quote, QuoteItem, ServicePackage } from "@/lib/admin/client";
import { SERVICES, labelOf, type Option } from "@/lib/admin/constants";
import { totals } from "@/lib/admin/quotes";

export const CONTRACT_STATUSES: Option[] = [
  { value: "borrador", label: "Borrador (solo equipo)", color: "bg-ink/5 text-ink/60 border-ink/15" },
  { value: "enviado", label: "Esperando firma", color: "bg-azul/10 text-azul border-azul/30" },
  { value: "firma_recibida", label: "Falta cerrar: firmó el cliente", color: "bg-violet-50 text-violet-700 border-violet-300" },
  { value: "firmado", label: "Firmado", color: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  { value: "cancelado", label: "Cancelado", color: "bg-ink/5 text-ink/40 border-ink/15" },
];

/** Datos que se pueden poner en un formato, escritos entre llaves dobles: {{cliente}} */
export const CONTRACT_VARS: { key: string; label: string }[] = [
  { key: "folio", label: "Folio del contrato" },
  { key: "fecha", label: "Fecha del contrato" },
  { key: "cliente", label: "Marca o negocio" },
  { key: "razon_social", label: "Razón social o nombre completo" },
  { key: "representante", label: "Persona de contacto" },
  { key: "rfc", label: "RFC" },
  { key: "domicilio", label: "Domicilio" },
  { key: "correo", label: "Correo" },
  { key: "telefono", label: "Teléfono" },
  { key: "redes", label: "Redes sociales" },
  { key: "plan", label: "Plan" },
  { key: "publicaciones", label: "Publicaciones al mes" },
  { key: "servicios", label: "Lista de servicios" },
  { key: "precios", label: "Lista de precios" },
  { key: "mensualidad", label: "Mensualidad" },
  { key: "pago_unico", label: "Pago único" },
  { key: "dia_cobro", label: "Día de cobro" },
  { key: "cotizacion", label: "Número de cotización" },
  { key: "inicio", label: "Fecha de inicio" },
  { key: "fin", label: "Fecha de fin" },
];

export const BLANK = "______________";

// Con centavos: en un contrato el precio no se redondea
const exact = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n) + " MXN";

function longDate(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
}

export type ContractFields = Pick<Contract, "number" | "date" | "startDate" | "endDate">;

/** Junta los datos actuales del cliente y de su cotización o paquetes. */
export function contractValues(
  contract: ContractFields,
  client: Client | undefined,
  quote: Quote | undefined,
  packages: ServicePackage[]
): Record<string, string> {
  let services: string[];
  let monthly = 0;
  let once = 0;
  let tax = "";

  if (quote) {
    const items = (quote.items ?? []).filter((i): i is QuoteItem => !!i);
    services = items.map(
      (i) => `${i.description}${i.quantity !== 1 ? ` (${i.quantity})` : ""}${i.detail ? `: ${i.detail}` : ""}`
    );
    const t = totals(items, quote.discount ?? 0, !!quote.includeTax);
    monthly = t.totalMonthly;
    once = t.totalOnce;
    tax = quote.includeTax ? " (IVA incluido)" : " (sin IVA)";
  } else if (packages.length > 0) {
    services = packages.map((p) => {
      const detail = [p.description, ...(p.includes ?? [])].filter(Boolean).join(", ");
      return detail ? `${p.name}: ${detail}` : p.name;
    });
    const t = totals(
      packages.map((p) => ({ quantity: 1, unitPrice: p.price, billing: p.billing })),
      0,
      false
    );
    monthly = t.totalMonthly;
    once = t.totalOnce;
  } else {
    services = (client?.services ?? []).filter((s): s is string => !!s).map((s) => labelOf(SERVICES, s));
    if (client?.plan) services.push(`Plan: ${client.plan}`);
    monthly = client?.monthlyFee ?? 0;
  }

  const day = client?.billingDay ? String(client.billingDay) : "";
  const prices: string[] = [];
  if (once > 0) prices.push(`- Pago único: ${exact(once)}${tax}`);
  if (monthly > 0) {
    prices.push(`- Mensualidad: ${exact(monthly)}${tax}${day ? `, a pagar el día ${day} de cada mes` : ""}`);
  }

  return {
    folio: contract.number,
    fecha: longDate(contract.date),
    cliente: client?.name ?? "",
    razon_social: client?.legalName || client?.name || "",
    representante: client?.contactName ?? "",
    rfc: client?.taxId ?? "",
    domicilio: client?.address ?? "",
    correo: client?.email ?? "",
    telefono: client?.phone ?? "",
    redes: [
      client?.instagram && `Instagram @${client.instagram}`,
      client?.tiktok && `TikTok @${client.tiktok}`,
      client?.facebook && `Facebook ${client.facebook}`,
    ]
      .filter(Boolean)
      .join(", "),
    plan: client?.plan ?? "",
    publicaciones: client?.postsPerMonth != null ? String(client.postsPerMonth) : "",
    servicios: services.map((s) => `- ${s}`).join("\n"),
    precios: prices.join("\n"),
    mensualidad: monthly > 0 ? exact(monthly) + tax : "",
    pago_unico: once > 0 ? exact(once) + tax : "",
    dia_cobro: day,
    cotizacion: quote?.number ?? "",
    inicio: longDate(contract.startDate),
    fin: longDate(contract.endDate),
  };
}

/**
 * Llena el formato. "missing" son los datos que faltan (quedan como línea para
 * escribir a mano) y "pending" lo que sigue entre [corchetes] por decidir.
 */
export function fillTemplate(template: string, values: Record<string, string>) {
  const missing = new Set<string>();
  const text = template.replace(/\{\{\s*([\wáéíóúñ]+)\s*\}\}/gi, (_, raw: string) => {
    const key = raw.toLowerCase();
    const value = values[key];
    if (value) return value;
    missing.add(CONTRACT_VARS.find((v) => v.key === key)?.label ?? `{{${raw}}} no existe`);
    return BLANK;
  });
  // Los corchetes se buscan en el formato, no en los datos del cliente
  const pending = [...new Set(template.match(/\[[^\]\n]+\]/g) ?? [])];
  return { text, missing: [...missing], pending };
}

export function nextContractNumber(contracts: { number: string }[]): string {
  const prefix = `CTR-${new Date().getFullYear()}-`;
  const max = contracts
    .filter((c) => c.number.startsWith(prefix))
    .reduce((a, c) => Math.max(a, Number(c.number.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

/** Nombre de archivo seguro para usarlo en una ruta de S3. */
export function safeFileName(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w.-]+/g, "_")
      .slice(-120) || "contrato"
  );
}

/**
 * Borrador de partida, NO revisado por un abogado. Lo que va entre [corchetes]
 * lo tiene que decidir la agencia. Se edita desde Contratos > Formatos.
 */
export const DEFAULT_CONTRACT = `# Contrato de prestación de servicios

Contrato {{folio}} que celebran, por una parte, [nombre o razón social de la agencia], conocida comercialmente como Simetría, representada por [nombre del representante], con RFC [RFC de la agencia] y domicilio en [domicilio de la agencia] ("La Agencia"); y por la otra, {{razon_social}}, representada por {{representante}}, con RFC {{rfc}} y domicilio en {{domicilio}} ("El Cliente"), al tenor de las siguientes cláusulas.

## Primera. Servicios

La Agencia prestará a El Cliente, para la marca {{cliente}}, los siguientes servicios:

{{servicios}}

Cualquier servicio que no aparezca en esta lista se cotizará por separado.

## Segunda. Precio y forma de pago

El Cliente pagará a La Agencia:

{{precios}}

Si un pago se retrasa más de [número] días, La Agencia podrá pausar los servicios hasta que se regularice.

## Tercera. Vigencia

Este contrato inicia el {{inicio}} y termina el {{fin}}. Para renovarlo, las partes lo acordarán por escrito.

## Cuarta. Contenido y aprobaciones

El Cliente entregará a tiempo la información, accesos y materiales necesarios, y revisará el contenido en su portal. Los cambios se solicitarán por ese mismo medio. Los retrasos en la entrega de materiales o en las aprobaciones recorren las fechas de entrega.

## Quinta. Propiedad del material

Una vez pagados los servicios, El Cliente podrá usar el material final entregado para promover su marca. La Agencia podrá mostrar el trabajo en su portafolio, salvo que El Cliente pida por escrito lo contrario.

## Sexta. Confidencialidad

Las partes mantendrán en reserva la información y los accesos que reciban con motivo de este contrato y los usarán solo para cumplirlo.

## Séptima. Terminación anticipada

Cualquiera de las partes podrá terminar este contrato avisando por escrito con [número] días de anticipación. El Cliente cubrirá los servicios prestados hasta la fecha de terminación.

## Octava. Jurisdicción

Para resolver cualquier controversia, las partes se someten a las leyes y tribunales competentes de [ciudad y estado].

## Novena. Avisos

Los avisos a El Cliente se enviarán a {{correo}} y al teléfono {{telefono}}. Los avisos a La Agencia se enviarán a [correo de la agencia].

## Décima. Firma electrónica

Las partes aceptan firmar este contrato por medios electrónicos en el portal de La Agencia y reconocen que esa firma las obliga igual que la autógrafa.

Leído el contrato, las partes lo firman el {{fecha}}.
`;
