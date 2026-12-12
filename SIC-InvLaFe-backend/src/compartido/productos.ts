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
