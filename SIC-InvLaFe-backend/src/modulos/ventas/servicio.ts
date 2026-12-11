import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import { MAXIMO_IMPORTE, TEXTO_MAXIMO_IMPORTE, redondear2, revisarImporte } from "../../compartido/consultas.js";
import { aJsonONulo } from "../../infraestructura/db/filas.js";
import { consultar, consultarUno, transaccion, type Ejecutor } from "../../infraestructura/db/pool.js";
import { esFechaValida } from "../../compartido/validacion.js";
import { COLUMNAS_DERIVADAS_LOTE } from "../compras/servicio.js";

/**
 * Ventas (despachos a clientes) y sus cobros.
 *
 * Igual que en compras, las lecturas devuelven las filas con la forma que
 * entregaba Supabase, para que el frontend reutilice sus conversiones y sus
 * cálculos de saldo y estado de cobro.
 *
 * `ventas.id`, `lote_compra_id`, `cliente_id` y `pagos_cliente.venta_id` se
 * castean a texto: a diferencia de `compras`/`pagos_proveedor`, `ventas`
 * siempre fue uuid y migró a `INT IDENTITY` como el resto.
 */

/** Venta + cliente + lote (con producto, compra y proveedor). */
const SELECT_VENTA = `
  select cast(v.id as nvarchar(20)) as id,
         cast(v.lote_compra_id as nvarchar(20)) as lote_compra_id,
         cast(v.cliente_id as nvarchar(20)) as cliente_id,
         v.fecha, v.numero_factura, v.cantidad, v.precio_unitario, v.valor_total,
         v.saldo_pendiente, v.creado_en, v.detalle,
         JSON_QUERY((
           select cast(cl.id as nvarchar(20)) as id, cl.nombre, cl.telefono,
                  SWITCHOFFSET(cl.creado_en, '+00:00') as creado_en
             from clientes cl
            where cl.id = v.cliente_id
              for json path, without_array_wrapper, include_null_values
         )) as cliente,
         -- NULL si el lote no existiera (no debería pasar: lote_compra_id es
         -- obligatorio), igual que el case when l.id is null de antes.
         JSON_QUERY((
           select cast(l.id as nvarchar(20)) as id,
                  cast(l.producto_id as nvarchar(20)) as producto_id,
                  l.cantidad_comprada, l.precio_unitario, l.cantidad_disponible,
                  SWITCHOFFSET(l.creado_en, '+00:00') as creado_en, l.compra_id,
                  ${COLUMNAS_DERIVADAS_LOTE},
                  JSON_QUERY((
                    select cast(pr.id as nvarchar(20)) as id, pr.nombre
                      from productos pr
                     where pr.id = l.producto_id
                       for json path, without_array_wrapper, include_null_values
                  )) as producto,
                  JSON_QUERY((
                    select cc.id, cast(cc.proveedor_id as nvarchar(20)) as proveedor_id, cc.fecha,
                           cc.numero_factura, cc.valor_factura,
                           SWITCHOFFSET(cc.creado_en, '+00:00') as creado_en,
                           JSON_QUERY((
                             select cast(p.id as nvarchar(20)) as id, p.nombre, p.telefono,
                                    SWITCHOFFSET(p.creado_en, '+00:00') as creado_en
                               from proveedores p
                              where p.id = cc.proveedor_id
                                for json path, without_array_wrapper, include_null_values
                           )) as proveedor
                      from compras cc
                     where cc.id = l.compra_id
                       for json path, without_array_wrapper, include_null_values
                  )) as compra
             from lotes_compra l
            where l.id = v.lote_compra_id
              for json path, without_array_wrapper, include_null_values
         )) as lote
    from ventas v`;

interface FilaVenta {
  cliente: unknown;
  lote: unknown;
  [columna: string]: unknown;
}

/** Convierte `cliente`/`lote` de texto JSON a objetos. */
function normalizarVenta(fila: FilaVenta): Record<string, unknown> {
  return { ...fila, cliente: aJsonONulo(fila.cliente), lote: aJsonONulo(fila.lote) };
}

/** Columnas propias de `ventas` para un `OUTPUT`, con los ids ya casteados a texto. */
const COLUMNAS_VENTA_INSERTADA = `
  cast(inserted.id as nvarchar(20)) as id,
  cast(inserted.lote_compra_id as nvarchar(20)) as lote_compra_id,
  cast(inserted.cliente_id as nvarchar(20)) as cliente_id,
  inserted.fecha, inserted.numero_factura, inserted.cantidad, inserted.precio_unitario,
  inserted.valor_total, inserted.saldo_pendiente, inserted.creado_en, inserted.detalle`;

class Condiciones {
  readonly partes: string[] = [];
  readonly valores: unknown[] = [];

  agregar(sql: (n: string) => string, valor: unknown): void {
    this.valores.push(valor);
    this.partes.push(sql(`$${this.valores.length}`));
  }

  get where(): string {
    return this.partes.length ? ` where ${this.partes.join(" and ")}` : "";
  }

  marcador(valor: unknown): string {
    this.valores.push(valor);
    return `$${this.valores.length}`;
  }
}

// --- Ventas --------------------------------------------------------------------

export interface FiltroVentas {
  desde?: string;
  hasta?: string;
  clienteId?: string;
  loteCompraId?: string;
  soloConSaldo: boolean;
  limite: number;
}

export async function listarVentas(filtro: FiltroVentas): Promise<unknown[]> {
  const c = new Condiciones();
  if (filtro.desde) c.agregar((n) => `v.fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) c.agregar((n) => `v.fecha <= ${n}`, filtro.hasta);
  if (filtro.clienteId) c.agregar((n) => `v.cliente_id = ${n}`, filtro.clienteId);
  if (filtro.loteCompraId) c.agregar((n) => `v.lote_compra_id = ${n}`, filtro.loteCompraId);
  if (filtro.soloConSaldo) c.partes.push("v.saldo_pendiente > 0");

  const limite = c.marcador(filtro.limite);
  const filas = await consultar<FilaVenta>(
    `${SELECT_VENTA}${c.where}
     order by v.fecha desc, v.creado_en desc
     offset 0 rows fetch next ${limite} rows only`,
    c.valores,
    "cargar las ventas",
  );
  return filas.map(normalizarVenta);
}

/** Ventas de uno o varios lotes, de la más antigua a la más reciente (cuadre de galones). */
export async function listarVentasPorLotes(loteIds: string[]): Promise<unknown[]> {
  if (loteIds.length === 0) return [];
  const filas = await consultar<FilaVenta>(
    `${SELECT_VENTA}
      where v.lote_compra_id in (select cast(value as int) from openjson($1))
      order by v.fecha asc, v.creado_en asc`,
    [JSON.stringify(loteIds)],
    "cargar las ventas de los lotes",
  );
  return filas.map(normalizarVenta);
}

export async function obtenerVenta(id: string): Promise<unknown | null> {
  const fila = await consultarUno<FilaVenta>(
    `${SELECT_VENTA} where v.id = $1`,
    [id],
    "cargar la venta",
  );
  return fila ? normalizarVenta(fila) : null;
}

export interface NuevaVenta {
  loteCompraId: string;
  clienteId: string;
  fecha: string;
  numeroFactura: string | null;
  cantidad: number;
  precioUnitario: number;
  detalle: string | null;
}

/** Margen para comparar la cantidad con la existencia, igual que el formulario. */
const MARGEN_CANTIDAD = 0.0001;

/** Largo de `ventas.numero_factura` en la base. */
const MAXIMO_NUMERO_FACTURA = 100;

/**
 * Mismas reglas y mensajes que `validarNuevaVenta` del frontend, salvo la de
 * existencia, que se revisa dentro de la transacción con el lote bloqueado.
 *
 * `prefijo` antepone una ruta a las claves de campo: la conversión de una
 * cotización valida cada línea como `lineas.<índice>.`.
 */
export function validarNuevaVenta(datos: NuevaVenta, prefijo = ""): NuevaVenta {
  const campos: Record<string, string> = {};
  if (!datos.loteCompraId) campos[`${prefijo}loteCompraId`] = "Selecciona el lote del que sale el producto.";
  if (!datos.clienteId) campos.clienteId = "Selecciona el cliente.";
  if (!datos.fecha || !esFechaValida(datos.fecha)) campos.fecha = "Indica una fecha válida.";
  const numeroFactura = datos.numeroFactura?.trim() || null;
  if (numeroFactura && numeroFactura.length > MAXIMO_NUMERO_FACTURA) {
    campos.numeroFactura = `El número de factura no puede pasar de ${MAXIMO_NUMERO_FACTURA} caracteres.`;
  }

  const { valor: cantidad, error: errorCantidad } = revisarImporte(datos.cantidad, "La cantidad");
  if (errorCantidad) campos[`${prefijo}cantidad`] = errorCantidad;
  const { valor: precioUnitario, error: errorPrecio } = revisarImporte(
    datos.precioUnitario,
    "El precio unitario",
  );
  if (errorPrecio) campos[`${prefijo}precioUnitario`] = errorPrecio;
  if (!errorCantidad && !errorPrecio && redondear2(cantidad * precioUnitario) > MAXIMO_IMPORTE) {
    campos[`${prefijo}precioUnitario`] = `El total de la venta no puede pasar de ${TEXTO_MAXIMO_IMPORTE}.`;
  }

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos de la venta.", campos);
  }
  return {
    ...datos,
    numeroFactura,
    detalle: datos.detalle?.trim() || null,
    cantidad,
    precioUnitario,
  };
}

/**
 * Descuenta la existencia del lote e inserta la venta, dentro de la
 * transacción que recibe. `datos` ya viene validado por `validarNuevaVenta`.
 *
 * El lote se lee con `updlock`, así dos ventas simultáneas del mismo lote se
 * turnan y la segunda ve la existencia que dejó la primera: el inventario
 * nunca queda en negativo. El valor total lo calcula el servidor.
 *
 * Con `productoEsperado`, además exige que el lote sea de ese producto (lo usa
 * la conversión: cada línea cotizada sale de un lote de su mismo producto).
 */
export async function registrarVentaEn(
  cliente: Ejecutor,
  datos: NuevaVenta,
  { prefijo = "", productoEsperado }: { prefijo?: string; productoEsperado?: string } = {},
): Promise<FilaVentaInsertada> {
  const lote = await consultarUno<{ cantidad_disponible: number; producto_id: string }>(
    `select cantidad_disponible, cast(producto_id as nvarchar(20)) as producto_id
       from lotes_compra with (updlock, rowlock) where id = $1`,
    [datos.loteCompraId],
    "cargar el lote de compra",
    cliente,
  );
  if (!lote) {
    if (prefijo) {
      throw new ErrorValidacion("Revisa los datos de la conversión.", {
        [`${prefijo}loteCompraId`]: "No se encontró el lote de compra.",
      });
    }
    throw new ErrorNoEncontrado("No se encontró el lote de compra.");
  }
  if (productoEsperado !== undefined && lote.producto_id !== productoEsperado) {
    throw new ErrorValidacion("Revisa los datos de la conversión.", {
      [`${prefijo}loteCompraId`]: "Ese lote no es del producto cotizado.",
    });
  }

  const existeCliente = await consultarUno(
    "select 1 as existe from clientes where id = $1",
    [datos.clienteId],
    "cargar el cliente",
    cliente,
  );
  if (!existeCliente) {
    throw new ErrorValidacion("Revisa los datos de la venta.", { clienteId: "Selecciona el cliente." });
  }

  const disponible = Number(lote.cantidad_disponible);
  if (datos.cantidad > disponible + MARGEN_CANTIDAD) {
    throw new ErrorValidacion("Revisa los datos de la venta.", {
      [`${prefijo}cantidad`]: `El lote solo tiene ${disponible} disponibles.`,
    });
  }

  await consultar(
    "update lotes_compra set cantidad_disponible = $1 where id = $2",
    [redondear2(disponible - datos.cantidad), datos.loteCompraId],
    "descontar la existencia del lote",
    cliente,
  );

  const fila = await consultarUno<FilaVentaInsertada>(
    `insert into ventas
       (lote_compra_id, cliente_id, fecha, numero_factura, cantidad, precio_unitario,
        valor_total, saldo_pendiente, detalle)
     output ${COLUMNAS_VENTA_INSERTADA}
     values ($1, $2, $3, $4, $5, $6, $7, $7, $8)`,
    [
      datos.loteCompraId,
      datos.clienteId,
      datos.fecha,
      datos.numeroFactura,
      datos.cantidad,
      datos.precioUnitario,
      redondear2(datos.cantidad * datos.precioUnitario),
      datos.detalle,
    ],
    "registrar la venta",
    cliente,
  );
  return fila!;
}

export interface FilaVentaInsertada {
  id: string;
  [columna: string]: unknown;
}

/** Registra la venta y descuenta la existencia del lote en una sola transacción. */
export async function crearVenta(entrada: NuevaVenta): Promise<unknown> {
  const datos = validarNuevaVenta(entrada);
  return transaccion(
    (cliente) => registrarVentaEn(cliente, datos),
    "registrar la venta y descontar la existencia",
  );
}

/** Mensaje cuando una venta ya tiene cobros y por eso no se puede anular. */
export const MENSAJE_VENTA_CON_ABONOS =
  "La venta tiene abonos registrados. Elimina primero los abonos del cliente.";

/**
 * Condición SQL «la venta `v` ya tiene cobros»: misma regla que el formulario
 * (lo cobrado es `valor_total − saldo_pendiente`), o cualquier abono suyo.
 */
export const VENTA_CON_COBROS = `(
  round(case when v.valor_total > v.saldo_pendiente
             then v.valor_total - v.saldo_pendiente else 0 end, 2) > 0
  or exists (select 1 from pagos_cliente p where p.venta_id = v.id))`;

/**
 * Borra la venta y devuelve su cantidad al lote, dentro de la transacción que
 * recibe. No se permite si ya tiene cobros; si una cotización la tiene
 * enlazada, la base lo impide y responde 409.
 */
export async function anularVentaEn(cliente: Ejecutor, id: string): Promise<void> {
  const venta = await consultarUno<{ lote_compra_id: string; cantidad: number; con_cobros: number }>(
    `select cast(v.lote_compra_id as nvarchar(20)) as lote_compra_id, v.cantidad,
            case when ${VENTA_CON_COBROS} then 1 else 0 end as con_cobros
       from ventas v with (updlock, rowlock)
      where v.id = $1`,
    [id],
    "cargar la venta",
    cliente,
  );
  if (!venta) throw new ErrorNoEncontrado("No se encontró la venta.");
  if (venta.con_cobros) throw new ErrorConflicto(MENSAJE_VENTA_CON_ABONOS);

  await consultar("delete from ventas where id = $1", [id], "eliminar la venta", cliente);
  await consultar(
    "update lotes_compra set cantidad_disponible = round(cantidad_disponible + $1, 2) where id = $2",
    [venta.cantidad, venta.lote_compra_id],
    "devolver la existencia al lote",
    cliente,
  );
}

/** Anula la venta y devuelve su cantidad al lote en una sola transacción. */
export async function eliminarVenta(id: string): Promise<void> {
  await transaccion((cliente) => anularVentaEn(cliente, id), "anular la venta y devolver la existencia");
}

// --- Pagos de clientes ---------------------------------------------------------

export async function listarPagosDeVenta(ventaId: string): Promise<unknown[]> {
  return consultar(
    `select cast(id as nvarchar(20)) as id, fecha, monto, creado_en,
            cast(venta_id as nvarchar(20)) as venta_id
       from pagos_cliente where venta_id = $1 order by fecha desc, creado_en desc`,
    [ventaId],
    "cargar los abonos de la venta",
  );
}

export interface FiltroPagosEnRango {
  desde?: string;
  hasta?: string;
  ventaIds?: string[];
}

export async function listarPagosEnRango(filtro: FiltroPagosEnRango): Promise<unknown[]> {
  if (filtro.ventaIds && filtro.ventaIds.length === 0) return [];

  const c = new Condiciones();
  if (filtro.desde) c.agregar((n) => `fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) c.agregar((n) => `fecha <= ${n}`, filtro.hasta);
  if (filtro.ventaIds) {
    c.agregar(
      (n) => `venta_id in (select cast(value as int) from openjson(${n}))`,
      JSON.stringify(filtro.ventaIds),
    );
  }

  return consultar(
    `select cast(id as nvarchar(20)) as id, fecha, monto, creado_en,
            cast(venta_id as nvarchar(20)) as venta_id
       from pagos_cliente${c.where} order by fecha asc, creado_en asc`,
    c.valores,
    "cargar los abonos del periodo",
  );
}

/**
 * Registra el abono y descuenta su monto del saldo de la venta en una sola
 * transacción: o quedan las dos cosas hechas, o ninguna. Antes el frontend
 * orquestaba esto en dos llamadas (descontar-saldo y después crear el
 * abono, con una restitución "best-effort" si la segunda fallaba), lo que
 * dejaba el saldo descuadrado si esa restitución también fallaba.
 *
 * Lee el saldo actual dentro de la propia transacción y lo usa para el
 * bloqueo optimista (mismo patrón que `eliminarPagoCliente`): si otra
 * escritura cambió el saldo justo en medio, se revierte todo.
 */
export async function crearPagoCliente(datos: {
  ventaId: string;
  fecha: string;
  monto: number;
}): Promise<unknown> {
  return transaccion(async (cliente) => {
    const venta = await consultarUno<{ saldo_pendiente: number }>(
      "select saldo_pendiente from ventas where id = $1",
      [datos.ventaId],
      "cargar la venta",
      cliente,
    );
    if (!venta) throw new ErrorNoEncontrado("No se encontró la venta.");

    const saldoActual = Number(venta.saldo_pendiente);
    const nuevoSaldo = redondear2(saldoActual - datos.monto);
    if (nuevoSaldo < 0) {
      throw new ErrorValidacion("Revisa los datos del abono.", {
        monto: `El abono no puede superar el saldo pendiente de ${saldoActual.toFixed(2)}.`,
      });
    }

    const actualizada = await consultar(
      `update ventas set saldo_pendiente = $1
        output inserted.id
        where id = $2 and saldo_pendiente = $3`,
      [nuevoSaldo, datos.ventaId, saldoActual],
      "actualizar el saldo de la venta",
      cliente,
    );
    if (actualizada.length === 0) {
      throw new ErrorConflicto(
        "El saldo de la venta cambió mientras registrabas el abono. " +
          "Ya se actualizó; revisa el saldo y vuelve a intentar.",
      );
    }

    return consultarUno(
      `insert into pagos_cliente (venta_id, fecha, monto)
       output cast(inserted.id as nvarchar(20)) as id, inserted.fecha, inserted.monto,
              inserted.creado_en, cast(inserted.venta_id as nvarchar(20)) as venta_id
       values ($1, $2, $3)`,
      [datos.ventaId, datos.fecha, datos.monto],
      "registrar el abono del cliente",
      cliente,
    );
  }, "registrar el abono y actualizar el saldo");
}

/**
 * Borra el abono y restituye su monto al saldo de la venta en una sola
 * transacción: o quedan las dos cosas hechas, o ninguna. Hacerlo en dos
 * llamadas separadas (como hacía antes el frontend) deja el saldo
 * descuadrado si la segunda falla, o si alguien llama al endpoint de borrar
 * sin la de restituir.
 *
 * El bloqueo optimista es el mismo patrón que `crearPagoCliente`: el UPDATE
 * solo aplica si el saldo sigue siendo el que se leyó dentro de esta misma
 * transacción. Si no aplica (alguien más lo cambió justo en medio), se
 * revierte todo, incluido el borrado del abono.
 */
export async function eliminarPagoCliente(id: string): Promise<void> {
  await transaccion(async (cliente) => {
    const pago = await consultarUno<{ venta_id: string; monto: number }>(
      "select cast(venta_id as nvarchar(20)) as venta_id, monto from pagos_cliente where id = $1",
      [id],
      "cargar el abono",
      cliente,
    );
    if (!pago) throw new ErrorNoEncontrado("No se encontró el abono.");

    const borradas = await consultar(
      "delete from pagos_cliente output deleted.id where id = $1",
      [id],
      "eliminar el abono",
      cliente,
    );
    if (borradas.length === 0) throw new ErrorNoEncontrado("No se encontró el abono.");

    const venta = await consultarUno<{ saldo_pendiente: number; valor_total: number }>(
      "select saldo_pendiente, valor_total from ventas where id = $1",
      [pago.venta_id],
      "cargar la venta del abono",
      cliente,
    );
    if (!venta) throw new ErrorNoEncontrado("No se encontró la venta del abono.");

    const saldoRestituido = redondear2(Number(venta.saldo_pendiente) + Number(pago.monto));
    if (saldoRestituido > Number(venta.valor_total)) {
      throw new ErrorConflicto(
        "El saldo resultante superaría el valor total de la venta. No se eliminó el abono.",
      );
    }

    const actualizada = await consultar(
      `update ventas set saldo_pendiente = $1
        output inserted.id
        where id = $2 and saldo_pendiente = $3`,
      [saldoRestituido, pago.venta_id, venta.saldo_pendiente],
      "restituir el saldo de la venta",
      cliente,
    );
    if (actualizada.length === 0) {
      throw new ErrorConflicto(
        "El saldo de la venta cambió mientras se eliminaba el abono. Intenta de nuevo.",
      );
    }
  }, "eliminar el abono y restituir el saldo");
}
