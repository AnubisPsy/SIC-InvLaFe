import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import { UNIDADES, esUnidad, type Unidad } from "../../compartido/unidades.js";
import { esObjetoPlano, esTelefonoValido, textoONulo } from "../../compartido/validacion.js";
import { consultar, consultarUno } from "../../infraestructura/db/pool.js";

/**
 * Catálogos: clientes, proveedores y productos.
 *
 * Los tres son tablas sencillas con las mismas operaciones, así que comparten
 * este código. Cada uno se describe con una `DefinicionCatalogo`.
 */
export interface DefinicionCatalogo {
  /** Tabla de la base. */
  tabla: "clientes" | "proveedores" | "productos";
  /** Palabra para los mensajes: "el cliente", "el proveedor"... */
  etiqueta: string;
  /** Si el registro lleva teléfono (clientes y proveedores sí, productos no). */
  conTelefono: boolean;
  /** Si el registro lleva unidad de medida (solo productos). */
  conUnidad?: boolean;
}

export const CLIENTES: DefinicionCatalogo = {
  tabla: "clientes",
  etiqueta: "cliente",
  conTelefono: true,
};

export const PROVEEDORES: DefinicionCatalogo = {
  tabla: "proveedores",
  etiqueta: "proveedor",
  conTelefono: true,
};

export const PRODUCTOS: DefinicionCatalogo = {
  tabla: "productos",
  etiqueta: "producto",
  conTelefono: false,
  conUnidad: true,
};

/** Forma que devuelve la API: igual a las entidades del frontend. */
export interface Registro {
  id: string;
  nombre: string;
  telefono?: string | null;
  creadoEn?: string;
  unidad?: Unidad;
  /** Solo productos: si ya tiene compras o cotizaciones (su unidad queda fija). */
  conHistorial?: boolean;
}

interface Fila {
  /** Llega como `number` (INT IDENTITY); `aRegistro` lo convierte a texto. */
  id: string | number;
  nombre: string;
  telefono?: string | null;
  creado_en?: string;
  unidad?: Unidad;
  con_historial?: number | boolean;
}

function columnas(def: DefinicionCatalogo): string {
  if (def.conTelefono) return "id, nombre, telefono, creado_en";
  return def.conUnidad ? "id, nombre, unidad" : "id, nombre";
}

/**
 * Columnas de las lecturas. Los productos traen además si ya tienen compras o
 * cotizaciones: con historial, su unidad no se puede cambiar.
 */
function columnasLectura(def: DefinicionCatalogo): string {
  if (!def.conUnidad) return columnas(def);
  return `${columnas(def)},
    case when exists (select 1 from lotes_compra l where l.producto_id = ${def.tabla}.id)
           or exists (select 1 from cotizacion_items ci where ci.producto_id = ${def.tabla}.id)
         then 1 else 0 end as con_historial`;
}

/** Las mismas columnas, con el prefijo que exige `OUTPUT` en un INSERT/UPDATE. */
function columnasInsertadas(def: DefinicionCatalogo): string {
  return columnas(def)
    .split(", ")
    .map((columna) => `inserted.${columna}`)
    .join(", ");
}

function aRegistro(def: DefinicionCatalogo, fila: Fila): Registro {
  const id = String(fila.id);
  if (def.conTelefono) {
    return { id, nombre: fila.nombre, telefono: fila.telefono ?? null, creadoEn: fila.creado_en ?? "" };
  }
  if (!def.conUnidad) return { id, nombre: fila.nombre };
  return { id, nombre: fila.nombre, unidad: fila.unidad ?? "gal", conHistorial: Boolean(fila.con_historial) };
}

/** Datos que se pueden escribir, ya validados. */
export interface DatosCatalogo {
  nombre: string;
  telefono: string | null;
  /**
   * Solo productos. Al crear, sin unidad queda en 'gal' (el valor por defecto
   * de la columna); al editar, sin unidad se conserva la que tiene.
   */
  unidad?: Unidad;
}

/** Mismas reglas que `validarContacto` y `validarProducto` del frontend. */
export function validarDatos(def: DefinicionCatalogo, cuerpo: unknown): DatosCatalogo {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }

  const campos: Record<string, string> = {};

  const nombre = typeof cuerpo.nombre === "string" ? cuerpo.nombre.trim() : "";
  if (nombre.length < 2) {
    campos.nombre = "El nombre debe tener al menos 2 caracteres.";
  } else if (nombre.length > 120) {
    campos.nombre = "El nombre no puede pasar de 120 caracteres.";
  }

  const telefono = def.conTelefono ? textoONulo(cuerpo.telefono) : null;
  if (telefono && !esTelefonoValido(telefono)) {
    campos.telefono = "El teléfono solo admite números, espacios y los signos + ( ) -.";
  }

  let unidad: Unidad | undefined;
  if (def.conUnidad && cuerpo.unidad !== undefined && cuerpo.unidad !== null) {
    if (esUnidad(cuerpo.unidad)) unidad = cuerpo.unidad;
    else campos.unidad = `Elige una unidad válida: ${UNIDADES.join(" o ")}.`;
  }

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion(`Revisa los datos del ${def.etiqueta}.`, campos);
  }

  return { nombre, telefono, ...(unidad ? { unidad } : {}) };
}

export async function listar(def: DefinicionCatalogo): Promise<Registro[]> {
  const filas = await consultar<Fila>(
    `select ${columnasLectura(def)} from ${def.tabla} order by nombre`,
    [],
    `cargar los ${def.tabla}`,
  );
  return filas.map((fila) => aRegistro(def, fila));
}

export async function obtener(def: DefinicionCatalogo, id: string): Promise<Registro | null> {
  const fila = await consultarUno<Fila>(
    `select ${columnasLectura(def)} from ${def.tabla} where id = $1`,
    [id],
    `cargar el ${def.etiqueta}`,
  );
  return fila ? aRegistro(def, fila) : null;
}

export async function crear(def: DefinicionCatalogo, datos: DatosCatalogo): Promise<Registro> {
  const fila = def.conTelefono
    ? await consultarUno<Fila>(
        `insert into ${def.tabla} (nombre, telefono) output ${columnasInsertadas(def)} values ($1, $2)`,
        [datos.nombre, datos.telefono],
        `crear el ${def.etiqueta}`,
      )
    : def.conUnidad
    ? await consultarUno<Fila>(
        `insert into ${def.tabla} (nombre, unidad) output ${columnasInsertadas(def)} values ($1, $2)`,
        [datos.nombre, datos.unidad ?? "gal"],
        `crear el ${def.etiqueta}`,
      )
    : await consultarUno<Fila>(
        `insert into ${def.tabla} (nombre) output ${columnasInsertadas(def)} values ($1)`,
        [datos.nombre],
        `crear el ${def.etiqueta}`,
      );
  return aRegistro(def, fila as Fila);
}

export async function actualizar(
  def: DefinicionCatalogo,
  id: string,
  datos: DatosCatalogo,
): Promise<Registro> {
  if (def.conUnidad && datos.unidad) return actualizarProducto(def, id, datos, datos.unidad);
  const fila = def.conTelefono
    ? await consultarUno<Fila>(
        `update ${def.tabla} set nombre = $1, telefono = $2
         output ${columnasInsertadas(def)} where id = $3`,
        [datos.nombre, datos.telefono, id],
        `actualizar el ${def.etiqueta}`,
      )
    : await consultarUno<Fila>(
        `update ${def.tabla} set nombre = $1 output ${columnasInsertadas(def)} where id = $2`,
        [datos.nombre, id],
        `actualizar el ${def.etiqueta}`,
      );
  if (!fila) throw new ErrorNoEncontrado(`No se encontró el ${def.etiqueta}.`);
  // El producto vuelve con su historial, que el OUTPUT no puede calcular.
  return def.conUnidad ? ((await obtener(def, id)) ?? aRegistro(def, fila)) : aRegistro(def, fila);
}

export const MENSAJE_UNIDAD_CON_HISTORIAL =
  "No se puede cambiar la unidad: el producto ya tiene compras o cotizaciones registradas " +
  "en la unidad actual. Si de verdad cambió la forma de medirlo, crea un producto nuevo.";

/**
 * Nombre y unidad de un producto. La unidad solo cambia si el producto todavía
 * no tiene compras (lotes) ni cotizaciones: sus cantidades se anotaron en la
 * unidad de entonces, y cambiarla las reinterpretaría todas. Se revisa y se
 * escribe en una sola sentencia, para que una compra registrada en medio no
 * se cuele.
 */
async function actualizarProducto(
  def: DefinicionCatalogo,
  id: string,
  datos: DatosCatalogo,
  unidad: Unidad,
): Promise<Registro> {
  const fila = await consultarUno<Fila>(
    `update ${def.tabla} set nombre = $1, unidad = $2
     output ${columnasInsertadas(def)}
     where id = $3
       and (unidad = $2
            or (not exists (select 1 from lotes_compra l where l.producto_id = $3)
                and not exists (select 1 from cotizacion_items ci where ci.producto_id = $3)))`,
    [datos.nombre, unidad, id],
    `actualizar el ${def.etiqueta}`,
  );
  if (fila) return (await obtener(def, id)) ?? aRegistro(def, fila);
  const existe = await obtener(def, id);
  if (!existe) throw new ErrorNoEncontrado(`No se encontró el ${def.etiqueta}.`);
  throw new ErrorConflicto(MENSAJE_UNIDAD_CON_HISTORIAL);
}

/** Si el registro está en uso (ventas, compras...), la base lo impide con un 409. */
export async function eliminar(def: DefinicionCatalogo, id: string): Promise<void> {
  const borradas = await consultar(
    `delete from ${def.tabla} output deleted.id where id = $1`,
    [id],
    `eliminar el ${def.etiqueta}`,
  );
  if (borradas.length === 0) throw new ErrorNoEncontrado(`No se encontró el ${def.etiqueta}.`);
}
