import type { FechaISO, Unidad } from "@invlafe/core";

/**
 * Cómo se formatea/tipa una columna en cada salida.
 *
 * El mismo dato crudo se usa para PDF (texto formateado) y Excel (valor
 * nativo: `Date` real, número real), para que en Excel se pueda filtrar y
 * sumar la columna en vez de recibir puro texto ya maquillado.
 */
export type TipoColumnaReporte = "texto" | "fecha" | "cantidad" | "moneda";

export interface ColumnaReporte {
  encabezado: string;
  tipo: TipoColumnaReporte;
  /** Alineación en el PDF; en Excel se decide sola según el tipo. */
  alineacion?: "left" | "right" | "center";
  /**
   * Unidad de una columna de cantidad cuando toda la columna es de la misma
   * (Regular, Diesel: galones). Si cada fila es de un producto distinto, la
   * columna se llama «Cantidad» y cada celda trae su unidad (`CantidadReporte`).
   */
  unidad?: Unidad;
}

/** Cantidad con su unidad, para una columna «Cantidad» con productos de unidades distintas. */
export interface CantidadReporte {
  valor: number;
  unidad: Unidad;
}

/**
 * Celda cruda: `Date` en columnas de fecha, `number` (o `CantidadReporte`) en
 * cantidad/moneda, `null` para vacío. Una factura con varias unidades va como
 * texto («300 gal · 20 cajas»): no hay un número que sumar.
 */
export type CeldaReporte = string | number | Date | CantidadReporte | null;

export function esCantidadReporte(valor: CeldaReporte): valor is CantidadReporte {
  return typeof valor === "object" && valor !== null && !(valor instanceof Date);
}

export interface ReporteExportable {
  /** Título de la pestaña, p. ej. "Pago a proveedor". */
  titulo: string;
  desde: FechaISO;
  hasta: FechaISO;
  columnas: ColumnaReporte[];
  filas: CeldaReporte[][];
  /** Fila de totales opcional, mismas reglas de tipo que `columnas`. */
  totales?: CeldaReporte[];
  /** Base del nombre de archivo, sin fechas ni extensión, p. ej. "pago-proveedor". */
  slug: string;
}

/** `"YYYY-MM-DD"` a `Date` a mediodía local, para que ningún huso corra la fecha un día. */
export function fechaISOaDate(iso: string): Date {
  const [anio, mes, dia] = iso.split("-").map(Number);
  return new Date(anio, (mes ?? 1) - 1, dia ?? 1, 12);
}

export function nombreArchivoReporte(reporte: Pick<ReporteExportable, "slug" | "desde" | "hasta">): string {
  return `reporte-${reporte.slug}-${reporte.desde}_${reporte.hasta}`;
}
