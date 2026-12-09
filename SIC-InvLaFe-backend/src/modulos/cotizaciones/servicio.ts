import { ErrorNoEncontrado } from "../../compartido/errores.js";
import { aJsonONulo, aJsonOLista } from "../../infraestructura/db/filas.js";
import { consultar, consultarUno, transaccion, type Ejecutor } from "../../infraestructura/db/pool.js";

/**
 * Cotizaciones y sus líneas (`cotizacion_items`).
 *
 * Las lecturas devuelven la forma de Supabase (cliente y líneas anidadas, cada
 * línea con su producto), para que el frontend reutilice sus cálculos de
 * subtotales y totales.
 *
 * `cotizacion_items.id` ya era numérico antes de esta migración (como
 * `compras`), así que no se castea. Todo lo demás —`cotizaciones.id`,
 * `cliente_id`, `venta_id`, y `cotizacion_items.cotizacion_id`/`producto_id`/
 * `venta_id`— sí migró de uuid y se castea a texto.
 */

const SELECT_COTIZACION = `
  select cast(co.id as nvarchar(20)) as id,
         cast(co.cliente_id as nvarchar(20)) as cliente_id,
         co.fecha, co.detalle, co.estado,
         cast(co.venta_id as nvarchar(20)) as venta_id,
         co.creado_en,
         JSON_QUERY((
           select cast(cl.id as nvarchar(20)) as id, cl.nombre, cl.telefono,
                  SWITCHOFFSET(cl.creado_en, '+00:00') as creado_en
             from clientes cl
            where cl.id = co.cliente_id
              for json path, without_array_wrapper, include_null_values
         )) as cliente,
         ISNULL(JSON_QUERY((
           select i.id, cast(i.cotizacion_id as nvarchar(20)) as cotizacion_id,
                  cast(i.producto_id as nvarchar(20)) as producto_id,
                  i.cantidad, i.precio_unitario,
                  cast(i.venta_id as nvarchar(20)) as venta_id,
                  SWITCHOFFSET(i.creado_en, '+00:00') as creado_en,
                  JSON_QUERY((
                    select cast(pr.id as nvarchar(20)) as id, pr.nombre
                      from productos pr
                     where pr.id = i.producto_id
                       for json path, without_array_wrapper, include_null_values
                  )) as producto
             from cotizacion_items i
            where i.cotizacion_id = co.id
            order by i.id
              for json path, include_null_values
         )), '[]') as lineas
    from cotizaciones co`;

interface FilaCotizacion {
  cliente: unknown;
  lineas: unknown;
  [columna: string]: unknown;
}

/** Convierte `cliente`/`lineas` de texto JSON a objetos. */
function normalizarCotizacion(fila: FilaCotizacion): Record<string, unknown> {
  return { ...fila, cliente: aJsonONulo(fila.cliente), lineas: aJsonOLista(fila.lineas) };
}

/** Columnas propias de `cotizaciones` para un `OUTPUT`, con los ids casteados a texto. */
const COLUMNAS_COTIZACION_INSERTADA = `
  cast(inserted.id as nvarchar(20)) as id,
  cast(inserted.cliente_id as nvarchar(20)) as cliente_id,
  inserted.fecha, inserted.detalle, inserted.estado,
  cast(inserted.venta_id as nvarchar(20)) as venta_id,
  inserted.creado_en`;

/** Estados que admite la base (restricción `cotizaciones_estado_check`). */
export const ESTADOS = ["pendiente", "aceptada", "rechazada"] as const;
export type Estado = (typeof ESTADOS)[number];

export interface FiltroCotizaciones {
  desde?: string;
  hasta?: string;
  clienteId?: string;
}

export async function listarCotizaciones(filtro: FiltroCotizaciones): Promise<unknown[]> {
  const partes: string[] = [];
  const valores: unknown[] = [];
  const agregar = (sql: (n: string) => string, valor: unknown) => {
    valores.push(valor);
    partes.push(sql(`$${valores.length}`));
  };

  if (filtro.desde) agregar((n) => `co.fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) agregar((n) => `co.fecha <= ${n}`, filtro.hasta);
  if (filtro.clienteId) agregar((n) => `co.cliente_id = ${n}`, filtro.clienteId);

  const where = partes.length ? ` where ${partes.join(" and ")}` : "";
  const filas = await consultar<FilaCotizacion>(
    `${SELECT_COTIZACION}${where}
     order by co.fecha desc, co.creado_en desc
     offset 0 rows fetch next 500 rows only`,
    valores,
    "cargar las cotizaciones",
  );
  return filas.map(normalizarCotizacion);
}

export async function obtenerCotizacion(id: string): Promise<unknown | null> {
  const fila = await consultarUno<FilaCotizacion>(
    `${SELECT_COTIZACION} where co.id = $1`,
    [id],
    "cargar la cotización",
  );
  return fila ? normalizarCotizacion(fila) : null;
}

export interface LineaCotizacion {
  productoId: string;
  cantidad: number;
  precioUnitario: number;
}

export interface DatosCotizacion {
  clienteId: string;
  fecha: string;
  nota: string | null;
  estado: Estado;
  lineas: LineaCotizacion[];
}

async function insertarLineas(
  cotizacionId: string,
  lineas: readonly LineaCotizacion[],
  cliente: Ejecutor,
): Promise<void> {
  for (const linea of lineas) {
    await consultar(
      `insert into cotizacion_items (cotizacion_id, producto_id, cantidad, precio_unitario)
       values ($1, $2, $3, $4)`,
      [cotizacionId, linea.productoId, linea.cantidad, linea.precioUnitario],
      "guardar las líneas de la cotización",
      cliente,
    );
  }
}

/** Cotización y líneas en una sola transacción: o todo, o nada. */
export async function crearCotizacion(datos: DatosCotizacion): Promise<unknown> {
  return transaccion(async (cliente) => {
    const fila = await consultarUno<{ id: string }>(
      `insert into cotizaciones (cliente_id, fecha, detalle, estado)
       output ${COLUMNAS_COTIZACION_INSERTADA}
       values ($1, $2, $3, $4)`,
      [datos.clienteId, datos.fecha, datos.nota, datos.estado],
      "crear la cotización",
      cliente,
    );
    await insertarLineas(fila!.id, datos.lineas, cliente);
    return fila;
  }, "crear la cotización");
}

/**
 * Reemplaza la cotización y todas sus líneas, también en una transacción: si
 * algo falla, la cotización queda exactamente como estaba.
 */
export async function actualizarCotizacion(id: string, datos: DatosCotizacion): Promise<unknown> {
  return transaccion(async (cliente) => {
    const fila = await consultarUno<{ id: string }>(
      `update cotizaciones set cliente_id = $1, fecha = $2, detalle = $3, estado = $4
        output ${COLUMNAS_COTIZACION_INSERTADA}
        where id = $5`,
      [datos.clienteId, datos.fecha, datos.nota, datos.estado, id],
      "actualizar la cotización",
      cliente,
    );
    if (!fila) throw new ErrorNoEncontrado("No se encontró la cotización.");

    await consultar(
      "delete from cotizacion_items where cotizacion_id = $1",
      [id],
      "reemplazar las líneas de la cotización",
      cliente,
    );
    await insertarLineas(id, datos.lineas, cliente);
    return fila;
  }, "actualizar la cotización");
}

export async function cambiarEstado(id: string, estado: Estado): Promise<unknown> {
  const fila = await consultarUno(
    `update cotizaciones set estado = $1 output ${COLUMNAS_COTIZACION_INSERTADA} where id = $2`,
    [estado, id],
    "cambiar el estado de la cotización",
  );
  if (!fila) throw new ErrorNoEncontrado("No se encontró la cotización.");
  return fila;
}

/** Marca la cotización como facturada, apuntando a la primera venta. */
export async function enlazarVenta(id: string, ventaId: string): Promise<unknown> {
  const fila = await consultarUno(
    `update cotizaciones set venta_id = $1 output ${COLUMNAS_COTIZACION_INSERTADA} where id = $2`,
    [ventaId, id],
    "enlazar la cotización con la venta",
  );
  if (!fila) throw new ErrorNoEncontrado("No se encontró la cotización.");
  return fila;
}

export async function enlazarVentaDeLinea(lineaId: number, ventaId: string): Promise<void> {
  const filas = await consultar(
    "update cotizacion_items set venta_id = $1 output inserted.id where id = $2",
    [ventaId, lineaId],
    "enlazar la línea con su venta",
  );
  if (filas.length === 0) throw new ErrorNoEncontrado("No se encontró la línea de la cotización.");
}

/** Las líneas se borran en cascada (lo define la base). */
export async function eliminarCotizacion(id: string): Promise<void> {
  const borradas = await consultar(
    "delete from cotizaciones output deleted.id where id = $1",
    [id],
    "eliminar la cotización",
  );
  if (borradas.length === 0) throw new ErrorNoEncontrado("No se encontró la cotización.");
}
