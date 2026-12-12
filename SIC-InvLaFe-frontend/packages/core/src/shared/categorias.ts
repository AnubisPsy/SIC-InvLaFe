/**
 * Categoría de cada producto: a qué pantalla pertenece. El aceite va a
 * «Control de aceite» y al valor de lubricante del reporte de Despachos; lo
 * demás es combustible.
 *
 * Es independiente de la unidad (un producto en cajas no siempre es aceite):
 * la unidad dice qué se puede sumar; la categoría, dónde aparece. Por eso se
 * puede cambiar aunque el producto tenga compras.
 *
 * Misma lista que `compartido/productos.ts` del backend y que la restricción
 * `productos_categoria_check` de la base: si se cambia una, hay que cambiar las tres.
 */
export const CATEGORIAS = ["combustible", "aceite"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/** La de «Control de aceite». */
export const CATEGORIA_ACEITE: Categoria = "aceite";

/** La de un producto nuevo, y la de los datos de antes de la columna. */
export const CATEGORIA_POR_DEFECTO: Categoria = "combustible";

export const TEXTO_CATEGORIA: Record<Categoria, string> = {
  combustible: "Combustible",
  aceite: "Aceite",
};

export function esCategoria(valor: unknown): valor is Categoria {
  return typeof valor === "string" && (CATEGORIAS as readonly string[]).includes(valor);
}

export function categoriaDe(valor: unknown): Categoria {
  return esCategoria(valor) ? valor : CATEGORIA_POR_DEFECTO;
}
