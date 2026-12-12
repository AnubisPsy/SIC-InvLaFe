/**
 * Unidades de medida de los productos. Mismas claves que `UNIDADES` del
 * frontend (`packages/core/src/shared/unidades.ts`) y que el CHECK de
 * `productos.unidad`: si se agrega una, hay que agregarla en los tres sitios.
 */
export const UNIDADES = ["gal", "caja"] as const;

export type Unidad = (typeof UNIDADES)[number];

/** La unidad de los combustibles: la única que suman las cifras de «galones». */
export const UNIDAD_GALONES: Unidad = "gal";

export function esUnidad(valor: unknown): valor is Unidad {
  return typeof valor === "string" && (UNIDADES as readonly string[]).includes(valor);
}

/** Cómo se escribe cada unidad junto a una cantidad: «1 caja», «20 cajas», «300 gal». */
const TEXTO_UNIDAD: Record<Unidad, { singular: string; plural: string }> = {
  gal: { singular: "gal", plural: "gal" },
  caja: { singular: "caja", plural: "cajas" },
};

const FORMATO_CANTIDAD = new Intl.NumberFormat("es-HN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Cantidad con su unidad, igual que `formatearCantidad` del frontend: «1,500 gal», «20 cajas». */
export function formatearCantidad(valor: number, unidad: string): string {
  const texto = esUnidad(unidad) ? TEXTO_UNIDAD[unidad] : { singular: unidad, plural: unidad };
  return `${FORMATO_CANTIDAD.format(valor)} ${Math.abs(valor) === 1 ? texto.singular : texto.plural}`;
}
