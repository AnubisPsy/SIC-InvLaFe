import { UNIDAD_GALONES } from "./unidades.js";

/**
 * Un producto como columna de un reporte. Los reportes no tienen productos
 * fijos por nombre: las columnas salen de los productos con movimiento en el
 * filtro, cada una con su unidad, y un producto nuevo aparece solo.
 */
export interface ProductoColumna {
  id: string;
  nombre: string;
  unidad: string;
}

/** Galones primero (el negocio), después las otras unidades; dentro de cada una, por nombre. */
export function ordenarColumnas(productos: Iterable<ProductoColumna>): ProductoColumna[] {
  return [...productos].sort((a, b) =>
    a.unidad === b.unidad
      ? a.nombre.localeCompare(b.nombre, "es")
      : a.unidad === UNIDAD_GALONES
        ? -1
        : b.unidad === UNIDAD_GALONES
          ? 1
          : a.unidad.localeCompare(b.unidad),
  );
}

/**
 * Claves de las categorías del sistema. Las categorías son un catálogo
 * (`categorias`), pero Combustible y Aceite llevan una clave fija de la que
 * dependen las pantallas: no se borran, y renombrarlas no cambia nada porque
 * el código nunca mira el nombre. Mismas claves que `CLAVES_CATEGORIA` del
 * frontend (`packages/core/src/shared/categorias.ts`) y que el CHECK de
 * `categorias.clave`.
 *
 * Las categorías que crea el usuario no llevan clave: aparecen en todo, pero
 * no suman en combustible ni en aceite.
 */
export const CLAVES_CATEGORIA = ["combustible", "aceite"] as const;

export type ClaveCategoria = (typeof CLAVES_CATEGORIA)[number];

/** La única que suma en las cifras de galones. */
export const CLAVE_COMBUSTIBLE: ClaveCategoria = "combustible";

/** Control de aceite y el valor de lubricante de Despachos. */
export const CLAVE_ACEITE: ClaveCategoria = "aceite";

export function esClaveCategoria(valor: unknown): valor is ClaveCategoria {
  return typeof valor === "string" && (CLAVES_CATEGORIA as readonly string[]).includes(valor);
}

/** `left join` de la categoría del producto `pr`, con alias `ca`, para `sumaEnGalones`. */
export function unirCategoria(pr: string, ca: string): string {
  return `left join categorias ${ca} on ${ca}.id = ${pr}.categoria_id`;
}

/**
 * Condición SQL: el producto con alias `pr` (y su categoría unida con
 * `unirCategoria` como `ca`) suma en las cifras de galones: tarjetas de
 * Despachos, Cuadre y Pendientes. Tiene que medirse en galones y ser de la
 * categoría Combustible; lo demás va aparte, con su unidad. Sin subconsultas,
 * para poder usarla dentro de `sum()` y de `group by`. Las constantes van en
 * el texto: son del código, no del usuario. Las categorías nuevas no tienen
 * clave: `isnull` evita que la comparación dé UNKNOWN, porque `not UNKNOWN`
 * también es UNKNOWN y el producto no caería ni en los galones ni en `otros`.
 */
export function sumaEnGalones(pr: string, ca: string): string {
  return `(${pr}.unidad = '${UNIDAD_GALONES}' and isnull(${ca}.clave, '') = '${CLAVE_COMBUSTIBLE}')`;
}
