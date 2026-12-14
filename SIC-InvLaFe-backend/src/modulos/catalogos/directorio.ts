import { redondear2 } from "../../compartido/consultas.js";
import { ErrorConflicto, ErrorNoEncontrado } from "../../compartido/errores.js";
import { consultar, consultarUno } from "../../infraestructura/db/pool.js";
import { CIFRAS_COMPRA } from "../compras/servicio.js";
import {
  CLIENTES,
  PRODUCTOS,
  PROVEEDORES,
  eliminar,
  listar,
  obtener,
  type DefinicionCatalogo,
  type Registro,
} from "./servicio.js";

/**
 * Directorio de cada catálogo: los registros con su uso (cuántos movimientos
 * tienen y la fecha del último) y, para clientes y proveedores, su saldo.
 *
 * Lo pide solo la pantalla del catálogo: los desplegables de las demás
 * pantallas siguen leyendo la lista simple, sin estas cuentas.
 *
 * El saldo es dinero que hoy solo ven Cobros y Pago a proveedor: la ruta lo
 * incluye solo si el solicitante tiene «ver» en esa pantalla (`conSaldo`).
 */

/** Uso de un cliente: sus ventas y cotizaciones. */
export interface UsoCliente {
  ventas: number;
  cotizaciones: number;
  /** Fecha (`YYYY-MM-DD`) de su venta o cotización más reciente; null si no tiene. */
  ultimaActividad: string | null;
}

/** Uso de un proveedor: sus compras. */
export interface UsoProveedor {
  compras: number;
  ultimaActividad: string | null;
}

/** Uso de un producto: las compras, ventas y cotizaciones en que aparece. */
export interface UsoProducto {
  compras: number;
  ventas: number;
  cotizaciones: number;
  ultimaActividad: string | null;
}

export type EntradaDirectorio<U> = Registro & {
  uso: U;
  /** Clientes: por cobrar; proveedores: por pagar. Solo con `conSaldo`. */
  saldo?: number;
  /** Productos: existencia disponible, en la unidad del producto. */
  existencia?: number;
};

export interface ResumenDirectorio {
  total: number;
  /** Registros sin ningún movimiento: se pueden eliminar. */
  sinMovimientos: number;
  /** Con saldo (solo con `conSaldo`): cuántos y la suma. */
  conSaldo?: number;
  saldoTotal?: number;
  /** Productos con existencia disponible. */
  conExistencia?: number;
}

export interface Directorio<U> {
  registros: EntradaDirectorio<U>[];
  resumen: ResumenDirectorio;
  /** Si el solicitante ve los saldos: la pantalla decide si muestra la columna. */
  conSaldo: boolean;
}

/** La más reciente de varias fechas `YYYY-MM-DD` (se comparan como texto). */
function masReciente(...fechas: (string | null | undefined)[]): string | null {
  return fechas.reduce<string | null>((max, f) => (f && (!max || f > max) ? f : max), null);
}

function armar<U, F extends { id: number | string }>(
  base: Registro[],
  filas: F[],
  aEntrada: (fila: F | undefined) => { uso: U; saldo?: number; existencia?: number },
  movimientos: (uso: U) => number,
  conSaldo: boolean,
): Directorio<U> {
  const porId = new Map(filas.map((fila) => [String(fila.id), fila]));
  const registros = base.map((registro) => {
    const { uso, saldo, existencia } = aEntrada(porId.get(registro.id));
    return {
      ...registro,
      uso,
      ...(conSaldo && saldo !== undefined ? { saldo } : {}),
      ...(existencia !== undefined ? { existencia } : {}),
    };
  });
  const resumen: ResumenDirectorio = {
    total: registros.length,
    sinMovimientos: registros.filter((r) => movimientos(r.uso) === 0).length,
  };
  if (conSaldo) {
    const conDeuda = registros.filter((r) => (r.saldo ?? 0) > 0);
    resumen.conSaldo = conDeuda.length;
    resumen.saldoTotal = redondear2(conDeuda.reduce((suma, r) => suma + (r.saldo ?? 0), 0));
  }
  if (registros.some((r) => r.existencia !== undefined)) {
    resumen.conExistencia = registros.filter((r) => (r.existencia ?? 0) > 0).length;
  }
  return { registros, resumen, conSaldo };
}

export async function directorioClientes(conSaldo: boolean): Promise<Directorio<UsoCliente>> {
  const [base, filas] = await Promise.all([
    listar(CLIENTES),
    consultar<{ id: number; ventas: number; cotizaciones: number; por_cobrar: number; ultima_venta: string | null; ultima_cotizacion: string | null }>(
      `select c.id, v.ventas, q.cotizaciones, round(v.por_cobrar, 2) as por_cobrar,
              v.ultima as ultima_venta, q.ultima as ultima_cotizacion
         from clientes c
         cross apply (select count(*) as ventas, isnull(sum(saldo_pendiente), 0) as por_cobrar, max(fecha) as ultima
                        from ventas where cliente_id = c.id) v
         cross apply (select count(*) as cotizaciones, max(fecha) as ultima
                        from cotizaciones where cliente_id = c.id) q`,
      [],
      "calcular el uso de los clientes",
    ),
  ]);
  return armar<UsoCliente, (typeof filas)[number]>(
    base,
    filas,
    (fila) => ({
      uso: {
        ventas: Number(fila?.ventas ?? 0),
        cotizaciones: Number(fila?.cotizaciones ?? 0),
        ultimaActividad: masReciente(fila?.ultima_venta, fila?.ultima_cotizacion),
      },
      saldo: Number(fila?.por_cobrar ?? 0),
    }),
    (uso) => uso.ventas + uso.cotizaciones,
    conSaldo,
  );
}

export async function directorioProveedores(conSaldo: boolean): Promise<Directorio<UsoProveedor>> {
  const [base, filas] = await Promise.all([
    listar(PROVEEDORES),
    // El saldo de cada compra con las mismas reglas que Compras (`CIFRAS_COMPRA`).
    consultar<{ id: number; compras: number; por_pagar: number; ultima: string | null }>(
      `select p.id, k.compras, round(k.por_pagar, 2) as por_pagar, k.ultima
         from proveedores p
         cross apply (select count(*) as compras, isnull(sum(cifras.saldo_pendiente), 0) as por_pagar,
                             max(c.fecha) as ultima
                        from compras c
                        ${CIFRAS_COMPRA}
                       where c.proveedor_id = p.id) k`,
      [],
      "calcular el uso de los proveedores",
    ),
  ]);
  return armar<UsoProveedor, (typeof filas)[number]>(
    base,
    filas,
    (fila) => ({
      uso: { compras: Number(fila?.compras ?? 0), ultimaActividad: fila?.ultima ?? null },
      saldo: Number(fila?.por_pagar ?? 0),
    }),
    (uso) => uso.compras,
    conSaldo,
  );
}

export async function directorioProductos(): Promise<Directorio<UsoProducto>> {
  const [base, filas] = await Promise.all([
    listar(PRODUCTOS),
    consultar<{
      id: number;
      compras: number;
      ventas: number;
      cotizaciones: number;
      disponible: number;
      ultima_compra: string | null;
      ultima_venta: string | null;
      ultima_cotizacion: string | null;
    }>(
      `select pr.id, l.compras, round(l.disponible, 2) as disponible, v.ventas, q.cotizaciones,
              l.ultima as ultima_compra, v.ultima as ultima_venta, q.ultima as ultima_cotizacion
         from productos pr
         cross apply (select count(distinct lc.compra_id) as compras, isnull(sum(lc.cantidad_disponible), 0) as disponible,
                             max(c.fecha) as ultima
                        from lotes_compra lc join compras c on c.id = lc.compra_id
                       where lc.producto_id = pr.id) l
         cross apply (select count(*) as ventas, max(v.fecha) as ultima
                        from ventas v join lotes_compra lv on lv.id = v.lote_compra_id
                       where lv.producto_id = pr.id) v
         cross apply (select count(distinct ci.cotizacion_id) as cotizaciones, max(co.fecha) as ultima
                        from cotizacion_items ci join cotizaciones co on co.id = ci.cotizacion_id
                       where ci.producto_id = pr.id) q`,
      [],
      "calcular el uso de los productos",
    ),
  ]);
  return armar<UsoProducto, (typeof filas)[number]>(
    base,
    filas,
    (fila) => ({
      uso: {
        compras: Number(fila?.compras ?? 0),
        ventas: Number(fila?.ventas ?? 0),
        cotizaciones: Number(fila?.cotizaciones ?? 0),
        ultimaActividad: masReciente(fila?.ultima_compra, fila?.ultima_venta, fila?.ultima_cotizacion),
      },
      existencia: Number(fila?.disponible ?? 0),
    }),
    (uso) => uso.compras + uso.ventas + uso.cotizaciones,
    false,
  );
}

/** «1 venta», «3 ventas». */
function cuantos(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** «a», «a y b», «a, b y c». */
function enumerar(partes: string[]): string {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

/**
 * Por qué no se puede eliminar un registro, en palabras: «tiene 3 ventas y
 * 1 cotización». Null si no tiene movimientos. Cuenta lo mismo que las claves
 * foráneas que impedirían el borrado.
 */
export async function motivoEnUso(def: DefinicionCatalogo, id: string): Promise<string | null> {
  if (def === CLIENTES) {
    const fila = await consultarUno<{ ventas: number; cotizaciones: number }>(
      `select (select count(*) from ventas where cliente_id = $1) as ventas,
              (select count(*) from cotizaciones where cliente_id = $1) as cotizaciones`,
      [id],
      "revisar el uso del cliente",
    );
    const ventas = Number(fila?.ventas ?? 0), cotizaciones = Number(fila?.cotizaciones ?? 0);
    const partes = [
      ...(ventas > 0 ? [cuantos(ventas, "venta", "ventas")] : []),
      ...(cotizaciones > 0 ? [cuantos(cotizaciones, "cotización", "cotizaciones")] : []),
    ];
    return partes.length ? `tiene ${enumerar(partes)}` : null;
  }
  if (def === PROVEEDORES) {
    const fila = await consultarUno<{ compras: number }>(
      "select count(*) as compras from compras where proveedor_id = $1",
      [id],
      "revisar el uso del proveedor",
    );
    const compras = Number(fila?.compras ?? 0);
    return compras > 0 ? `tiene ${cuantos(compras, "compra", "compras")}` : null;
  }
  const fila = await consultarUno<{ compras: number; cotizaciones: number }>(
    `select (select count(distinct compra_id) from lotes_compra where producto_id = $1) as compras,
            (select count(distinct cotizacion_id) from cotizacion_items where producto_id = $1) as cotizaciones`,
    [id],
    "revisar el uso del producto",
  );
  const compras = Number(fila?.compras ?? 0), cotizaciones = Number(fila?.cotizaciones ?? 0);
  const partes = [
    ...(compras > 0 ? [cuantos(compras, "compra", "compras")] : []),
    ...(cotizaciones > 0 ? [cuantos(cotizaciones, "cotización", "cotizaciones")] : []),
  ];
  return partes.length ? `aparece en ${enumerar(partes)}` : null;
}

/**
 * Elimina un registro sin movimientos. Con movimientos responde 409 diciendo
 * cuáles («No se puede eliminar «Ana»: tiene 3 ventas y 1 cotización.») en
 * lugar del aviso genérico de la clave foránea, que sigue como última barrera.
 */
export async function eliminarSiLibre(def: DefinicionCatalogo, id: string): Promise<void> {
  const registro = await obtener(def, id);
  if (!registro) throw new ErrorNoEncontrado(`No se encontró el ${def.etiqueta}.`);
  const motivo = await motivoEnUso(def, id);
  if (motivo) {
    throw new ErrorConflicto(
      `No se puede eliminar «${registro.nombre}»: ${motivo}. Los movimientos registrados lo necesitan.`,
    );
  }
  await eliminar(def, id);
}
