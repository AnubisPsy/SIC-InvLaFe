import type { CotizacionDetalle } from "@invlafe/core";

/** Referencia corta y legible: no hay numeración correlativa en la base. */
export function referenciaCotizacion(cotizacion: CotizacionDetalle): string {
  return `COT-${cotizacion.id.slice(0, 8).toUpperCase()}`;
}

export function nombreArchivoCotizacion(cotizacion: CotizacionDetalle): string {
  const cliente = (cotizacion.cliente?.nombre ?? "cliente")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `cotizacion-${cliente || "cliente"}-${cotizacion.fecha}`;
}
