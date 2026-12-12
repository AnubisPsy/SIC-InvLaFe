import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import { esFechaValida } from "../../compartido/validacion.js";
import { Condiciones } from "../../compartido/condiciones.js";
import { prepararBusqueda } from "../../compartido/busqueda.js";
import { UNIDAD_GALONES } from "../../compartido/unidades.js";
import { aJsonONulo, aJsonOLista } from "../../infraestructura/db/filas.js";
import { consultar, consultarUno, transaccion, type Ejecutor } from "../../infraestructura/db/pool.js";
import {
  VENTA_CON_COBROS,
  anularVentaEn,
  registrarVentaEn,
  validarNuevaVenta,
  type FilaVentaInsertada,
} from "../ventas/servicio.js";

/**
 * Cotizaciones y sus líneas (`cotizacion_items`).
 *
 * Las lecturas devuelven la forma de Supabase (cliente y líneas anidadas, cada
 * línea con su producto) y además las cifras calculadas aquí: `subtotal` por
 * línea, `total` de la cotización y `por_unidad` (cantidades por unidad, sin
 * sumar galones con cajas). El frontend ya no las calcula.
 *
 * `cotizacion_items.id` ya era numérico antes de esta migración (como
 * `compras`), así que no se castea. Todo lo demás —`cotizaciones.id`,
 * `cliente_id`, `venta_id`, y `cotizacion_items.cotizacion_id`/`producto_id`/
 * `venta_id`— sí migró de uuid y se castea a texto.
 */

/**
 * Subtotal de una línea: cantidad × precio, redondeado a centavos. El total de
 * la cotización es la suma de los subtotales ya redondeados, como en el PDF.
 */
const SUBTOTAL = (item: string) => `round(${item}.cantidad * ${item}.precio_unitario, 2)`;

/** Total de la cotización `co` (0 si no tiene líneas). */
const TOTAL_COTIZACION = `(
  select round(isnull(sum(${SUBTOTAL("ti")}), 0), 2)
    from cotizacion_items ti
   where ti.cotizacion_id = co.id)`;

/**
 * Convertida en venta: enlazada a una venta ella o cualquiera de sus líneas
 * (la misma regla que `bloquearCotizacion`).
 */
const CONVERTIDA = `(co.venta_id is not null
  or exists (select 1 from cotizacion_items ci where ci.cotizacion_id = co.id and ci.venta_id is not null))`;

const SELECT_COTIZACION = `
  select cast(co.id as nvarchar(20)) as id,
         cast(co.cliente_id as nvarchar(20)) as cliente_id,
         co.fecha, co.detalle, co.estado,
         cast(co.venta_id as nvarchar(20)) as venta_id,
         co.creado_en,
         ${TOTAL_COTIZACION} as total,
         ISNULL(JSON_QUERY((
           select isnull(pu.unidad, '${UNIDAD_GALONES}') as unidad, round(sum(iu.cantidad), 2) as cantidad
             from cotizacion_items iu
             left join productos pu on pu.id = iu.producto_id
            where iu.cotizacion_id = co.id
            group by isnull(pu.unidad, '${UNIDAD_GALONES}')
            order by case when isnull(pu.unidad, '${UNIDAD_GALONES}') = '${UNIDAD_GALONES}' then 0 else 1 end,
                     isnull(pu.unidad, '${UNIDAD_GALONES}')
              for json path
         )), '[]') as por_unidad,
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
                  i.cantidad, i.precio_unitario, ${SUBTOTAL("i")} as subtotal,
                  cast(i.venta_id as nvarchar(20)) as venta_id,
                  SWITCHOFFSET(i.creado_en, '+00:00') as creado_en,
                  JSON_QUERY((
                    select cast(pr.id as nvarchar(20)) as id, pr.nombre, pr.unidad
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
  por_unidad: unknown;
  total: unknown;
  [columna: string]: unknown;
}

/** Convierte `cliente`/`lineas`/`por_unidad` de texto JSON a objetos. */
function normalizarCotizacion(fila: FilaCotizacion): Record<string, unknown> {
  return {
    ...fila,
    total: Number(fila.total ?? 0),
    cliente: aJsonONulo(fila.cliente),
    lineas: aJsonOLista(fila.lineas),
    por_unidad: aJsonOLista(fila.por_unidad),
  };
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
  /** Cotizaciones con al menos una línea de este producto. */
  productoId?: string;
  /** Cliente, producto o nota; sin distinguir mayúsculas ni acentos. */
  busqueda?: string;
  /** Solo filtra el listado: el resumen lo ignora (las tarjetas cuentan todos los estados). */
  estado?: Estado;
}

/**
 * Filtros de cotizaciones, todos en el servidor: el listado y el resumen
 * comparten las mismas condiciones, salvo el estado, que solo acota la lista.
 */
function condicionesCotizaciones(filtro: FiltroCotizaciones, { conEstado }: { conEstado: boolean }): Condiciones {
  const c = new Condiciones();
  if (filtro.desde) c.agregar((n) => `co.fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) c.agregar((n) => `co.fecha <= ${n}`, filtro.hasta);
  if (filtro.clienteId) c.agregar((n) => `co.cliente_id = ${n}`, filtro.clienteId);
  if (filtro.productoId) {
    c.agregar(
      (n) => `exists (select 1 from cotizacion_items ip where ip.cotizacion_id = co.id and ip.producto_id = ${n})`,
      filtro.productoId,
    );
  }
  if (conEstado && filtro.estado) c.agregar((n) => `co.estado = ${n}`, filtro.estado);
  // Mismas columnas que filtraba el navegador: nota, cliente y productos de las líneas.
  const contiene = prepararBusqueda(filtro.busqueda, (valor) => c.marcador(valor));
  if (contiene) {
    c.partes.push(`(
      ${contiene("co.detalle")}
      or exists (select 1 from clientes cb where cb.id = co.cliente_id and ${contiene("cb.nombre")})
      or exists (select 1 from cotizacion_items ib
                   join productos pb on pb.id = ib.producto_id
                  where ib.cotizacion_id = co.id and ${contiene("pb.nombre")})
    )`);
  }
  return c;
}

export async function listarCotizaciones(filtro: FiltroCotizaciones & { limite: number }): Promise<unknown[]> {
  const c = condicionesCotizaciones(filtro, { conEstado: true });
  const limite = c.marcador(filtro.limite);
  const filas = await consultar<FilaCotizacion>(
    `${SELECT_COTIZACION}${c.where}
     order by co.fecha desc, co.creado_en desc
     offset 0 rows fetch next ${limite} rows only`,
    c.valores,
    "cargar las cotizaciones",
  );
  return filas.map(normalizarCotizacion);
}

/** Cuántas cotizaciones y por cuánto dinero. */
export interface CifraCotizaciones {
  cantidad: number;
  monto: number;
}

/**
 * Cifras de TODAS las cotizaciones del filtro (sin el tope del listado ni el
 * filtro de estado). Una cotización convertida en venta está aceptada, así
 * que `facturadas` es parte de `aceptadas`, y `por_facturar` es el resto.
 */
export interface ResumenCotizaciones {
  cotizadas: CifraCotizaciones;
  pendientes: CifraCotizaciones;
  aceptadas: CifraCotizaciones;
  rechazadas: CifraCotizaciones;
  facturadas: CifraCotizaciones;
  /** Aceptadas que aún no se convirtieron en venta. */
  por_facturar: CifraCotizaciones;
  /** Monto aceptado sobre el monto cotizado, sin redondear (el formato es de la pantalla); 0 si no hay nada cotizado. */
  porcentaje_aceptado: number;
}

const CIFRAS_RESUMEN = ["cotizadas", "pendientes", "aceptadas", "rechazadas", "facturadas", "por_facturar"] as const;

export async function resumirCotizaciones(filtro: FiltroCotizaciones): Promise<ResumenCotizaciones> {
  const c = condicionesCotizaciones(filtro, { conEstado: false });
  const cifra = (nombre: string, condicion: string) => `
            isnull(sum(case when ${condicion} then 1 else 0 end), 0) as ${nombre}_cantidad,
            round(isnull(sum(case when ${condicion} then t.total else 0 end), 0), 2) as ${nombre}_monto`;
  const fila = await consultarUno<Record<string, unknown>>(
    `select ${[
      cifra("cotizadas", "1 = 1"),
      cifra("pendientes", "co.estado = 'pendiente'"),
      cifra("aceptadas", "co.estado = 'aceptada'"),
      cifra("rechazadas", "co.estado = 'rechazada'"),
      cifra("facturadas", "t.convertida = 1"),
      cifra("por_facturar", "co.estado = 'aceptada' and t.convertida = 0"),
    ].join(",")}
       from cotizaciones co
      cross apply (
        select ${TOTAL_COTIZACION} as total,
               case when ${CONVERTIDA} then 1 else 0 end as convertida
      ) t${c.where}`,
    c.valores,
    "resumir las cotizaciones",
  );
  const leer = (nombre: string): CifraCotizaciones => ({
    cantidad: Number(fila?.[`${nombre}_cantidad`] ?? 0),
    monto: Number(fila?.[`${nombre}_monto`] ?? 0),
  });
  const [cotizadas, pendientes, aceptadas, rechazadas, facturadas, por_facturar] = CIFRAS_RESUMEN.map(leer) as [
    CifraCotizaciones, CifraCotizaciones, CifraCotizaciones, CifraCotizaciones, CifraCotizaciones, CifraCotizaciones,
  ];
  return {
    cotizadas,
    pendientes,
    aceptadas,
    rechazadas,
    facturadas,
    por_facturar,
    porcentaje_aceptado: cotizadas.monto > 0 ? (aceptadas.monto / cotizadas.monto) * 100 : 0,
  };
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

/**
 * Lee la cotización con `updlock` (nadie la convierte ni la anula mientras
 * tanto) y dice si ya está convertida: enlazada a una venta ella o cualquiera
 * de sus líneas.
 */
async function bloquearCotizacion(
  id: string,
  cliente: Ejecutor,
): Promise<{ cliente_id: string; convertida: number }> {
  const fila = await consultarUno<{ cliente_id: string; convertida: number }>(
    `select cast(co.cliente_id as nvarchar(20)) as cliente_id,
            case when co.venta_id is not null
                   or exists (select 1 from cotizacion_items i
                               where i.cotizacion_id = co.id and i.venta_id is not null)
                 then 1 else 0 end as convertida
       from cotizaciones co with (updlock, rowlock)
      where co.id = $1`,
    [id],
    "cargar la cotización",
    cliente,
  );
  if (!fila) throw new ErrorNoEncontrado("No se encontró la cotización.");
  return fila;
}

const MENSAJE_CONGELADA = "Esta cotización ya se convirtió en venta y no se puede modificar.";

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
    if ((await bloquearCotizacion(id, cliente)).convertida) throw new ErrorConflicto(MENSAJE_CONGELADA);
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
  return transaccion(async (cliente) => {
    if ((await bloquearCotizacion(id, cliente)).convertida) throw new ErrorConflicto(MENSAJE_CONGELADA);
    return consultarUno(
      `update cotizaciones set estado = $1 output ${COLUMNAS_COTIZACION_INSERTADA} where id = $2`,
      [estado, id],
      "cambiar el estado de la cotización",
      cliente,
    );
  }, "cambiar el estado de la cotización");
}

/** Las líneas se borran en cascada (lo define la base). */
export async function eliminarCotizacion(id: string): Promise<void> {
  await transaccion(async (cliente) => {
    if ((await bloquearCotizacion(id, cliente)).convertida) {
      throw new ErrorConflicto("Esta cotización ya se convirtió en venta. Anula primero la conversión.");
    }
    await consultar("delete from cotizaciones where id = $1", [id], "eliminar la cotización", cliente);
  }, "eliminar la cotización");
}

// --- Conversión en venta -------------------------------------------------------

export interface LineaConversion {
  lineaId: string;
  loteCompraId: string;
  cantidad: number;
  precioUnitario: number;
}

export interface DatosConversion {
  fecha: string;
  numeroFactura: string | null;
  lineas: LineaConversion[];
}

/**
 * Convierte la cotización en ventas, todo en una sola transacción: una venta
 * por línea cotizada (cada una contra el lote de su producto, con el mismo
 * bloqueo y control de existencia que una venta normal), cada línea enlazada a
 * su venta y la cotización aceptada y enlazada a la primera. Si cualquier paso
 * falla, no queda nada hecho: ni ventas, ni existencia descontada, ni enlaces.
 *
 * Los errores de cada línea usan la clave `lineas.<índice>.<campo>`, el
 * índice de la línea en la cotización, como el formulario de conversión.
 */
export async function convertirCotizacion(
  id: string,
  datos: DatosConversion,
): Promise<{ cotizacion: unknown; ventas: FilaVentaInsertada[] }> {
  return transaccion(async (cliente) => {
    const cotizacion = await bloquearCotizacion(id, cliente);
    if (cotizacion.convertida) throw new ErrorConflicto("Esta cotización ya tiene ventas asociadas.");

    const items = await consultar<{ id: number; producto_id: string }>(
      `select id, cast(producto_id as nvarchar(20)) as producto_id
         from cotizacion_items with (updlock, rowlock)
        where cotizacion_id = $1 order by id`,
      [id],
      "cargar las líneas de la cotización",
      cliente,
    );

    // Primero se valida todo, para devolver todos los errores juntos.
    const campos: Record<string, string> = {};
    if (!datos.fecha || !esFechaValida(datos.fecha)) campos.fecha = "Indica una fecha válida.";
    if (items.length === 0) campos.lineas = "La cotización no tiene productos que facturar.";
    const porId = new Map(datos.lineas.map((linea) => [String(linea.lineaId), linea]));
    const ventas = items.map((item, indice) => {
      const conversion = porId.get(String(item.id));
      if (!conversion) {
        campos[`lineas.${indice}.loteCompraId`] = "Falta indicar de qué lote sale este producto.";
        return null;
      }
      try {
        return validarNuevaVenta(
          {
            loteCompraId: conversion.loteCompraId,
            clienteId: cotizacion.cliente_id,
            fecha: datos.fecha,
            numeroFactura: datos.numeroFactura,
            cantidad: conversion.cantidad,
            precioUnitario: conversion.precioUnitario,
            detalle: null,
          },
          `lineas.${indice}.`,
        );
      } catch (error) {
        if (!(error instanceof ErrorValidacion)) throw error;
        Object.assign(campos, error.campos);
        return null;
      }
    });
    if (Object.keys(campos).length > 0) {
      throw new ErrorValidacion("Revisa los datos de la conversión.", campos);
    }

    const emitidas: FilaVentaInsertada[] = [];
    for (const [indice, item] of items.entries()) {
      const venta = await registrarVentaEn(cliente, ventas[indice]!, {
        prefijo: `lineas.${indice}.`,
        productoEsperado: item.producto_id,
      });
      await consultar(
        "update cotizacion_items set venta_id = $1 where id = $2",
        [venta.id, item.id],
        "enlazar la línea con su venta",
        cliente,
      );
      emitidas.push(venta);
    }

    const fila = await consultarUno(
      `update cotizaciones set estado = 'aceptada', venta_id = $1
        output ${COLUMNAS_COTIZACION_INSERTADA}
        where id = $2`,
      [emitidas[0]!.id, id],
      "enlazar la cotización con sus ventas",
      cliente,
    );
    return { cotizacion: fila, ventas: emitidas };
  }, "convertir la cotización en venta");
}

/** «la venta de Diesel» / «las ventas de Diesel y Aceite». */
function ventasDe(productos: string[]): string {
  const unicos = [...new Set(productos)];
  const lista =
    unicos.length > 1 ? `${unicos.slice(0, -1).join(", ")} y ${unicos.at(-1)}` : (unicos[0] ?? "");
  return productos.length > 1 ? `las ventas de ${lista} ya tienen` : `la venta de ${lista} ya tiene`;
}

/**
 * Deshace la conversión en una sola transacción: quita los enlaces, anula las
 * ventas (devolviendo su existencia a cada lote) y deja la cotización en
 * estado pendiente para poder corregirla.
 *
 * No se permite si alguna de esas ventas ya tiene abonos de cliente: primero
 * hay que borrar esos abonos en Cobros.
 */
export async function anularConversion(id: string): Promise<unknown> {
  return transaccion(async (cliente) => {
    const cotizacion = await bloquearCotizacion(id, cliente);
    if (!cotizacion.convertida) {
      throw new ErrorConflicto("Esta cotización no está convertida en venta.");
    }

    const ventas = await consultar<{ id: string; producto: string; con_cobros: number }>(
      `select cast(v.id as nvarchar(20)) as id, isnull(pr.nombre, 'producto') as producto,
              case when ${VENTA_CON_COBROS} then 1 else 0 end as con_cobros
         from ventas v with (updlock, rowlock)
         left join lotes_compra l on l.id = v.lote_compra_id
         left join productos pr on pr.id = l.producto_id
        where v.id in (select i.venta_id from cotizacion_items i
                        where i.cotizacion_id = $1 and i.venta_id is not null
                       union
                       select co.venta_id from cotizaciones co
                        where co.id = $1 and co.venta_id is not null)
        order by v.id`,
      [id],
      "cargar las ventas de la cotización",
      cliente,
    );

    const conCobros = ventas.filter((venta) => venta.con_cobros);
    if (conCobros.length > 0) {
      throw new ErrorConflicto(
        `No se puede anular la conversión: ${ventasDe(conCobros.map((v) => v.producto))} ` +
          "abonos de cliente. Borra primero esos abonos en Cobros y vuelve a intentarlo.",
      );
    }

    await consultar(
      "update cotizacion_items set venta_id = null where cotizacion_id = $1",
      [id],
      "quitar el enlace de las líneas",
      cliente,
    );
    const fila = await consultarUno(
      `update cotizaciones set venta_id = null, estado = 'pendiente'
        output ${COLUMNAS_COTIZACION_INSERTADA}
        where id = $1`,
      [id],
      "devolver la cotización a pendiente",
      cliente,
    );
    for (const venta of ventas) await anularVentaEn(cliente, venta.id);
    return fila;
  }, "anular la conversión");
}
