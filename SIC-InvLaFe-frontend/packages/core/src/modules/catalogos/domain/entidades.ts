import { textoONulo } from "../../../shared/texto";
import { ErrorValidacion } from "../../../shared/errores";
import type { FechaHoraISO, FechaISO, ID } from "../../../shared/tipos";
import { esUnidad, type Unidad } from "../../../shared/unidades";
import {
  MAXIMO_NOMBRE_CATEGORIA,
  compararNombreCategoria,
  type ClaveCategoria,
} from "../../../shared/categorias";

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
  /** A qué pantalla pertenece: el aceite va a «Control de aceite». Se puede cambiar siempre. */
  categoria: CategoriaDeProducto;
  /**
   * Ya tiene compras o cotizaciones. Solo lo trae el catálogo: con historial
   * la unidad no se puede cambiar (el backend lo rechaza).
   */
  conHistorial?: boolean;
}

/**
 * Un producto dentro de una línea de compra o de cotización: lo que se
 * necesita para mostrarlo. La categoría solo la trae el catálogo.
 */
export type ProductoDeLinea = Pick<Producto, "id" | "nombre" | "unidad">;

// --- Directorio: la pantalla de cada catálogo ---------------------------------

/** Uso de un cliente: sus ventas y cotizaciones. */
export interface UsoCliente {
  ventas: number;
  cotizaciones: number;
  /** Su venta o cotización más reciente; null si no tiene. */
  ultimaActividad: FechaISO | null;
}

/** Uso de un proveedor: sus compras. */
export interface UsoProveedor {
  compras: number;
  ultimaActividad: FechaISO | null;
}

/** Uso de un producto: las compras, ventas y cotizaciones en que aparece. */
export interface UsoProducto {
  compras: number;
  ventas: number;
  cotizaciones: number;
  ultimaActividad: FechaISO | null;
}

/**
 * Un registro del directorio. `saldo` (por cobrar / por pagar) solo llega a
 * quien ve Cobros o Pago a proveedor; `existencia`, solo en productos.
 */
export type EntradaDirectorio<T, U> = T & { uso: U; saldo?: number; existencia?: number };

export interface ResumenDirectorio {
  total: number;
  /** Sin ningún movimiento: se pueden eliminar. */
  sinMovimientos: number;
  conSaldo?: number;
  saldoTotal?: number;
  conExistencia?: number;
}

/** Lo calcula el backend; la pantalla solo lo muestra. */
export interface Directorio<T, U> {
  registros: EntradaDirectorio<T, U>[];
  resumen: ResumenDirectorio;
  /** Si quien consulta ve los saldos: decide si hay columna de saldo. */
  conSaldo: boolean;
}

/** Los movimientos que impiden borrar un registro. */
export function totalMovimientos(uso: UsoCliente | UsoProveedor | UsoProducto): number {
  return ("ventas" in uso ? uso.ventas : 0) + ("compras" in uso ? uso.compras : 0) + ("cotizaciones" in uso ? uso.cotizaciones : 0);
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

// --- Entradas de escritura y sus reglas -------------------------------------

export interface DatosContacto {
  nombre: string;
  telefono: string | null;
}

export interface DatosProducto {
  nombre: string;
  unidad: Unidad;
  categoriaId: ID;
}

/**
 * Categoría de producto. Combustible y Aceite son del sistema (llevan
 * `clave`): no se borran. Las demás son generales: aparecen en todo pero no
 * suman en combustible ni en aceite.
 */
export interface Categoria {
  id: ID;
  nombre: string;
  /** Solo Combustible y Aceite. */
  clave: ClaveCategoria | null;
  /** Productos que la usan: con alguno, no se puede borrar. */
  productos: number;
}

/** La categoría tal como viene dentro de un producto. */
export type CategoriaDeProducto = Pick<Categoria, "id" | "nombre" | "clave">;

export interface DatosCategoria {
  nombre: string;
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
export function validarProducto(datos: DatosProducto): DatosProducto {
  const campos: Record<string, string> = {};

  const nombre = datos.nombre?.trim() ?? "";
  if (nombre.length < 2) {
    campos.nombre = "El nombre debe tener al menos 2 caracteres.";
  } else if (nombre.length > 120) {
    campos.nombre = "El nombre no puede pasar de 120 caracteres.";
  }
  if (!esUnidad(datos.unidad)) campos.unidad = "Elige una unidad válida: gal o caja.";
  if (!datos.categoriaId) campos.categoriaId = "Elige la categoría.";

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos del producto.", campos);
  }

  return { nombre, unidad: datos.unidad, categoriaId: datos.categoriaId };
}

/**
 * Nombre de una categoría: obligatorio, de 2 a 60 caracteres y sin repetir
 * otra (sin distinguir mayúsculas ni acentos). `existentes` es el catálogo
 * cargado; el servidor vuelve a revisar el duplicado, por si otra persona la
 * creó mientras tanto. `exceptoId`, al renombrar, es la propia categoría.
 */
export function validarCategoria(
  datos: DatosCategoria,
  existentes: readonly Pick<Categoria, "id" | "nombre">[] = [],
  exceptoId?: ID,
): DatosCategoria {
  const nombre = (datos.nombre ?? "").trim().replace(/\s+/g, " ");
  let error: string | null = null;
  if (!nombre) error = "Escribe el nombre de la categoría.";
  else if (nombre.length < 2) error = "El nombre debe tener al menos 2 caracteres.";
  else if (nombre.length > MAXIMO_NOMBRE_CATEGORIA) {
    error = `El nombre no puede pasar de ${MAXIMO_NOMBRE_CATEGORIA} caracteres.`;
  } else {
    const comparable = compararNombreCategoria(nombre);
    const repetida = existentes.find(
      (otra) => otra.id !== exceptoId && compararNombreCategoria(otra.nombre) === comparable,
    );
    if (repetida) error = `Ya existe la categoría «${repetida.nombre}».`;
  }
  if (error) throw new ErrorValidacion("Revisa el nombre de la categoría.", { nombre: error });
  return { nombre };
}
