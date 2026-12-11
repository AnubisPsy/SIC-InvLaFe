/** Zona horaria del negocio: «hoy» es el día en Honduras, no el del servidor. */
export const ZONA_NEGOCIO = "America/Tegucigalpa";

/** Fecha de hoy en `YYYY-MM-DD` según la zona del negocio. */
export function hoyEnNegocio(ahora: Date = new Date()): string {
  // `en-CA` formatea como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_NEGOCIO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}
