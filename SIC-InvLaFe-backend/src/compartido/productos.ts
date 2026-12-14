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
 * Categoría de cada producto: a qué pantalla pertenece. Mismas claves que
 * `CATEGORIAS` del frontend (`packages/core/src/shared/categorias.ts`) y que
 * el CHECK de `productos.categoria`: si se agrega una, hay que agregarla en
 * los tres sitios. Es independiente de la unidad: la unidad dice qué se
 * puede sumar; la categoría, dónde aparece el producto.
 */
export const CATEGORIAS = ["combustible", "aceite"] as const;

export type Categoria = (typeof CATEGORIAS)[number];

/** La de Control de aceite y del valor de lubricante en Despachos. */
export const CATEGORIA_ACEITE: Categoria = "aceite";

export const CATEGORIA_POR_DEFECTO: Categoria = "combustible";

export function esCategoria(valor: unknown): valor is Categoria {
  return typeof valor === "string" && (CATEGORIAS as readonly string[]).includes(valor);
}
