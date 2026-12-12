import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import { prepararBusqueda } from "../../compartido/busqueda.js";
import { formatearMonto, redondear2, revisarImporte } from "../../compartido/consultas.js";
import { esFechaValida } from "../../compartido/validacion.js";
import { aJsonONulo, aJsonOLista } from "../../infraestructura/db/filas.js";
import { consultar, consultarUno, transaccion } from "../../infraestructura/db/pool.js";

/**
 * Compras, lotes (líneas de compra) y pagos a proveedores.
 *
 * Las lecturas devuelven las filas en snake_case y con las relaciones anidadas
 * (`FOR JSON PATH`), como siempre. Desde que el backend hace los cálculos,
 * cada compra trae además sus cifras (pagado, saldo, estado de pago, totales
 * de las líneas) y cada línea las suyas (despachado, valor): el frontend solo
 * las muestra.
 *
 * Los ids de `proveedores`, `productos` y `lotes_compra` se castean a texto
 * en el propio SQL: migraron de uuid a `INT IDENTITY`, pero el contrato con
 * el frontend sigue siendo texto. `compras.id` y `lotes_compra.compra_id` NO
 * se castean: esos siempre fueron numéricos, incluso con Postgres.
 */

/** Tolerancia de los montos: por debajo de medio centavo se considera cero. */
const TOLERANCIA_MONTO = 0.005;

/** Tope de líneas por compra: guarda del formulario, igual que en el frontend. */
export const MAXIMO_LINEAS_COMPRA = 30;

// --- Consultas base ------------------------------------------------------------

/**
 * Cifras que se derivan de cada línea (alias `l`). Las usan todas las consultas
 * que devuelven lotes —compras, lotes sueltos, cuadre y ventas— para que la
 * regla viva en un solo lugar.
 */
export const COLUMNAS_DERIVADAS_LOTE = `
  round(case when l.cantidad_comprada > l.cantidad_disponible
             then l.cantidad_comprada - l.cantidad_disponible else 0 end, 2) as cantidad_despachada,
  round(l.cantidad_comprada * l.precio_unitario, 2) as valor_linea`;

/**
 * Cifras de cada compra (alias `c`), calculadas en SQL. Mismas reglas que
 * usaba el frontend: el saldo es el valor de la factura menos los abonos, sin
 * bajar de cero; «pagado» admite medio centavo de tolerancia.
 */
const CIFRAS_COMPRA = `
  outer apply (
    select round(isnull(sum(pg.monto), 0), 2) as pagado
      from pagos_proveedor pg
     where pg.compra_id = c.id
  ) pagos
  outer apply (
    select isnull(sum(round(l.cantidad_comprada * l.precio_unitario, 2)), 0) as valor,
           isnull(sum(l.cantidad_comprada), 0) as comprado,
           isnull(sum(l.cantidad_disponible), 0) as disponible
      from lotes_compra l
     where l.compra_id = c.id
  ) lineas
  outer apply (
    select count(distinct pu.unidad) as cuantas, max(pu.unidad) as unidad
      from lotes_compra lu
      join productos pu on pu.id = lu.producto_id
     where lu.compra_id = c.id
  ) unidades
  cross apply (
    select pagos.pagado as total_pagado,
           round(case when c.valor_factura > pagos.pagado
                      then c.valor_factura - pagos.pagado else 0 end, 2) as saldo_pendiente,
           case when abs(pagos.pagado) < ${TOLERANCIA_MONTO} then 'pendiente'
                when pagos.pagado >= c.valor_factura - ${TOLERANCIA_MONTO} then 'pagado'
                else 'parcial' end as estado_pago,
           round(lineas.valor, 2) as total_lineas,
           round(lineas.comprado, 2) as total_comprado,
           round(lineas.disponible, 2) as total_disponible,
           unidades.cuantas as unidades_distintas,
           unidades.unidad as unidad_unica
  ) cifras`;

/**
 * Cantidades de una factura por unidad (galones primero): una factura con
 * diésel y aceite no suma galones con cajas, se muestra «300 gal · 20 cajas».
 */
export const POR_UNIDAD_COMPRA = (compra: string) => `ISNULL(JSON_QUERY((
           select pu.unidad,
                  round(sum(lu.cantidad_comprada), 2) as comprado,
                  round(sum(lu.cantidad_disponible), 2) as disponible
             from lotes_compra lu
             join productos pu on pu.id = lu.producto_id
            where lu.compra_id = ${compra}
            group by pu.unidad
            order by case when pu.unidad = 'gal' then 0 else 1 end, pu.unidad
              for json path
         )), '[]')`;

/** Compra + proveedor + líneas (con su producto) + sus cifras. */
const SELECT_COMPRA = `
  select c.id, cast(c.proveedor_id as nvarchar(20)) as proveedor_id, c.fecha,
         c.numero_factura, c.valor_factura, c.creado_en,
         cifras.total_pagado, cifras.saldo_pendiente, cifras.estado_pago,
         cifras.total_lineas,
         ${POR_UNIDAD_COMPRA("c.id")} as por_unidad,
         cast(case when abs(c.valor_factura - cifras.total_lineas) > ${TOLERANCIA_MONTO}
                   then 1 else 0 end as bit) as difiere_de_factura,
         JSON_QUERY((
           select cast(p.id as nvarchar(20)) as id, p.nombre, p.telefono,
                  SWITCHOFFSET(p.creado_en, '+00:00') as creado_en
             from proveedores p
            where p.id = c.proveedor_id
              for json path, without_array_wrapper, include_null_values
         )) as proveedor,
         ISNULL(JSON_QUERY((
           select cast(l.id as nvarchar(20)) as id,
                  cast(l.producto_id as nvarchar(20)) as producto_id,
                  l.cantidad_comprada, l.precio_unitario, l.cantidad_disponible,
                  SWITCHOFFSET(l.creado_en, '+00:00') as creado_en, l.compra_id,
                  ${COLUMNAS_DERIVADAS_LOTE},
                  JSON_QUERY((
                    select cast(pr.id as nvarchar(20)) as id, pr.nombre, pr.unidad
                      from productos pr
                     where pr.id = l.producto_id
                       for json path, without_array_wrapper, include_null_values
                  )) as producto
             from lotes_compra l
            where l.compra_id = c.id
            order by l.creado_en
              for json path, include_null_values
         )), '[]') as lineas
    from compras c
    ${CIFRAS_COMPRA}`;

/** Línea + producto + su compra (con el proveedor dentro). */
export const SELECT_LOTE = `
  select cast(l.id as nvarchar(20)) as id, cast(l.producto_id as nvarchar(20)) as producto_id,
         l.cantidad_comprada, l.precio_unitario, l.cantidad_disponible, l.creado_en, l.compra_id,
         ${COLUMNAS_DERIVADAS_LOTE},
         JSON_QUERY((
           select cast(pr.id as nvarchar(20)) as id, pr.nombre, pr.unidad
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
    join compras c on c.id = l.compra_id`;

interface FilaCompra {
  proveedor: unknown;
  lineas: unknown;
  por_unidad: unknown;
  difiere_de_factura: unknown;
  [columna: string]: unknown;
}

/** Convierte `proveedor`/`lineas` de texto JSON a objetos. */
function normalizarCompra(fila: FilaCompra): Record<string, unknown> {
  return {
    ...fila,
    difiere_de_factura: Boolean(fila.difiere_de_factura),
    proveedor: aJsonONulo(fila.proveedor),
    lineas: aJsonOLista(fila.lineas),
    por_unidad: aJsonOLista(fila.por_unidad),
  };
}

export interface FilaLote {
  producto: unknown;
  compra: unknown;
  [columna: string]: unknown;
}

/** Convierte `producto`/`compra` de texto JSON a objetos. */
export function normalizarLote(fila: FilaLote): Record<string, unknown> {
  return {
    ...fila,
    producto: aJsonONulo(fila.producto),
    compra: aJsonONulo(fila.compra),
  };
}

/**
 * Arma un `where` con los filtros que vengan. Cada valor viaja como parámetro
 * ($1, $2…), nunca pegado al texto del SQL.
 */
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

  /** Agrega el valor y devuelve su marcador, para `limit $n`. */
  marcador(valor: unknown): string {
    this.valores.push(valor);
    return `$${this.valores.length}`;
  }
}

// --- Compras -------------------------------------------------------------------

export type EstadoPago = "pendiente" | "parcial" | "pagado";

export interface FiltroCompras {
  desde?: string;
  hasta?: string;
  proveedorId?: string;
  /** Facturas que traen este producto (la factura se devuelve entera). */
  productoId?: string;
  /** Facturas que traen alguno de estos productos; lo usa Control de aceite. */
  productoIds?: string[];
  estadoPago?: EstadoPago;
  /** Factura, proveedor o producto; sin distinguir mayúsculas ni acentos. */
  busqueda?: string;
}

/**
 * Filtros de compras, todos en el servidor. El de producto no recorta la
 * factura: decide si entra o no, así que en Control de aceite se sigue viendo
 * qué más venía en el mismo camión.
 */
function condicionesCompras(
  filtro: FiltroCompras,
  { conFechas = true }: { conFechas?: boolean } = {},
): Condiciones {
  const c = new Condiciones();
  if (conFechas && filtro.desde) c.agregar((n) => `c.fecha >= ${n}`, filtro.desde);
  if (conFechas && filtro.hasta) c.agregar((n) => `c.fecha <= ${n}`, filtro.hasta);
  if (filtro.proveedorId) c.agregar((n) => `c.proveedor_id = ${n}`, filtro.proveedorId);
  if (filtro.productoId) {
    c.agregar(
      (n) => `exists (select 1 from lotes_compra lp where lp.compra_id = c.id and lp.producto_id = ${n})`,
      filtro.productoId,
    );
  }
  if (filtro.productoIds) {
    // Lista vacía = ningún producto coincide: cero resultados, nunca «todos».
    c.agregar(
      (n) => `exists (select 1 from lotes_compra lp where lp.compra_id = c.id
                         and lp.producto_id in (select cast(value as int) from openjson(${n})))`,
      JSON.stringify(filtro.productoIds),
    );
  }
  if (filtro.estadoPago) c.agregar((n) => `cifras.estado_pago = ${n}`, filtro.estadoPago);
  // Mismas reglas que `normalizar` del navegador: sin acentos ni mayúsculas
  // y con la puntuación tratada como un solo separador.
  const contiene = prepararBusqueda(filtro.busqueda, (valor) => c.marcador(valor));
  if (contiene) {
    c.partes.push(`(
      ${contiene("c.numero_factura")}
      or exists (select 1 from proveedores pb where pb.id = c.proveedor_id and ${contiene("pb.nombre")})
      or exists (select 1 from lotes_compra lb join productos prb on prb.id = lb.producto_id
                  where lb.compra_id = c.id and ${contiene("prb.nombre")})
    )`);
  }
  return c;
}

export async function listarCompras(filtro: FiltroCompras & { limite: number }): Promise<unknown[]> {
  const c = condicionesCompras(filtro);
  const limite = c.marcador(filtro.limite);
  const filas = await consultar<FilaCompra>(
    `${SELECT_COMPRA}${c.where}
     order by c.fecha desc, c.creado_en desc
     offset 0 rows fetch next ${limite} rows only`,
    c.valores,
    "cargar las compras",
  );
  return filas.map(normalizarCompra);
}

export async function obtenerCompra(id: number): Promise<unknown | null> {
  const fila = await consultarUno<FilaCompra>(
    `${SELECT_COMPRA} where c.id = $1`,
    [id],
    "cargar la compra",
  );
  return fila ? normalizarCompra(fila) : null;
}

export interface ResumenCompras {
  compras: number;
  facturado: number;
  pagado: number;
  saldo: number;
  /** Facturas que no están saldadas (pendientes o con abono parcial). */
  por_saldar: number;
  /** Porcentaje de lo facturado que ya se pagó, sin redondear (el formato es de la pantalla). */
  porcentaje_pagado: number;
  proveedores_con_saldo: number;
}

/**
 * Totales de TODAS las compras del filtro, sin el tope del listado: las
 * tarjetas de la pantalla ya no salen de sumar la lista visible.
 */
export async function resumirCompras(filtro: FiltroCompras): Promise<ResumenCompras> {
  const c = condicionesCompras(filtro);
  const fila = await consultarUno<Omit<ResumenCompras, "porcentaje_pagado">>(
    `select count(*) as compras,
            round(isnull(sum(c.valor_factura), 0), 2) as facturado,
            round(isnull(sum(cifras.total_pagado), 0), 2) as pagado,
            round(isnull(sum(cifras.saldo_pendiente), 0), 2) as saldo,
            isnull(sum(case when cifras.estado_pago <> 'pagado' then 1 else 0 end), 0) as por_saldar,
            count(distinct case when cifras.saldo_pendiente > 0 then c.proveedor_id end)
              as proveedores_con_saldo
       from compras c
       ${CIFRAS_COMPRA}${c.where}`,
    c.valores,
    "resumir las compras",
  );
  const resumen = {
    compras: Number(fila?.compras ?? 0),
    facturado: Number(fila?.facturado ?? 0),
    pagado: Number(fila?.pagado ?? 0),
    saldo: Number(fila?.saldo ?? 0),
    por_saldar: Number(fila?.por_saldar ?? 0),
    proveedores_con_saldo: Number(fila?.proveedores_con_saldo ?? 0),
  };
  return {
    ...resumen,
    porcentaje_pagado:
      resumen.facturado > 0 ? (resumen.pagado / resumen.facturado) * 100 : 0,
  };
}

interface FilaMovimiento {
  fecha: string;
  tipo: "apertura" | "abono";
  compra_id: number;
  numero_factura: string | null;
  proveedor: unknown;
  /** Solo si la factura es de una sola unidad; si mezcla, va `por_unidad`. */
  cantidad: number | null;
  unidad: string | null;
  por_unidad: unknown;
  precio_unitario: number | null;
  cargo: number | null;
  abono: number | null;
  saldo: number;
}

export interface MovimientosProveedor {
  filas: Record<string, unknown>[];
  totales: { cargos: number; abonos: number };
}

/**
 * Reporte de pago a proveedor, como el cuaderno: una fila de apertura por
 * factura y una por cada abono, cada una con el saldo que queda después.
 *
 * El saldo de cada abono se calcula con todo el historial de su factura (suma
 * acumulada en SQL) y el rango de fechas se aplica al final, sobre las filas:
 * un abono de este mes arrastra el saldo de una factura del mes pasado. Sin el
 * tope de 500 facturas que tenía la versión del navegador.
 *
 * Orden: por fecha; a igual fecha, en el orden del listado de compras (de la
 * más reciente a la más antigua) y, dentro de cada factura, la apertura antes
 * que sus abonos. Es el mismo orden que producía el frontend.
 */
export async function movimientosProveedor(
  filtro: Omit<FiltroCompras, "estadoPago">,
): Promise<MovimientosProveedor> {
  const c = condicionesCompras({ ...filtro, estadoPago: undefined }, { conFechas: false });
  const rango: string[] = [];
  if (filtro.desde) rango.push(`m.fecha >= ${c.marcador(filtro.desde)}`);
  if (filtro.hasta) rango.push(`m.fecha <= ${c.marcador(filtro.hasta)}`);

  const filas = await consultar<FilaMovimiento>(
    `with facturas as (
       select c.id, c.fecha, c.numero_factura, c.valor_factura, c.proveedor_id,
              case when cifras.unidades_distintas = 1 then cifras.total_comprado end as cantidad,
              cifras.unidad_unica as unidad,
              ${POR_UNIDAD_COMPRA("c.id")} as por_unidad,
              row_number() over (order by c.fecha desc, c.creado_en desc) as posicion
         from compras c
         ${CIFRAS_COMPRA}${c.where}
     ),
     movimientos as (
       select f.fecha, cast('apertura' as varchar(8)) as tipo, f.id as compra_id, f.posicion,
              0 as orden, cast(null as datetimeoffset) as creado, cast(null as bigint) as pago_id,
              cast(f.cantidad as decimal(18, 4)) as cantidad,
              f.unidad, f.por_unidad,
              cast(case when f.cantidad > 0 then round(f.valor_factura / f.cantidad, 2) end
                   as decimal(18, 4)) as precio_unitario,
              cast(f.valor_factura as decimal(18, 4)) as cargo,
              cast(null as decimal(18, 4)) as abono,
              cast(f.valor_factura as decimal(18, 4)) as saldo
         from facturas f
       union all
       select pg.fecha, 'abono', f.id, f.posicion, 1, pg.creado_en, pg.id,
              null, null, null, null, null,
              cast(pg.monto as decimal(18, 4)),
              cast(round(case
                when f.valor_factura - sum(pg.monto) over (
                       partition by pg.compra_id order by pg.fecha, pg.creado_en, pg.id
                       rows unbounded preceding) > 0
                then f.valor_factura - sum(pg.monto) over (
                       partition by pg.compra_id order by pg.fecha, pg.creado_en, pg.id
                       rows unbounded preceding)
                else 0 end, 2) as decimal(18, 4))
         from facturas f
         join pagos_proveedor pg on pg.compra_id = f.id
     )
     select m.fecha, m.tipo, m.compra_id, f.numero_factura,
            JSON_QUERY((
              select cast(p.id as nvarchar(20)) as id, p.nombre, p.telefono,
                     SWITCHOFFSET(p.creado_en, '+00:00') as creado_en
                from proveedores p
               where p.id = f.proveedor_id
                 for json path, without_array_wrapper, include_null_values
            )) as proveedor,
            m.cantidad, case when f.cantidad is not null then f.unidad end as unidad,
            m.por_unidad, m.precio_unitario, m.cargo, m.abono, m.saldo
       from movimientos m
       join facturas f on f.id = m.compra_id
      ${rango.length ? `where ${rango.join(" and ")}` : ""}
      order by m.fecha, m.posicion, m.orden, m.creado, m.pago_id`,
    c.valores,
    "cargar los movimientos del proveedor",
  );

  const numeroONulo = (valor: unknown) => (valor === null || valor === undefined ? null : Number(valor));
  const normalizadas = filas.map((fila) => ({
    ...fila,
    proveedor: aJsonONulo(fila.proveedor),
    cantidad: numeroONulo(fila.cantidad),
    por_unidad: fila.tipo === "apertura" ? aJsonOLista(fila.por_unidad) : null,
    precio_unitario: numeroONulo(fila.precio_unitario),
    cargo: numeroONulo(fila.cargo),
    abono: numeroONulo(fila.abono),
    saldo: Number(fila.saldo),
  }));

  const sumar = (valores: number[]) => redondear2(valores.reduce((total, v) => total + v, 0));
  return {
    filas: normalizadas,
    totales: {
      cargos: sumar(normalizadas.filter((f) => f.tipo === "apertura").map((f) => f.cargo ?? 0)),
      abonos: sumar(normalizadas.filter((f) => f.tipo === "abono").map((f) => f.abono ?? 0)),
    },
  };
}

export interface NuevaLinea {
  productoId: string;
  cantidadComprada: number;
  precioUnitario: number;
}

export interface NuevaCompra {
  proveedorId: string;
  fecha: string;
  numeroFactura: string | null;
  valorFactura: number;
  lineas: NuevaLinea[];
}

/**
 * Mismas reglas y mismos mensajes que `validarNuevaCompra` del frontend: el
 * formulario las muestra al momento, pero la que manda es esta. Los errores de
 * cada línea van con la clave `lineas.<índice>.<campo>`.
 */
export function validarNuevaCompra(datos: NuevaCompra): NuevaCompra {
  const campos: Record<string, string> = {};

  if (!datos.proveedorId) campos.proveedorId = "Selecciona el proveedor.";
  if (!datos.fecha || !esFechaValida(datos.fecha)) campos.fecha = "Indica una fecha válida.";

  const lineas = datos.lineas ?? [];
  if (lineas.length === 0) {
    campos.lineas = "Añade al menos un producto a la compra.";
  } else if (lineas.length > MAXIMO_LINEAS_COMPRA) {
    campos.lineas = `Una compra no puede pasar de ${MAXIMO_LINEAS_COMPRA} líneas.`;
  }

  const productosVistos = new Set<string>();
  lineas.forEach((linea, indice) => {
    if (!linea.productoId) {
      campos[`lineas.${indice}.productoId`] = "Selecciona el producto.";
    } else if (productosVistos.has(linea.productoId)) {
      // Dos líneas del mismo producto darían dos lotes que compiten por la
      // misma existencia y confundirían el cuadre.
      campos[`lineas.${indice}.productoId`] = "Este producto ya está en otra línea. Súmalo ahí.";
    } else {
      productosVistos.add(linea.productoId);
    }
    const cantidad = revisarImporte(linea.cantidadComprada, "La cantidad");
    if (cantidad.error) campos[`lineas.${indice}.cantidadComprada`] = cantidad.error;
    const precio = revisarImporte(linea.precioUnitario, "El precio unitario", { monto: true });
    if (precio.error) campos[`lineas.${indice}.precioUnitario`] = precio.error;
  });

  const valorFactura = revisarImporte(datos.valorFactura, "El valor de la factura", { monto: true });
  if (valorFactura.error) campos.valorFactura = valorFactura.error;

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos de la compra.", campos);
  }

  return {
    proveedorId: datos.proveedorId,
    fecha: datos.fecha,
    numeroFactura: datos.numeroFactura?.trim() || null,
    valorFactura: valorFactura.valor,
    lineas: lineas.map((linea) => ({
      productoId: linea.productoId,
      cantidadComprada: redondear2(linea.cantidadComprada),
      precioUnitario: redondear2(linea.precioUnitario),
    })),
  };
}

/**
 * Cabecera y líneas en una sola transacción: o se guarda la compra completa,
 * o no se guarda nada. Nunca queda una factura sin productos ni productos sin
 * factura.
 */
export async function crearCompra(entrada: NuevaCompra): Promise<unknown> {
  const datos = validarNuevaCompra(entrada);

  return transaccion(async (cliente) => {
    const cabecera = await consultarUno<{ id: number }>(
      `insert into compras (proveedor_id, fecha, numero_factura, valor_factura)
       output inserted.id, cast(inserted.proveedor_id as nvarchar(20)) as proveedor_id,
              inserted.fecha, inserted.numero_factura, inserted.valor_factura, inserted.creado_en
       values ($1, $2, $3, $4)`,
      [datos.proveedorId, datos.fecha, datos.numeroFactura, datos.valorFactura],
      "registrar la compra",
      cliente,
    );

    for (const linea of datos.lineas) {
      // Una línea nace íntegra: todo lo comprado está disponible.
      await consultar(
        `insert into lotes_compra
           (compra_id, producto_id, cantidad_comprada, precio_unitario, cantidad_disponible)
         values ($1, $2, $3, $4, $3)`,
        [cabecera?.id, linea.productoId, linea.cantidadComprada, linea.precioUnitario],
        "registrar las líneas de la compra",
        cliente,
      );
    }

    return cabecera;
  }, "registrar la compra");
}

/**
 * Anula la compra; las líneas y los abonos se borran en cascada (lo define la
 * base). Se bloquea si alguna línea ya tiene galones despachados: borrar la
 * compra borraría el lote del que esas ventas siguen dependiendo. Antes esta
 * regla solo la aplicaba el navegador.
 */
export async function eliminarCompra(id: number): Promise<void> {
  await transaccion(async (cliente) => {
    // `updlock` retiene la compra: nadie vende de sus lotes mientras se decide.
    const compra = await consultarUno<{ con_ventas: number }>(
      `select case when exists (
                select 1 from lotes_compra l with (updlock, holdlock)
                 where l.compra_id = c.id
                   and round(case when l.cantidad_comprada > l.cantidad_disponible
                                  then l.cantidad_comprada - l.cantidad_disponible else 0 end, 2) > 0
              ) then 1 else 0 end as con_ventas
         from compras c with (updlock, rowlock)
        where c.id = $1`,
      [id],
      "revisar la compra",
      cliente,
    );
    if (!compra) throw new ErrorNoEncontrado("No se encontró la compra.");
    if (compra.con_ventas) {
      throw new ErrorConflicto(
        "La compra tiene ventas despachadas de sus lotes. Anula esas ventas antes de anular la compra.",
      );
    }

    await consultar("delete from compras where id = $1", [id], "eliminar la compra", cliente);
  }, "eliminar la compra");
}

// --- Lotes ---------------------------------------------------------------------

export interface FiltroLotes {
  desde?: string;
  hasta?: string;
  proveedorId?: string;
  productoId?: string;
  productoIds?: string[];
  soloDisponibles: boolean;
  limite: number;
}

export async function listarLotes(filtro: FiltroLotes): Promise<unknown[]> {
  const c = new Condiciones();
  if (filtro.desde) c.agregar((n) => `c.fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) c.agregar((n) => `c.fecha <= ${n}`, filtro.hasta);
  if (filtro.proveedorId) c.agregar((n) => `c.proveedor_id = ${n}`, filtro.proveedorId);
  if (filtro.productoId) c.agregar((n) => `l.producto_id = ${n}`, filtro.productoId);
  if (filtro.productoIds?.length) {
    c.agregar(
      (n) => `l.producto_id in (select cast(value as int) from openjson(${n}))`,
      JSON.stringify(filtro.productoIds),
    );
  }
  if (filtro.soloDisponibles) c.partes.push("l.cantidad_disponible > 0");

  const limite = c.marcador(filtro.limite);
  const filas = await consultar<FilaLote>(
    `${SELECT_LOTE}${c.where}
     order by c.fecha desc, l.creado_en desc
     offset 0 rows fetch next ${limite} rows only`,
    c.valores,
    "cargar las líneas de compra",
  );
  return filas.map(normalizarLote);
}

export async function obtenerLote(id: string): Promise<unknown | null> {
  const fila = await consultarUno<FilaLote>(
    `${SELECT_LOTE} where l.id = $1`,
    [id],
    "cargar el lote de compra",
  );
  return fila ? normalizarLote(fila) : null;
}

// --- Pagos a proveedor ---------------------------------------------------------

export async function listarPagosDeCompra(compraId: number): Promise<unknown[]> {
  return consultar(
    `select cast(id as nvarchar(20)) as id, fecha, monto, creado_en, compra_id
       from pagos_proveedor where compra_id = $1 order by fecha desc, creado_en desc`,
    [compraId],
    "cargar los abonos de la compra",
  );
}

/**
 * Registra un abono al proveedor. Un abono nunca puede exceder el saldo de la
 * factura: si lo permitiéramos, el proveedor quedaría con saldo negativo. El
 * saldo se lee dentro de la misma transacción con la compra bloqueada, así dos
 * abonos simultáneos no pueden pasarse entre los dos. Mismos mensajes que
 * `validarAbonoProveedor` del frontend.
 */
export async function crearPagoProveedor(datos: {
  compraId: number;
  fecha: string;
  monto: number;
}): Promise<unknown> {
  const { valor: monto, error: errorMonto } = revisarImporte(datos.monto, "El monto del abono", { monto: true });
  const campos: Record<string, string> = {};
  if (!esFechaValida(datos.fecha)) campos.fecha = "Indica una fecha válida.";
  if (errorMonto) campos.monto = errorMonto;
  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos del abono.", campos);
  }

  return transaccion(async (cliente) => {
    const compra = await consultarUno<{ saldo: number }>(
      `select round(case when c.valor_factura > pagado.total
                         then c.valor_factura - pagado.total else 0 end, 2) as saldo
         from compras c with (updlock, rowlock)
         cross apply (
           select round(isnull(sum(pg.monto), 0), 2) as total
             from pagos_proveedor pg where pg.compra_id = c.id
         ) pagado
        where c.id = $1`,
      [datos.compraId],
      "revisar el saldo de la compra",
      cliente,
    );
    if (!compra) throw new ErrorNoEncontrado("No se encontró la compra.");

    const saldo = Number(compra.saldo);
    if (monto > saldo + TOLERANCIA_MONTO) {
      throw new ErrorValidacion("Revisa los datos del abono.", {
        monto: `El abono no puede superar el saldo pendiente de ${formatearMonto(saldo)}.`,
      });
    }

    return consultarUno(
      `insert into pagos_proveedor (compra_id, fecha, monto)
       output cast(inserted.id as nvarchar(20)) as id, inserted.fecha, inserted.monto,
              inserted.creado_en, inserted.compra_id
       values ($1, $2, $3)`,
      [datos.compraId, datos.fecha, monto],
      "registrar el abono al proveedor",
      cliente,
    );
  }, "registrar el abono al proveedor");
}

export async function eliminarPagoProveedor(id: string): Promise<void> {
  const borradas = await consultar(
    "delete from pagos_proveedor output deleted.id where id = $1",
    [id],
    "eliminar el abono",
  );
  if (borradas.length === 0) throw new ErrorNoEncontrado("No se encontró el abono.");
}
