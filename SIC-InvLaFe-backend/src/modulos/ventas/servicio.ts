import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import { MAXIMO_IMPORTE, formatearMonto, redondear2, revisarImporte } from "../../compartido/consultas.js";
import { aJsonONulo } from "../../infraestructura/db/filas.js";
import { consultar, consultarUno, transaccion, type Ejecutor } from "../../infraestructura/db/pool.js";
import { esFechaValida } from "../../compartido/validacion.js";
import { prepararBusqueda } from "../../compartido/busqueda.js";
import { CLAVE_ACEITE, CLAVE_COMBUSTIBLE, ordenarColumnas, sumaEnGalones, unirCategoria, type ProductoColumna } from "../../compartido/productos.js";
import { UNIDAD_GALONES, formatearCantidad } from "../../compartido/unidades.js";
import { COLUMNAS_DERIVADAS_LOTE } from "../compras/servicio.js";
import { Condiciones } from "../../compartido/condiciones.js";

/**
 * Ventas (despachos a clientes) y sus cobros.
 *
 * Igual que en compras, las lecturas devuelven las filas con la forma que
 * entregaba Supabase, para que el frontend reutilice sus conversiones. Las
 * cifras de cobro de cada venta (`total_cobrado`, `estado_cobro`) se calculan
 * aquí, en SQL, con las mismas reglas que usaba el navegador.
 *
 * `ventas.id`, `lote_compra_id`, `cliente_id` y `pagos_cliente.venta_id` se
 * castean a texto: a diferencia de `compras`/`pagos_proveedor`, `ventas`
 * siempre fue uuid y migró a `INT IDENTITY` como el resto.
 */

/**
 * Cifras de cobro de una venta (alias `v`). Mismas reglas que el navegador:
 * un saldo de menos de medio centavo es «saldada»; si el saldo sigue igual al
 * total (con la misma tolerancia), «pendiente»; si no, «abonada». Lo cobrado
 * es el total menos el saldo, sin bajar de cero.
 */
const CIFRAS_COBRO_VENTA = `
  round(case when v.valor_total > v.saldo_pendiente
             then v.valor_total - v.saldo_pendiente else 0 end, 2) as total_cobrado,
  case when abs(v.saldo_pendiente) < 0.005 then 'saldada'
       when v.saldo_pendiente >= v.valor_total - 0.005 then 'pendiente'
       else 'abonada' end as estado_cobro`;

/** Venta + cliente + lote (con producto, compra y proveedor). */
const SELECT_VENTA = `
  select cast(v.id as nvarchar(20)) as id,
         cast(v.lote_compra_id as nvarchar(20)) as lote_compra_id,
         cast(v.cliente_id as nvarchar(20)) as cliente_id,
         v.fecha, v.numero_factura, v.cantidad, v.precio_unitario, v.valor_total,
         v.saldo_pendiente, v.creado_en, v.detalle,
         ${CIFRAS_COBRO_VENTA},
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

// --- Ventas --------------------------------------------------------------------

export interface FiltroVentas {
  desde?: string;
  hasta?: string;
  clienteId?: string;
  loteCompraId?: string;
  /** Ventas que salieron de un lote de este producto. */
  productoId?: string;
  soloConSaldo: boolean;
  /** Factura, cliente, producto o factura del lote; sin distinguir mayúsculas ni acentos. */
  busqueda?: string;
}

/**
 * Filtros de ventas, todos en el servidor: el listado, el resumen y el reporte
 * por factura comparten exactamente las mismas condiciones.
 */
function condicionesVentas(filtro: FiltroVentas): Condiciones {
  const c = new Condiciones();
  if (filtro.desde) c.agregar((n) => `v.fecha >= ${n}`, filtro.desde);
  if (filtro.hasta) c.agregar((n) => `v.fecha <= ${n}`, filtro.hasta);
  if (filtro.clienteId) c.agregar((n) => `v.cliente_id = ${n}`, filtro.clienteId);
  if (filtro.loteCompraId) c.agregar((n) => `v.lote_compra_id = ${n}`, filtro.loteCompraId);
  if (filtro.productoId) {
    c.agregar(
      (n) => `exists (select 1 from lotes_compra lp where lp.id = v.lote_compra_id and lp.producto_id = ${n})`,
      filtro.productoId,
    );
  }
  if (filtro.soloConSaldo) c.partes.push("v.saldo_pendiente > 0");
  // Mismas columnas y reglas que filtraba el navegador: factura de la venta,
  // cliente, producto del lote y factura de la compra del lote.
  const contiene = prepararBusqueda(filtro.busqueda, (valor) => c.marcador(valor));
  if (contiene) {
    c.partes.push(`(
      ${contiene("v.numero_factura")}
      or exists (select 1 from clientes cb where cb.id = v.cliente_id and ${contiene("cb.nombre")})
      or exists (select 1 from lotes_compra lb
                   join productos prb on prb.id = lb.producto_id
                  where lb.id = v.lote_compra_id and ${contiene("prb.nombre")})
      or exists (select 1 from lotes_compra lb
                   join compras cb on cb.id = lb.compra_id
                  where lb.id = v.lote_compra_id and ${contiene("cb.numero_factura")})
    )`);
  }
  return c;
}

export async function listarVentas(filtro: FiltroVentas & { limite: number }): Promise<unknown[]> {
  const c = condicionesVentas(filtro);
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

export interface ResumenVentas {
  ventas: number;
  /** Galones despachados: solo los productos que se miden en 'gal'. */
  galones: number;
  /** Los productos en otra unidad (el aceite, en cajas), cada uno aparte: no se suman a los galones. */
  otros: { producto: string; unidad: string; cantidad: number }[];
  facturado: number;
  /** Lo cobrado de esas ventas: total menos saldo, sin bajar de cero. */
  cobrado: number;
  /** Porcentaje de lo facturado que ya se cobró, sin redondear (el formato es de la pantalla). */
  porcentaje_cobrado: number;
  por_cobrar: number;
  clientes_atendidos: number;
  /** Clientes con al menos una venta con saldo: la tarjeta «Clientes con deuda». */
  clientes_con_saldo: number;
  ventas_con_saldo: number;
}

/**
 * Totales de TODAS las ventas del filtro, sin el tope del listado: las
 * tarjetas de Despachos y de Cobros ya no salen de sumar la lista visible.
 */
export async function resumirVentas(filtro: FiltroVentas): Promise<ResumenVentas> {
  const c = condicionesVentas(filtro);
  // Solo el combustible en galones suma; lo demás va en `otros`, con su unidad.
  const galones = sumaEnGalones("pa", "ca");
  const fila = await consultarUno<Record<Exclude<keyof ResumenVentas, "porcentaje_cobrado" | "otros">, unknown>>(
    `select count(*) as ventas,
            isnull(sum(case when ${galones} then v.cantidad else 0 end), 0) as galones,
            round(isnull(sum(v.valor_total), 0), 2) as facturado,
            round(isnull(sum(case when v.valor_total > v.saldo_pendiente
                                  then v.valor_total - v.saldo_pendiente else 0 end), 0), 2) as cobrado,
            round(isnull(sum(v.saldo_pendiente), 0), 2) as por_cobrar,
            count(distinct v.cliente_id) as clientes_atendidos,
            count(distinct case when v.saldo_pendiente > 0 then v.cliente_id end) as clientes_con_saldo,
            isnull(sum(case when v.saldo_pendiente > 0 then 1 else 0 end), 0) as ventas_con_saldo
       from ventas v
       left join lotes_compra la on la.id = v.lote_compra_id
       left join productos pa on pa.id = la.producto_id
       ${unirCategoria("pa", "ca")}${c.where}`,
    c.valores,
    "resumir las ventas",
  );
  const otros = await consultar<{ producto: string; unidad: string; cantidad: unknown }>(
    `select pa.nombre as producto, pa.unidad, round(sum(v.cantidad), 2) as cantidad
       from ventas v
       join lotes_compra la on la.id = v.lote_compra_id
       join productos pa on pa.id = la.producto_id
       ${unirCategoria("pa", "ca")}
      ${c.where ? `${c.where} and` : "where"} not ${galones}
      group by pa.id, pa.nombre, pa.unidad
      order by pa.nombre`,
    c.valores,
    "resumir las ventas por unidad",
  );
  const facturado = Number(fila?.facturado ?? 0);
  const cobrado = Number(fila?.cobrado ?? 0);
  return {
    ventas: Number(fila?.ventas ?? 0),
    galones: Number(fila?.galones ?? 0),
    otros: otros.map((o) => ({ producto: o.producto, unidad: o.unidad, cantidad: Number(o.cantidad) })),
    facturado,
    cobrado,
    porcentaje_cobrado: facturado > 0 ? (cobrado / facturado) * 100 : 0,
    por_cobrar: Number(fila?.por_cobrar ?? 0),
    clientes_atendidos: Number(fila?.clientes_atendidos ?? 0),
    clientes_con_saldo: Number(fila?.clientes_con_saldo ?? 0),
    ventas_con_saldo: Number(fila?.ventas_con_saldo ?? 0),
  };
}

// --- Cobros ----------------------------------------------------------------------

/** Cliente de la venta como objeto JSON, con la forma de siempre (alias de cliente `cl`). */
const JSON_CLIENTE = (columnaId: string) => `JSON_QUERY((
  select cast(cl.id as nvarchar(20)) as id, cl.nombre, cl.telefono,
         SWITCHOFFSET(cl.creado_en, '+00:00') as creado_en
    from clientes cl
   where cl.id = ${columnaId}
     for json path, without_array_wrapper, include_null_values
))`;

export interface DeudaCliente {
  cliente: unknown;
  ventas: number;
  total_facturado: number;
  total_cobrado: number;
  saldo_pendiente: number;
}

/**
 * «Deuda por cliente» de Cobros: las ventas con saldo del filtro, sumadas por
 * cliente, del mayor saldo al menor. A igual saldo, primero el cliente cuya
 * venta con saldo es más reciente (el orden en que los agrupaba el navegador).
 * Sobre todas las ventas del filtro, sin el tope de 500 del listado.
 */
export async function deudaPorCliente(filtro: FiltroVentas): Promise<DeudaCliente[]> {
  const c = condicionesVentas({ ...filtro, soloConSaldo: true });
  const filas = await consultar<Record<keyof DeudaCliente, unknown>>(
    `with con_saldo as (
       select v.cliente_id, v.valor_total, v.saldo_pendiente,
              case when v.valor_total > v.saldo_pendiente
                   then v.valor_total - v.saldo_pendiente else 0 end as cobrado,
              row_number() over (order by v.fecha desc, v.creado_en desc) as posicion
         from ventas v${c.where}
     ),
     por_cliente as (
       select cliente_id, count(*) as ventas,
              round(sum(valor_total), 2) as total_facturado,
              round(sum(cobrado), 2) as total_cobrado,
              round(sum(saldo_pendiente), 2) as saldo_pendiente,
              min(posicion) as posicion
         from con_saldo
        group by cliente_id
     )
     select ${JSON_CLIENTE("pc.cliente_id")} as cliente,
            pc.ventas, pc.total_facturado, pc.total_cobrado, pc.saldo_pendiente
       from por_cliente pc
      order by pc.saldo_pendiente desc, pc.posicion`,
    c.valores,
    "calcular la deuda por cliente",
  );
  return filas.map((fila) => ({
    cliente: aJsonONulo(fila.cliente),
    ventas: Number(fila.ventas),
    total_facturado: Number(fila.total_facturado),
    total_cobrado: Number(fila.total_cobrado),
    saldo_pendiente: Number(fila.saldo_pendiente),
  }));
}

interface FilaMovimientoCliente {
  fecha: string;
  tipo: "apertura" | "abono";
  venta_id: string;
  numero_factura: string | null;
  cliente: unknown;
  cantidad: unknown;
  unidad: string | null;
  cargo: unknown;
  abono: unknown;
  saldo: unknown;
}

export interface MovimientosCliente {
  filas: Record<string, unknown>[];
  totales: { cargos: number; abonos: number };
}

/**
 * Reporte de cobro a clientes, como el cuaderno: una fila de apertura por
 * venta y una por cada abono, cada una con el saldo que queda después.
 *
 * Mismo planteamiento que `movimientosProveedor`: el saldo de cada abono se
 * calcula con todo el historial de su venta (suma acumulada en SQL) y el rango
 * de fechas se aplica al final, sobre las filas. Sin el tope de 500 ventas que
 * tenía la versión del navegador.
 *
 * Orden: por fecha; a igual fecha, en el orden del listado de ventas (de la
 * más reciente a la más antigua) y, dentro de cada venta, la apertura antes
 * que sus abonos. Es el mismo orden que producía el frontend.
 */
export async function movimientosCliente(
  filtro: Omit<FiltroVentas, "soloConSaldo">,
): Promise<MovimientosCliente> {
  const c = condicionesVentas({ ...filtro, desde: undefined, hasta: undefined, soloConSaldo: false });
  const rango: string[] = [];
  if (filtro.desde) rango.push(`m.fecha >= ${c.marcador(filtro.desde)}`);
  if (filtro.hasta) rango.push(`m.fecha <= ${c.marcador(filtro.hasta)}`);

  const filas = await consultar<FilaMovimientoCliente>(
    `with relevantes as (
       select v.id, v.fecha, v.numero_factura, v.cliente_id, v.cantidad, v.valor_total,
              (select pu.unidad from lotes_compra lu join productos pu on pu.id = lu.producto_id
                where lu.id = v.lote_compra_id) as unidad,
              row_number() over (order by v.fecha desc, v.creado_en desc) as posicion
         from ventas v${c.where}
     ),
     movimientos as (
       select r.fecha, cast('apertura' as varchar(8)) as tipo, r.id as venta_id, r.posicion,
              0 as orden, cast(null as datetimeoffset) as creado, cast(null as bigint) as pago_id,
              cast(r.cantidad as decimal(18, 4)) as cantidad,
              cast(r.valor_total as decimal(18, 4)) as cargo,
              cast(null as decimal(18, 4)) as abono,
              cast(r.valor_total as decimal(18, 4)) as saldo
         from relevantes r
       union all
       select pg.fecha, 'abono', r.id, r.posicion, 1, pg.creado_en, pg.id,
              null, null,
              cast(pg.monto as decimal(18, 4)),
              cast(round(case
                when r.valor_total - sum(pg.monto) over (
                       partition by pg.venta_id order by pg.fecha, pg.creado_en, pg.id
                       rows unbounded preceding) > 0
                then r.valor_total - sum(pg.monto) over (
                       partition by pg.venta_id order by pg.fecha, pg.creado_en, pg.id
                       rows unbounded preceding)
                else 0 end, 2) as decimal(18, 4))
         from relevantes r
         join pagos_cliente pg on pg.venta_id = r.id
     )
     select m.fecha, m.tipo, cast(m.venta_id as nvarchar(20)) as venta_id, r.numero_factura,
            ${JSON_CLIENTE("r.cliente_id")} as cliente,
            m.cantidad, isnull(r.unidad, 'gal') as unidad, m.cargo, m.abono, m.saldo
       from movimientos m
       join relevantes r on r.id = m.venta_id
      ${rango.length ? `where ${rango.join(" and ")}` : ""}
      order by m.fecha, m.posicion, m.orden, m.creado, m.pago_id`,
    c.valores,
    "cargar los movimientos de los clientes",
  );

  const numeroONulo = (valor: unknown) => (valor === null || valor === undefined ? null : Number(valor));
  const normalizadas = filas.map((fila) => ({
    ...fila,
    cliente: aJsonONulo(fila.cliente),
    cantidad: numeroONulo(fila.cantidad),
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

interface FilaVentaReporte {
  fecha: string;
  numero_factura: string | null;
  cliente_id: string;
  cliente_nombre: string | null;
  producto_id: string | null;
  producto_nombre: string | null;
  producto_unidad: string | null;
  categoria_id: string | null;
  categoria_nombre: string | null;
  categoria_clave: string | null;
  cantidad: number;
  valor_total: number;
  saldo_pendiente: number;
  total_cobrado: number;
  detalle: string | null;
}

export interface FilaPorFactura {
  fecha: string;
  numero_factura: string | null;
  cliente: { id: string; nombre: string } | null;
  /** «Regular: 25x60 · Diesel: 10x60» (nombre del producto: desglose), o null si nadie lo anotó. */
  detalle: string | null;
  /** Precio por galón del combustible: su valor ÷ sus galones; null si no hubo. */
  precio: number | null;
  /** Galones de la categoría Combustible: las demás no suman aquí, aunque se midan en galones. */
  galonaje: number;
  /** Cantidad de cada producto de `productos` en esta factura, por id; sin la clave si no llevó. */
  cantidades: Record<string, number>;
  /** Valor de los productos de la categoría Aceite. */
  valor_lubricante: number;
  /** Valor de los productos de la categoría Combustible. */
  valor_combustible: number;
  /** Valor de cada categoría nueva de `categorias`, por id; sin la clave si no llevó. */
  valores_categoria: Record<string, number>;
  total: number;
  total_abonado: number;
  saldo: number;
}

export interface ReportePorFactura {
  /** Columnas de cantidad: los productos despachados en el filtro, galones primero. */
  productos: ProductoColumna[];
  /** Columnas de valor de las categorías nuevas (sin clave) con ventas en el filtro, por nombre. */
  categorias: { id: string; nombre: string }[];
  filas: FilaPorFactura[];
  totales: {
    lubricante: number;
    combustible: number;
    /** Por id de `categorias`. */
    por_categoria: Record<string, number>;
    total: number;
    total_abonado: number;
  };
}

/**
 * Reporte de Control de carga, como la hoja «INVERSIONES LA FE — CONTROL DE
 * CARGA»: una fila por factura (factura + fecha + cliente) con la cantidad
 * pivoteada a columnas por producto y su desglose en barriles. Las columnas
 * salen de los productos despachados en el filtro, cada una con su unidad: no
 * hay productos fijos por nombre, y uno nuevo aparece solo.
 */
export async function reportePorFactura(filtro: FiltroVentas): Promise<ReportePorFactura> {
  const c = condicionesVentas(filtro);
  const ventas = await consultar<FilaVentaReporte>(
    `select v.fecha, v.numero_factura, cast(v.cliente_id as nvarchar(20)) as cliente_id,
            cl.nombre as cliente_nombre, cast(pr.id as nvarchar(20)) as producto_id, pr.nombre as producto_nombre, pr.unidad as producto_unidad,
            cast(ca.id as nvarchar(20)) as categoria_id, ca.nombre as categoria_nombre, ca.clave as categoria_clave,
            v.cantidad, v.valor_total, v.saldo_pendiente, v.detalle,
            ${CIFRAS_COBRO_VENTA}
       from ventas v
       left join clientes cl on cl.id = v.cliente_id
       left join lotes_compra l on l.id = v.lote_compra_id
       left join productos pr on pr.id = l.producto_id
       ${unirCategoria("pr", "ca")}${c.where}
      order by v.fecha desc, v.creado_en desc`,
    c.valores,
    "armar el reporte de despachos",
  );

  // `valorGalones` es solo para el precio por galón: el valor del combustible en galones.
  type Grupo = Omit<FilaPorFactura, "detalle" | "precio"> & { detalles: Map<string, string>; valorGalones: number };
  const grupos = new Map<string, Grupo>();
  const productos = new Map<string, ProductoColumna>();
  const categorias = new Map<string, string>();
  for (const venta of ventas) {
    const fecha = venta.fecha.slice(0, 10);
    const clave = `${venta.numero_factura ?? "sin-factura"}__${fecha}__${venta.cliente_id}`;
    let grupo = grupos.get(clave);
    if (!grupo) {
      grupo = {
        fecha,
        numero_factura: venta.numero_factura,
        cliente: venta.cliente_nombre === null ? null : { id: venta.cliente_id, nombre: venta.cliente_nombre },
        galonaje: 0,
        cantidades: {},
        valorGalones: 0,
        valor_lubricante: 0,
        valor_combustible: 0,
        valores_categoria: {},
        total: 0,
        total_abonado: 0,
        saldo: 0,
        detalles: new Map(),
      };
      grupos.set(clave, grupo);
    }

    const cantidad = Number(venta.cantidad);
    const valor = Number(venta.valor_total);
    const unidad = venta.producto_unidad ?? UNIDAD_GALONES;
    if (venta.producto_id && venta.producto_nombre !== null) {
      if (!productos.has(venta.producto_id)) {
        productos.set(venta.producto_id, { id: venta.producto_id, nombre: venta.producto_nombre, unidad });
      }
      // Centésimas: la suma de decimales en coma flotante no debe dejar 0.30000000000000004.
      grupo.cantidades[venta.producto_id] = redondear2((grupo.cantidades[venta.producto_id] ?? 0) + cantidad);
    }

    // El galonaje y el precio por galón son del combustible en galones: ni se
    // suman unidades distintas ni entran las otras categorías. Los valores van
    // por categoría: Aceite a lubricante, Combustible a combustible y cada
    // categoría nueva a su columna, se midan como se midan.
    const enGalones = unidad === UNIDAD_GALONES;
    if (enGalones && venta.categoria_clave === CLAVE_COMBUSTIBLE) {
      grupo.galonaje += cantidad;
      grupo.valorGalones += valor;
    }
    if (venta.categoria_clave === CLAVE_ACEITE) grupo.valor_lubricante += valor;
    else if (venta.categoria_clave === CLAVE_COMBUSTIBLE || !venta.categoria_id) grupo.valor_combustible += valor;
    else {
      categorias.set(venta.categoria_id, venta.categoria_nombre ?? "");
      grupo.valores_categoria[venta.categoria_id] = redondear2((grupo.valores_categoria[venta.categoria_id] ?? 0) + valor);
    }
    // Los barriles solo existen para los productos en galones.
    if (venta.detalle && venta.producto_nombre && enGalones) grupo.detalles.set(venta.producto_nombre, venta.detalle);

    grupo.total += valor;
    grupo.total_abonado += Number(venta.total_cobrado);
    grupo.saldo += Number(venta.saldo_pendiente);
  }

  // Orden estable por fecha ascendente, igual que la hoja.
  const filas: FilaPorFactura[] = [...grupos.values()]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(({ detalles, valorGalones, ...grupo }) => ({
      ...grupo,
      detalle: detalles.size > 0 ? [...detalles].map(([p, d]) => `${p}: ${d}`).join(" · ") : null,
      precio: grupo.galonaje > 0 ? valorGalones / grupo.galonaje : null,
    }));

  const sumar = (valores: number[]) => redondear2(valores.reduce((t, v) => t + v, 0));
  const columnasCategoria = [...categorias]
    .map(([id, nombre]) => ({ id, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return {
    productos: ordenarColumnas(productos.values()),
    categorias: columnasCategoria,
    filas,
    totales: {
      lubricante: sumar(filas.map((f) => f.valor_lubricante)),
      combustible: sumar(filas.map((f) => f.valor_combustible)),
      por_categoria: Object.fromEntries(
        columnasCategoria.map(({ id }) => [id, sumar(filas.map((f) => f.valores_categoria[id] ?? 0))]),
      ),
      total: sumar(filas.map((f) => f.total)),
      total_abonado: sumar(filas.map((f) => f.total_abonado)),
    },
  };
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
    { monto: true },
  );
  if (errorPrecio) campos[`${prefijo}precioUnitario`] = errorPrecio;
  if (!errorCantidad && !errorPrecio && redondear2(cantidad * precioUnitario) > MAXIMO_IMPORTE) {
    campos[`${prefijo}precioUnitario`] = `El total de la venta no puede pasar de ${formatearMonto(MAXIMO_IMPORTE)}.`;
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
  const lote = await consultarUno<{ cantidad_disponible: number; producto_id: string; unidad: string | null }>(
    `select l.cantidad_disponible, cast(l.producto_id as nvarchar(20)) as producto_id, pr.unidad
       from lotes_compra l with (updlock, rowlock)
       left join productos pr on pr.id = l.producto_id
      where l.id = $1`,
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
      [`${prefijo}cantidad`]: `El lote solo tiene ${formatearCantidad(disponible, lote.unidad ?? UNIDAD_GALONES)} disponibles.`,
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
      // El detalle en barriles solo tiene sentido en galones.
      (lote.unidad ?? UNIDAD_GALONES) === UNIDAD_GALONES ? datos.detalle : null,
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
        monto: `El abono no puede superar el saldo pendiente de ${formatearMonto(saldoActual)}.`,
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
