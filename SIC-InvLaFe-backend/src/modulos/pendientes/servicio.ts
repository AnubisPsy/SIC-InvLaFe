import { hoyEnNegocio } from "../../compartido/fechas.js";
import { consultar, consultarUno } from "../../infraestructura/db/pool.js";
import { sumaEnGalones, unirCategoria } from "../../compartido/productos.js";
import { UNIDAD_GALONES } from "../../compartido/unidades.js";
import { MODULOS, type Accion, type ClaveModulo } from "../acceso/modulos.js";
import { consultarCuadre, resumirCuadre, TOLERANCIA_GALONES } from "../inventario/cuadre.js";

/**
 * Lo que está abierto hoy: quién debe, a quién se le debe, qué hay en
 * existencia y qué lotes no cuadran. Todo sale calculado de SQL; la pantalla
 * solo lo pinta.
 *
 * Cada sección se consulta solo si el rol puede verla. Las que no, ni se
 * calculan ni viajan: llegan como `null`.
 */

/** Un monto por debajo de medio centavo es ruido de redondeo, no deuda. */
const MEDIO_CENTAVO = 0.005;
/** Filas por sección; los totales cuentan todas. */
const FILAS_POR_SECCION = 5;
const LOTES_EN_EXISTENCIA = 8;

export interface SeccionDeudas {
  total: number;
  documentos: number;
  contrapartes: number;
  filas: {
    id: string;
    nombre: string;
    saldo: number;
    documentos: number;
    fecha_mas_antigua: string;
    dias_mas_antigua: number;
  }[];
}

export interface SeccionExistencia {
  /** Galones en existencia: solo los productos que se miden en 'gal'. */
  total: number;
  /** Los productos en otra unidad (el aceite, en cajas), cada uno aparte: no se suman a los galones. */
  otros: { producto: string; unidad: string; disponible: number }[];
  lotes: number;
  por_producto: { producto_id: string; producto: string; unidad: string; disponible: number; lotes: number }[];
  por_lote: {
    lote_id: string;
    fecha: string;
    numero_factura: string | null;
    proveedor: string | null;
    producto: string | null;
    unidad: string;
    comprada: number;
    disponible: number;
    porcentaje_disponible: number;
  }[];
}

export interface SeccionNoCuadran {
  lotes: number;
  filas: {
    lote_id: string;
    fecha: string;
    numero_factura: string | null;
    proveedor: string | null;
    producto: string | null;
    unidad: string;
    diferencia: number;
  }[];
}

export interface Pendientes {
  hoy: string;
  por_cobrar: SeccionDeudas | null;
  por_pagar: SeccionDeudas | null;
  existencia: SeccionExistencia | null;
  no_cuadran: SeccionNoCuadran | null;
}

type Puede = (modulo: ClaveModulo, accion: Accion) => boolean;

/** Qué secciones ve cada rol. Mismos módulos que usaba la pantalla Inicio. */
export function seccionesVisibles(puede: Puede) {
  const ver = (modulo: ClaveModulo) => puede(modulo, "ver");
  return {
    porCobrar: ver(MODULOS.CONTROL_CARGA) || ver(MODULOS.COBRO_CLIENTES),
    porPagar: ver(MODULOS.PAGO_PROVEEDOR) || ver(MODULOS.CONTROL_ACEITE),
    existencia:
      ver(MODULOS.PAGO_PROVEEDOR) || ver(MODULOS.CONTROL_ACEITE) || ver(MODULOS.CUADRE_GALONES),
    noCuadran: ver(MODULOS.CUADRE_GALONES),
  };
}

export async function obtenerPendientes(puede: Puede): Promise<Pendientes> {
  const hoy = hoyEnNegocio();
  const visibles = seccionesVisibles(puede);

  const [porCobrar, porPagar, existencia, noCuadran] = await Promise.all([
    visibles.porCobrar ? porCobrarPorCliente(hoy) : null,
    visibles.porPagar ? porPagarPorProveedor(hoy) : null,
    visibles.existencia ? existenciaActual() : null,
    visibles.noCuadran ? lotesQueNoCuadran() : null,
  ]);

  return { hoy, por_cobrar: porCobrar, por_pagar: porPagar, existencia, no_cuadran: noCuadran };
}

// --- Por cobrar ------------------------------------------------------------------

/** El saldo de la venta vive en `ventas.saldo_pendiente`; cada abono lo baja. */
async function porCobrarPorCliente(hoy: string): Promise<SeccionDeudas> {
  const abiertas = `select v.cliente_id, v.fecha, v.saldo_pendiente
                      from ventas v
                     where v.saldo_pendiente >= ${MEDIO_CENTAVO}`;

  const [totales, filas] = await Promise.all([
    consultarUno<{ total: number; documentos: number; contrapartes: number }>(
      `select round(isnull(sum(a.saldo_pendiente), 0), 2) as total,
              count(*) as documentos,
              count(distinct a.cliente_id) as contrapartes
         from (${abiertas}) a`,
      [],
      "calcular lo que está por cobrar",
    ),
    consultar<SeccionDeudas["filas"][number]>(
      `select top (${FILAS_POR_SECCION})
              cast(a.cliente_id as nvarchar(20)) as id,
              cl.nombre,
              round(sum(a.saldo_pendiente), 2) as saldo,
              count(*) as documentos,
              min(a.fecha) as fecha_mas_antigua,
              datediff(day, min(a.fecha), cast($1 as date)) as dias_mas_antigua
         from (${abiertas}) a
         join clientes cl on cl.id = a.cliente_id
        group by a.cliente_id, cl.nombre
        order by saldo desc, cl.nombre`,
      [hoy],
      "agrupar lo que está por cobrar",
    ),
  ]);

  return aSeccionDeudas(totales, filas);
}

// --- Por pagar -------------------------------------------------------------------

/**
 * El saldo de una compra no se guarda: es el valor de la factura menos la
 * suma de sus abonos, sin bajar de cero y redondeado a centavos.
 */
async function porPagarPorProveedor(hoy: string): Promise<SeccionDeudas> {
  const abiertas = `select s.proveedor_id, s.fecha, s.saldo
                      from (
                        select c.proveedor_id, c.fecha,
                               round(case when c.valor_factura - isnull(pg.pagado, 0) > 0
                                          then c.valor_factura - isnull(pg.pagado, 0) else 0 end, 2) as saldo
                          from compras c
                         outer apply (select round(sum(p.monto), 2) as pagado
                                        from pagos_proveedor p
                                       where p.compra_id = c.id) pg
                      ) s
                     where s.saldo >= ${MEDIO_CENTAVO}`;

  const [totales, filas] = await Promise.all([
    consultarUno<{ total: number; documentos: number; contrapartes: number }>(
      `select round(isnull(sum(a.saldo), 0), 2) as total,
              count(*) as documentos,
              count(distinct a.proveedor_id) as contrapartes
         from (${abiertas}) a`,
      [],
      "calcular lo que está por pagar",
    ),
    consultar<SeccionDeudas["filas"][number]>(
      `select top (${FILAS_POR_SECCION})
              cast(a.proveedor_id as nvarchar(20)) as id,
              pv.nombre,
              round(sum(a.saldo), 2) as saldo,
              count(*) as documentos,
              min(a.fecha) as fecha_mas_antigua,
              datediff(day, min(a.fecha), cast($1 as date)) as dias_mas_antigua
         from (${abiertas}) a
         join proveedores pv on pv.id = a.proveedor_id
        group by a.proveedor_id, pv.nombre
        order by saldo desc, pv.nombre`,
      [hoy],
      "agrupar lo que está por pagar",
    ),
  ]);

  return aSeccionDeudas(totales, filas);
}

function aSeccionDeudas(
  totales: { total: number; documentos: number; contrapartes: number } | null,
  filas: SeccionDeudas["filas"],
): SeccionDeudas {
  return {
    total: Number(totales?.total ?? 0),
    documentos: Number(totales?.documentos ?? 0),
    contrapartes: Number(totales?.contrapartes ?? 0),
    filas: filas.map((fila) => ({
      ...fila,
      saldo: Number(fila.saldo),
      documentos: Number(fila.documentos),
      dias_mas_antigua: Number(fila.dias_mas_antigua),
    })),
  };
}

// --- Existencia ------------------------------------------------------------------

async function existenciaActual(): Promise<SeccionExistencia> {
  const conExistencia = `l.cantidad_disponible >= ${TOLERANCIA_GALONES}`;

  const [porProducto, porLote] = await Promise.all([
    consultar<SeccionExistencia["por_producto"][number] & { suma_galones: number }>(
      `select cast(pr.id as nvarchar(20)) as producto_id, pr.nombre as producto, pr.unidad,
              round(sum(l.cantidad_disponible), 2) as disponible,
              count(*) as lotes,
              case when ${sumaEnGalones("pr", "ca")} then 1 else 0 end as suma_galones
         from lotes_compra l
         join productos pr on pr.id = l.producto_id
         ${unirCategoria("pr", "ca")}
        where ${conExistencia}
        group by pr.id, pr.nombre, pr.unidad, ca.clave
        order by pr.nombre`,
      [],
      "calcular la existencia por producto",
    ),
    // Del más antiguo al más nuevo: es el orden en que conviene despacharlos.
    consultar<SeccionExistencia["por_lote"][number]>(
      `select top (${LOTES_EN_EXISTENCIA})
              cast(l.id as nvarchar(20)) as lote_id, c.fecha, c.numero_factura,
              pv.nombre as proveedor, pr.nombre as producto, isnull(pr.unidad, 'gal') as unidad,
              round(l.cantidad_comprada, 2) as comprada,
              round(l.cantidad_disponible, 2) as disponible,
              case when l.cantidad_comprada > 0
                   then round(l.cantidad_disponible * 100.0 / l.cantidad_comprada, 1)
                   else 0 end as porcentaje_disponible
         from lotes_compra l
         join compras c on c.id = l.compra_id
         left join proveedores pv on pv.id = c.proveedor_id
         left join productos pr on pr.id = l.producto_id
        where ${conExistencia}
        order by c.fecha, l.creado_en`,
      [],
      "listar los lotes con existencia",
    ),
  ]);

  // `suma_galones` decide el total y no viaja: la pantalla recibe `total` y `otros`.
  const productos = porProducto.map(({ suma_galones: _, ...fila }) => ({
    ...fila,
    disponible: Number(fila.disponible),
    lotes: Number(fila.lotes),
  }));
  const sumanGalones = new Set(porProducto.filter((fila) => Number(fila.suma_galones) === 1).map((fila) => fila.producto_id));

  const sumar = (lista: typeof productos) => Number(lista.reduce((t, p) => t + p.disponible, 0).toFixed(2));
  // Solo el combustible en galones suma en el total; lo demás va en `otros`, con su unidad.
  const enGalones = (p: (typeof productos)[number]) => sumanGalones.has(p.producto_id);
  return {
    total: sumar(productos.filter(enGalones)),
    otros: productos
      .filter((p) => !enGalones(p))
      .map((p) => ({ producto: p.producto, unidad: p.unidad, disponible: p.disponible })),
    lotes: productos.reduce((t, p) => t + p.lotes, 0),
    por_producto: productos,
    por_lote: porLote.map((fila) => ({
      ...fila,
      comprada: Number(fila.comprada),
      disponible: Number(fila.disponible),
      porcentaje_disponible: Number(fila.porcentaje_disponible),
    })),
  };
}

// --- No cuadran ------------------------------------------------------------------

/** Misma regla que la pantalla Cuadre: `consultarCuadre` es la única implementación. */
async function lotesQueNoCuadran(): Promise<SeccionNoCuadran> {
  const [resumen, descuadrados] = await Promise.all([
    resumirCuadre({ limite: 100000 }),
    consultarCuadre({ soloDescuadrados: true, limite: FILAS_POR_SECCION }),
  ]);

  return {
    // De cualquier unidad: un lote de aceite que no cuadra también cuenta.
    lotes: resumen.lotes_descuadrados,
    filas: descuadrados.map(({ lote, diferencia }) => {
      const compra = lote.compra as { fecha?: string; numero_factura?: string | null; proveedor?: { nombre?: string } | null } | null;
      const producto = lote.producto as { nombre?: string; unidad?: string } | null;
      return {
        lote_id: String(lote.id),
        fecha: compra?.fecha ?? "",
        numero_factura: compra?.numero_factura ?? null,
        proveedor: compra?.proveedor?.nombre ?? null,
        producto: producto?.nombre ?? null,
        unidad: producto?.unidad ?? UNIDAD_GALONES,
        diferencia,
      };
    }),
  };
}
