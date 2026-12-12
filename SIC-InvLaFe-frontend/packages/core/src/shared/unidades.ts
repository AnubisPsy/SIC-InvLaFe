/**
 * Unidades de medida de los productos. Cada producto tiene la suya (el
 * combustible en galones, el aceite en cajas) y el sistema nunca suma
 * cantidades de unidades distintas: una factura con las dos se muestra
 * «300 gal · 20 cajas».
 *
 * Misma lista que `compartido/unidades.ts` del backend y que la restricción
 * `productos_unidad_check` de la base: si se cambia una, hay que cambiar las tres.
 */
export const UNIDADES = ["gal", "caja"] as const;
export type Unidad = (typeof UNIDADES)[number];

/** La unidad de los productos que suman en las tarjetas de galones. */
export const UNIDAD_GALONES: Unidad = "gal";

interface TextoUnidad {
  singular: string;
  plural: string;
  /** Para el selector del catálogo. */
  nombre: string;
  /** Ayuda bajo un campo de cantidad: «En galones.» */
  ayuda: string;
}

export const TEXTO_UNIDAD: Record<Unidad, TextoUnidad> = {
  gal: { singular: "gal", plural: "gal", nombre: "Galones (gal)", ayuda: "En galones." },
  caja: { singular: "caja", plural: "cajas", nombre: "Cajas", ayuda: "En cajas." },
};

export function esUnidad(valor: unknown): valor is Unidad {
  return typeof valor === "string" && (UNIDADES as readonly string[]).includes(valor);
}

/** Unidad conocida o galones: los datos de antes de la columna eran todos en galones. */
export function unidadDe(valor: unknown): Unidad {
  return esUnidad(valor) ? valor : UNIDAD_GALONES;
}

/** Texto de la unidad según la cantidad: «1 caja», «20 cajas»; «gal» no cambia. */
export function textoUnidad(unidad: Unidad, valor: number): string {
  const texto = TEXTO_UNIDAD[unidad];
  return Math.abs(valor) === 1 ? texto.singular : texto.plural;
}

/** Ayuda de un campo de cantidad para la unidad del producto elegido. */
export function ayudaCantidad(unidad: Unidad | null | undefined): string {
  return unidad ? TEXTO_UNIDAD[unidad].ayuda : "En la unidad del producto.";
}

export interface CantidadEnUnidad {
  unidad: Unidad;
  cantidad: number;
}

/** Un producto que no se mide en galones, con su cantidad: «Aceite: 10 cajas». */
export interface CantidadDeProducto extends CantidadEnUnidad {
  producto: string;
}

/** Orden de presentación: galones primero, luego el resto por nombre. */
export function ordenarPorUnidad<T extends { unidad: Unidad }>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) =>
    a.unidad === b.unidad
      ? 0
      : a.unidad === UNIDAD_GALONES
        ? -1
        : b.unidad === UNIDAD_GALONES
          ? 1
          : a.unidad.localeCompare(b.unidad),
  );
}

/** Agrupa cantidades por unidad, sin mezclar galones con cajas. */
export function sumarPorUnidad(lista: readonly CantidadEnUnidad[]): CantidadEnUnidad[] {
  const totales = new Map<Unidad, number>();
  for (const { unidad, cantidad } of lista) {
    totales.set(unidad, (totales.get(unidad) ?? 0) + cantidad);
  }
  return ordenarPorUnidad([...totales].map(([unidad, cantidad]) => ({ unidad, cantidad })));
}

/** Separador entre unidades: «300 gal · 20 cajas». */
export const SEPARADOR_UNIDADES = " · ";
