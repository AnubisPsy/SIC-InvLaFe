/**
 * Claves de las categorías del sistema.
 *
 * Las categorías de producto son un catálogo (`/api/categorias`), pero
 * Combustible y Aceite llevan una clave fija de la que dependen las
 * pantallas: solo Combustible suma en las cifras de galones, y Aceite es
 * «Control de aceite» y el valor de lubricante de Despachos. No se borran, y
 * renombrarlas no cambia nada porque el código nunca mira el nombre. Las que
 * crea el usuario no llevan clave: aparecen en todo, pero no suman en
 * combustible ni en aceite.
 *
 * Misma lista que `compartido/productos.ts` del backend y que la restricción
 * `categorias_clave_check` de la base: si se cambia una, hay que cambiar las tres.
 */
export const CLAVES_CATEGORIA = ["combustible", "aceite"] as const;
export type ClaveCategoria = (typeof CLAVES_CATEGORIA)[number];

export const CLAVE_COMBUSTIBLE: ClaveCategoria = "combustible";

/** La de «Control de aceite». */
export const CLAVE_ACEITE: ClaveCategoria = "aceite";

/** Largo de `categorias.nombre` en la base; el servidor aplica la misma regla. */
export const MAXIMO_NOMBRE_CATEGORIA = 60;

/**
 * Forma de comparar nombres de categoría: sin mayúsculas ni acentos y con los
 * espacios colapsados. Es lo mismo que hace la base (intercalación CI_AI), así
 * que «aceite», «Aceite» y «ACÉITE» son el mismo nombre.
 */
export function compararNombreCategoria(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("es")
    .trim()
    .replace(/\s+/g, " ");
}

export function esClaveCategoria(valor: unknown): valor is ClaveCategoria {
  return typeof valor === "string" && (CLAVES_CATEGORIA as readonly string[]).includes(valor);
}
