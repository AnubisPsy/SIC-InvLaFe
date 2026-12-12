import { normalizar, textoONulo } from "../../../shared/texto";
import { ErrorValidacion } from "../../../shared/errores";
import type { FechaHoraISO, ID } from "../../../shared/tipos";
import { esUnidad, type Unidad } from "../../../shared/unidades";

export interface Proveedor {
  id: ID;
  nombre: string;
  telefono: string | null;
  creadoEn: FechaHoraISO;
}

export interface Cliente {
  id: ID;
  nombre: string;
  telefono: string | null;
  creadoEn: FechaHoraISO;
}

export interface Producto {
  id: ID;
  nombre: string;
  /** Unidad en que se compra y vende: el combustible en galones, el aceite en cajas. */
  unidad: Unidad;
  /**
   * Ya tiene compras o cotizaciones. Solo lo trae el catálogo: con historial
   * la unidad no se puede cambiar (el backend lo rechaza).
   */
  conHistorial?: boolean;
}

/**
 * Un producto como columna de un reporte. Los reportes no tienen productos
 * fijos por nombre: las columnas las manda el backend con los productos que
 * tienen movimiento en el filtro, galones primero, cada una con su unidad.
 */
export interface ProductoColumna {
  id: ID;
  nombre: string;
  unidad: Unidad;
}

/**
 * Nombres con que el catálogo da de alta el aceite. Solo lo usa «Control de
 * aceite» para encontrar su producto, y se va cuando los productos tengan
 * categoría: ningún otro lugar del sistema deduce el producto por su nombre.
 */
const NOMBRES_ACEITE: readonly string[] = ["aceite", "lubricante", "aceites", "lubricantes"];

/** El producto de «Control de aceite» («Aceite», «Lubricante», «Aceite 15W-40»…). */
export function esAceite(producto: Producto | null | undefined): boolean {
  const nombre = normalizar(producto?.nombre);
  return Boolean(nombre) && NOMBRES_ACEITE.some((valor) => nombre === valor || nombre.includes(valor));
}

// --- Entradas de escritura y sus reglas -------------------------------------

export interface DatosContacto {
  nombre: string;
  telefono: string | null;
}

export interface DatosProducto {
  nombre: string;
  unidad: Unidad;
}

interface ContactoNormalizado {
  nombre: string;
  telefono: string | null;
}

/**
 * Valida y limpia los datos comunes de proveedor y cliente. Ambos son la misma
 * forma (nombre + teléfono opcional), así que comparten la regla.
 */
export function validarContacto(
  datos: DatosContacto,
  etiqueta: "proveedor" | "cliente",
): ContactoNormalizado {
  const campos: Record<string, string> = {};

  const nombre = datos.nombre?.trim() ?? "";
  if (nombre.length < 2) {
    campos.nombre = "El nombre debe tener al menos 2 caracteres.";
  } else if (nombre.length > 120) {
    campos.nombre = "El nombre no puede pasar de 120 caracteres.";
  }

  const telefono = textoONulo(datos.telefono);
  if (telefono && !/^[\d\s()+-]{7,25}$/.test(telefono)) {
    campos.telefono = "El teléfono solo admite números, espacios y los signos + ( ) -.";
  }

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion(`Revisa los datos del ${etiqueta}.`, campos);
  }

  return { nombre, telefono };
}

/** Mismas reglas de nombre que `validarContacto`, sin el teléfono. */
export function validarProducto(datos: DatosProducto): { nombre: string; unidad: Unidad } {
  const campos: Record<string, string> = {};

  const nombre = datos.nombre?.trim() ?? "";
  if (nombre.length < 2) {
    campos.nombre = "El nombre debe tener al menos 2 caracteres.";
  } else if (nombre.length > 120) {
    campos.nombre = "El nombre no puede pasar de 120 caracteres.";
  }
  if (!esUnidad(datos.unidad)) campos.unidad = "Elige una unidad válida: gal o caja.";

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos del producto.", campos);
  }

  return { nombre, unidad: datos.unidad };
}
