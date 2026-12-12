import { consultar, consultarUno } from "../../infraestructura/db/pool.js";
import { prepararBusqueda } from "../../compartido/busqueda.js";
import { UNIDAD_GALONES } from "../../compartido/unidades.js";
import { SELECT_LOTE, normalizarLote, type FilaLote } from "../compras/servicio.js";

/**
 * Cuadre de galones: la única implementación de la regla.
 *
 * Para cada lote:
 *   vendido    = suma de `ventas.cantidad` del lote (redondeada a 2 decimales)
 *   facturado  = suma de `ventas.valor_total` del lote (2 decimales)
 *   diferencia = comprada − vendido − disponible (2 decimales)
 *   cuadra     = |diferencia| ≤ 0,005 galones (ruido de redondeo)
 *
 * Una diferencia distinta de cero significa que la existencia del lote se
 * movió fuera del registro de ventas. La usan la pantalla Cuadre
 * (`GET /api/cuadre`) y Pendientes (`GET /api/pendientes`).
 */
export const TOLERANCIA_GALONES = 0.005;

/** Tope para las consultas que deben cubrir todo el filtro (resumen y reporte). */
const SIN_TOPE = 1_000_000;

export interface FiltroCuadre {
  desde?: string;
  hasta?: string;
  proveedorId?: string;
  productoId?: string;
  /** Texto en número de factura, proveedor o producto, sin distinguir mayúsculas ni acentos. */
  busqueda?: string;
  soloDescuadrados?: boolean;
  limite: number;
}

export interface CuadreDeLote {
  lote: Record<string, unknown>;
  total_vendido: number;
  total_facturado: number;
  disponible: number;
  diferencia: number;
  cuadra: boolean;
  /** Vendido sobre comprado, sin redondear (la barra del lote); 0 si no se compró nada. */
  porcentaje_despachado: number;
}

/** Cifras de un producto que no se mide en galones (el aceite, en cajas). */
export interface CuadreOtraUnidad {
  producto: string;
  unidad: string;
  /** Lotes de este producto en el filtro. */
  lotes: number;
  /** De esos, los que aún tienen existencia. */
  lotes_con_existencia: number;
  comprado: number;
  vendido: number;
  disponible: number;
  /** Vendido sobre comprado, sin redondear. */
  porcentaje_despachado: number;
}

/**
 * Los `total_*` son galones: solo suman productos en 'gal', y `lotes` y
 * `lotes_con_existencia` cuentan solo lotes en galones, para que el conteo
 * describa las mismas cifras. Los demás van aparte en `otros`, uno por
 * producto con su unidad y sus lotes: no se suman cajas con galones.
 *
 * `lotes_descuadrados` cuenta lotes de cualquier unidad (es un conteo, no una
 * cantidad); su denominador es `lotes_total`.
 */
export interface ResumenCuadre {
  lotes: number;
  lotes_con_existencia: number;
  lotes_total: number;
  total_comprado: number;
  total_vendido: number;
  total_disponible: number;
  /** Galones vendidos sobre galones comprados, sin redondear (el formato es de la pantalla). */
  porcentaje_despachado: number;
  otros: CuadreOtraUnidad[];
  lotes_descuadrados: number;
}

interface FilaCalculo {
  lote_id: string;
  cantidad_comprada: number;
  total_vendido: number;
  total_facturado: number;
  disponible: number;
  diferencia: number;
  cuadra: boolean;
}

/**
 * Los lotes filtrados con sus cifras de cuadre, como tabla derivada. El
 * `top` va dentro para que la lista y el resumen se calculen sobre el mismo
 * conjunto de lotes.
 */
function sqlCuadre(filtro: FiltroCuadre): { sql: string; valores: unknown[] } {
  const valores: unknown[] = [];
  const marcador = (valor: unknown) => {
    valores.push(valor);
    return `$${valores.length}`;
  };

  const condiciones: string[] = [];
  if (filtro.desde) condiciones.push(`c.fecha >= ${marcador(filtro.desde)}`);
  if (filtro.hasta) condiciones.push(`c.fecha <= ${marcador(filtro.hasta)}`);
  if (filtro.proveedorId) condiciones.push(`c.proveedor_id = ${marcador(filtro.proveedorId)}`);
  if (filtro.productoId) condiciones.push(`l.producto_id = ${marcador(filtro.productoId)}`);
  // Mismas reglas que la búsqueda del navegador: sin acentos ni mayúsculas, y
  // espacios y signos como un solo separador («fac 01» encuentra «FAC-01»).
  const contiene = prepararBusqueda(filtro.busqueda, marcador);
  if (contiene) {
    condiciones.push(`(
      ${contiene("c.numero_factura")}
      or exists (select 1 from proveedores p where p.id = c.proveedor_id and ${contiene("p.nombre")})
      or exists (select 1 from productos pr where pr.id = l.producto_id and ${contiene("pr.nombre")})
    )`);
  }

  const where = condiciones.length ? `where ${condiciones.join(" and ")}` : "";
  const limite = marcador(filtro.limite);
  const soloDescuadrados = filtro.soloDescuadrados
    ? `where abs(calc.diferencia) > ${TOLERANCIA_GALONES}`
    : "";

  const sql = `
    select top (${limite}) calc.*
      from (
        select base.*,
               round(base.cantidad_comprada - base.total_vendido - base.disponible, 2) as diferencia
          from (
            select cast(l.id as nvarchar(20)) as lote_id, c.fecha, l.creado_en, l.producto_id,
                   l.cantidad_comprada,
                   l.cantidad_disponible as disponible,
                   round(isnull(v.vendido, 0), 2) as total_vendido,
                   round(isnull(v.facturado, 0), 2) as total_facturado
              from lotes_compra l
              join compras c on c.id = l.compra_id
             outer apply (
               select sum(vv.cantidad) as vendido, sum(vv.valor_total) as facturado
                 from ventas vv
                where vv.lote_compra_id = l.id
             ) v
             ${where}
          ) base
      ) calc
     ${soloDescuadrados}
     order by calc.fecha desc, calc.creado_en desc`;

  return { sql, valores };
}

/** `parte` sobre `todo` en porcentaje, sin redondear; 0 si `todo` no es positivo. */
const porcentaje = (parte: unknown, todo: unknown): number =>
  Number(todo) > 0 ? (Number(parte) / Number(todo)) * 100 : 0;

/** Agrega un valor a la lista de parámetros y devuelve su marcador (`$n`). */
function marcadorDe(valores: unknown[]): (valor: unknown) => string {
  return (valor) => {
    valores.push(valor);
    return `$${valores.length}`;
  };
}

export async function consultarCuadre(filtro: FiltroCuadre): Promise<CuadreDeLote[]> {
  const { sql, valores } = sqlCuadre(filtro);
  const calculos = await consultar<FilaCalculo>(
    `select q.lote_id, q.cantidad_comprada, q.total_vendido, q.total_facturado, q.disponible, q.diferencia,
            cast(case when abs(q.diferencia) <= ${TOLERANCIA_GALONES} then 1 else 0 end as bit) as cuadra
       from (${sql}) q
      order by q.fecha desc, q.creado_en desc`,
    valores,
    "calcular el cuadre de galones",
  );
  if (calculos.length === 0) return [];

  // El detalle del lote (proveedor, producto, compra) con la misma forma que
  // `GET /api/lotes`, para que el frontend lo convierta igual.
  const lotes = await consultar<FilaLote>(
    `${SELECT_LOTE} where l.id in (select cast(value as int) from openjson($1))`,
    [JSON.stringify(calculos.map((fila) => fila.lote_id))],
    "cargar los lotes del cuadre",
  );
  const porId = new Map(lotes.map((fila) => [String(fila.id), normalizarLote(fila)]));

  return calculos.flatMap((fila) => {
    const lote = porId.get(fila.lote_id);
    return lote
      ? [
          {
            lote,
            total_vendido: Number(fila.total_vendido),
            total_facturado: Number(fila.total_facturado),
            disponible: Number(fila.disponible),
            diferencia: Number(fila.diferencia),
            cuadra: Boolean(fila.cuadra),
            porcentaje_despachado: porcentaje(fila.total_vendido, fila.cantidad_comprada),
          },
        ]
      : [];
  });
}

/**
 * Totales del filtro. Como el resto de las tarjetas del sistema, no usan
 * `soloDescuadrados`, que solo acota la lista: «Lotes descuadrados» de N
 * necesita los N. Tampoco el tope: el resumen cuenta todos los lotes.
 */
export async function resumirCuadre(filtro: FiltroCuadre): Promise<ResumenCuadre> {
  const { sql, valores } = sqlCuadre({ ...filtro, soloDescuadrados: false, limite: SIN_TOPE });
  const galones = marcadorDe(valores)(UNIDAD_GALONES);
  const fila = await consultarUno<Record<Exclude<keyof ResumenCuadre, "otros">, number>>(
    `select isnull(sum(case when pr.unidad = ${galones} then 1 else 0 end), 0) as lotes,
            isnull(sum(case when pr.unidad = ${galones} and q.disponible > 0 then 1 else 0 end), 0) as lotes_con_existencia,
            count(*) as lotes_total,
            round(isnull(sum(case when pr.unidad = ${galones} then q.cantidad_comprada else 0 end), 0), 2) as total_comprado,
            round(isnull(sum(case when pr.unidad = ${galones} then q.total_vendido else 0 end), 0), 2) as total_vendido,
            round(isnull(sum(case when pr.unidad = ${galones} then q.disponible else 0 end), 0), 2) as total_disponible,
            isnull(sum(case when abs(q.diferencia) > ${TOLERANCIA_GALONES} then 1 else 0 end), 0) as lotes_descuadrados
       from (${sql}) q
       left join productos pr on pr.id = q.producto_id`,
    valores,
    "calcular el resumen del cuadre",
  );
  const otros = await consultar<CuadreOtraUnidad>(
    `select pr.nombre as producto, pr.unidad,
            count(*) as lotes,
            sum(case when q.disponible > 0 then 1 else 0 end) as lotes_con_existencia,
            round(sum(q.cantidad_comprada), 2) as comprado,
            round(sum(q.total_vendido), 2) as vendido,
            round(sum(q.disponible), 2) as disponible
       from (${sql}) q
       join productos pr on pr.id = q.producto_id
      where pr.unidad <> ${galones}
      group by pr.id, pr.nombre, pr.unidad
      order by pr.nombre`,
    valores,
    "calcular el resumen del cuadre por unidad",
  );
  return {
    lotes: Number(fila?.lotes ?? 0),
    lotes_con_existencia: Number(fila?.lotes_con_existencia ?? 0),
    lotes_total: Number(fila?.lotes_total ?? 0),
    total_comprado: Number(fila?.total_comprado ?? 0),
    total_vendido: Number(fila?.total_vendido ?? 0),
    total_disponible: Number(fila?.total_disponible ?? 0),
    porcentaje_despachado: porcentaje(fila?.total_vendido, fila?.total_comprado),
    otros: otros.map((o) => ({
      producto: o.producto,
      unidad: o.unidad,
      lotes: Number(o.lotes),
      lotes_con_existencia: Number(o.lotes_con_existencia),
      comprado: Number(o.comprado),
      vendido: Number(o.vendido),
      disponible: Number(o.disponible),
      porcentaje_despachado: porcentaje(o.vendido, o.comprado),
    })),
    lotes_descuadrados: Number(fila?.lotes_descuadrados ?? 0),
  };
}

// --- Reporte de movimientos --------------------------------------------------------

/** Un producto con movimiento en el reporte: una columna de cantidad y otra de existencia. */
export interface ProductoMovimiento {
  id: string;
  nombre: string;
  unidad: string;
}

/**
 * Una fila del reporte «Cuadre de galones cargados»: una compra (entrada del
 * lote) o una venta (salida). `existencias` es el inventario corrido de cada
 * producto tras este movimiento, contando desde cero dentro del filtro.
 */
export interface FilaMovimiento {
  fecha: string;
  tipo: "compra" | "venta";
  contraparte: string | null;
  numero_factura: string | null;
  producto_id: string;
  cantidad: number;
  existencias: Record<string, number>;
}

export interface ReporteMovimientos {
  /** Galones primero, después por nombre: las columnas del reporte, sin nombres fijos. */
  productos: ProductoMovimiento[];
  filas: FilaMovimiento[];
}

interface FilaEvento {
  fecha: string;
  tipo: "compra" | "venta";
  contraparte: string | null;
  numero_factura: string | null;
  producto_id: string;
  producto: string;
  unidad: string;
  cantidad: number | string;
}

/**
 * Todos los lotes del filtro (sin tope ni «solo descuadrados») y las ventas de
 * esos lotes, en orden cronológico, con la existencia corrida de cada
 * producto. Las columnas salen de los productos que tienen movimiento: un
 * producto nuevo aparece solo, con su unidad. Lo pide la pantalla al exportar.
 */
export async function movimientosCuadre(filtro: FiltroCuadre): Promise<ReporteMovimientos> {
  const { sql, valores } = sqlCuadre({ ...filtro, soloDescuadrados: false, limite: SIN_TOPE });
  const galones = marcadorDe(valores)(UNIDAD_GALONES);
  const eventos = await consultar<FilaEvento>(
    `with lotes as (select q.lote_id from (${sql}) q)
     select e.fecha, e.tipo, e.contraparte, e.numero_factura,
            cast(pr.id as nvarchar(20)) as producto_id, pr.nombre as producto,
            isnull(pr.unidad, ${galones}) as unidad, e.cantidad
       from (
         select c.fecha, l.creado_en, 0 as orden, 'compra' as tipo, p.nombre as contraparte,
                c.numero_factura, l.producto_id, l.cantidad_comprada as cantidad, l.id as desempate
           from lotes_compra l
           join compras c on c.id = l.compra_id
           left join proveedores p on p.id = c.proveedor_id
          where cast(l.id as nvarchar(20)) in (select lote_id from lotes)
         union all
         select v.fecha, v.creado_en, 1 as orden, 'venta' as tipo, cl.nombre as contraparte,
                v.numero_factura, l.producto_id, v.cantidad, v.id as desempate
           from ventas v
           join lotes_compra l on l.id = v.lote_compra_id
           left join clientes cl on cl.id = v.cliente_id
          where cast(l.id as nvarchar(20)) in (select lote_id from lotes)
       ) e
       join productos pr on pr.id = e.producto_id
      order by e.fecha, e.creado_en, e.orden, e.desempate`,
    valores,
    "armar el reporte del cuadre",
  );

  const productos = new Map<string, ProductoMovimiento>();
  for (const e of eventos) {
    if (!productos.has(e.producto_id)) productos.set(e.producto_id, { id: e.producto_id, nombre: e.producto, unidad: e.unidad });
  }
  const columnas = [...productos.values()].sort((a, b) =>
    a.unidad === b.unidad
      ? a.nombre.localeCompare(b.nombre, "es")
      : a.unidad === UNIDAD_GALONES ? -1 : b.unidad === UNIDAD_GALONES ? 1 : a.unidad.localeCompare(b.unidad),
  );

  const corrido: Record<string, number> = Object.fromEntries(columnas.map((p) => [p.id, 0]));
  const filas = eventos.map((e): FilaMovimiento => {
    const cantidad = Number(e.cantidad);
    const nuevo = (corrido[e.producto_id] ?? 0) + (e.tipo === "compra" ? cantidad : -cantidad);
    // Centésimas: la suma de decimales en coma flotante no debe dejar 0.30000000000000004.
    corrido[e.producto_id] = Math.round(nuevo * 100) / 100;
    return {
      fecha: String(e.fecha).slice(0, 10),
      tipo: e.tipo,
      contraparte: e.contraparte,
      numero_factura: e.numero_factura,
      producto_id: e.producto_id,
      cantidad,
      existencias: { ...corrido },
    };
  });
  return { productos: columnas, filas };
}
