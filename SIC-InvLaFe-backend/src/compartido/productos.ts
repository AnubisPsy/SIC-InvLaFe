import { normalizarBusqueda } from "./busqueda.js";

/**
 * Productos de negocio, deducidos del nombre libre guardado en `productos`.
 * Mismas claves y alias que `claveDeProducto` del frontend
 * (`packages/core/src/modules/catalogos/domain/entidades.ts`): si se cambia
 * uno, hay que cambiar el otro.
 */
export const PRODUCTOS = {
  REGULAR: "regular",
  DIESEL: "diesel",
  KERO: "kero",
  ACEITE: "aceite",
} as const;

export type ClaveProducto = (typeof PRODUCTOS)[keyof typeof PRODUCTOS];

/** "Aceite" y "lubricante" son el mismo producto; el nombre puede venir de varias formas. */
const ALIAS_PRODUCTO: Record<ClaveProducto, readonly string[]> = {
  [PRODUCTOS.REGULAR]: ["regular", "gasolina", "gasolina_regular"],
  [PRODUCTOS.DIESEL]: ["diesel", "gasoil", "gas_oil"],
  [PRODUCTOS.KERO]: ["kero", "kerosene", "kerosen", "keroseno"],
  [PRODUCTOS.ACEITE]: ["aceite", "lubricante", "aceites", "lubricantes"],
};

/** Nombre corto de cada producto en los reportes. */
export const ETIQUETA_PRODUCTO: Record<ClaveProducto, string> = {
  [PRODUCTOS.REGULAR]: "Regular",
  [PRODUCTOS.DIESEL]: "Diesel",
  [PRODUCTOS.KERO]: "Kero",
  [PRODUCTOS.ACEITE]: "Aceite",
};

/** Clave de negocio del producto, o null si el nombre no corresponde a ninguno. */
export function claveDeProducto(nombre: string | null | undefined): ClaveProducto | null {
  const normalizado = normalizarBusqueda(nombre);
  if (!normalizado) return null;
  for (const [clave, alias] of Object.entries(ALIAS_PRODUCTO) as [ClaveProducto, readonly string[]][]) {
    if (alias.some((valor) => normalizado === valor || normalizado.includes(valor))) return clave;
  }
  return null;
}
