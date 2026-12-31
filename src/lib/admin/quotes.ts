import { IVA } from "@/lib/admin/constants";

type Line = { quantity: number | string; unitPrice: number | string; billing?: string | null };

/** Totales de una cotización: pago único y mensual, con descuento e IVA. */
export function totals(items: Line[], discount: number, includeTax: boolean) {
  let monthly = 0;
  let once = 0;
  for (const it of items) {
    const line = Number(it.quantity || 0) * Number(it.unitPrice || 0);
    if (it.billing === "mensual") monthly += line;
    else once += line;
  }
  // El descuento se aplica primero al pago único y lo que sobre a la mensualidad
  const discOnce = Math.min(discount, once);
  const discMonthly = Math.min(discount - discOnce, monthly);
  const subOnce = once - discOnce;
  const subMonthly = monthly - discMonthly;
  const tax = includeTax ? IVA : 0;
  return {
    once,
    monthly,
    subOnce,
    subMonthly,
    taxOnce: subOnce * tax,
    taxMonthly: subMonthly * tax,
    totalOnce: subOnce * (1 + tax),
    totalMonthly: subMonthly * (1 + tax),
  };
}
