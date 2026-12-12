import { ErrorValidacion } from "../../../shared/errores";
import { esFechaISOValida } from "../../../shared/fechas";
import {
  formatearMonto,
  redondearCantidad,
  redondearMonto,
  revisarImporte,
  sumarMontos,
} from "../../../shared/numeros";
import { textoONulo } from "../../../shared/texto";
import type { FechaHoraISO, FechaISO, ID, RangoFechas } from "../../../shared/tipos";
import type { Producto, Proveedor } from "../../catalogos/domain/entidades";
import type { CantidadEnUnidad, Unidad } from "../../../shared/unidades";

/**
 * Una compra es una factura del proveedor. Lleva dentro una o varias líneas,
 * porque en la práctica un mismo viaje trae diésel, regular y aceite.
 *
 * El importe no se deriva de las líneas: `valorFactura` es lo que el proveedor
 * cobra de verdad, y puede diferir de la suma por redondeos, descuentos o un
 * flete que la factura reparte pero el detalle no.
 */
export interface Compra {
  id: ID;
  proveedorId: ID;
  fecha: FechaISO;
  numeroFactura: string | null;
  valorFactura: number;
  creadoEn: FechaHoraISO;
}

/**
 * Línea de una compra, y unidad de inventario: es lo único de lo que pueden
 * salir ventas. `cantidadDisponible` es su saldo físico y solo lo mueve el
 * registro de ventas.
 *
 * Arrastra `fecha`, `numeroFactura` y `proveedorId` de su cabecera para que
 * quien solo mira inventario —el cuadre, el selector de ventas— no tenga que
 * cargar la compra entera.
 */
export interface LoteCompra {
  id: ID;
  compraId: ID;
  productoId: ID;
  cantidadComprada: number;
  precioUnitario: number;
  cantidadDisponible: number;
  creadoEn: FechaHoraISO;

  proveedorId: ID;
  fecha: FechaISO;
  numeroFactura: string | null;
}

/** Abono parcial al proveedor sobre una factura. */
export interface PagoProveedor {
  id: ID;
  compraId: ID;
  fecha: FechaISO;
  monto: number;
  creadoEn: FechaHoraISO;
}

export type EstadoPago = "pendiente" | "parcial" | "pagado";

/** Línea con proveedor y producto resueltos, lista para pintar. */
export interface LoteCompraDetalle extends LoteCompra {
  proveedor: Proveedor | null;
  producto: Producto | null;
  /** Derivada: cantidad comprada menos la disponible. */
  cantidadDespachada: number;
  /** Derivada: cantidad × precio. Lo que aporta la línea al total. */
  valorLinea: number;
}

/**
 * Compra con todo lo que la pantalla necesita mostrar. Las cifras las calcula
 * el backend (el saldo es `valorFactura` menos la suma de sus abonos, sin bajar
 * de cero); aquí solo se muestran.
 */
export interface CompraDetalle extends Compra {
  proveedor: Proveedor | null;
  lineas: LoteCompraDetalle[];
  totalPagado: number;
  saldoPendiente: number;
  estadoPago: EstadoPago;
  /** Suma de las líneas. */
  totalLineas: number;
  /**
   * Comprado y disponible por unidad (galones primero): una factura con
   * diésel y aceite no suma galones con cajas.
   */
  porUnidad: CantidadesDeCompra[];
  /** `true` si la factura difiere de la suma de las líneas (más de medio centavo). */
  difiereDeFactura: boolean;
}

export interface CantidadesDeCompra {
  unidad: Unidad;
  comprado: number;
  disponible: number;
}

/** Totales de todas las compras de un filtro, sin el tope del listado. */
export interface ResumenCompras {
  compras: number;
  facturado: number;
  pagado: number;
  saldo: number;
  /** Facturas sin saldar: pendientes o con abono parcial. */
  porSaldar: number;
  /** Porcentaje de lo facturado que ya se pagó, sin redondear: se muestra con `formatearPorcentaje`. */
  porcentajePagado: number;
  proveedoresConSaldo: number;
}

export const RESUMEN_COMPRAS_VACIO: ResumenCompras = {
  compras: 0,
  facturado: 0,
  pagado: 0,
  saldo: 0,
  porSaldar: 0,
  porcentajePagado: 0,
  proveedoresConSaldo: 0,
};

export interface NuevaLineaCompra {
  productoId: ID;
  cantidadComprada: number;
  precioUnitario: number;
}

export interface NuevaCompra {
  proveedorId: ID;
  fecha: FechaISO;
  numeroFactura: string | null;
  valorFactura: number;
  lineas: NuevaLineaCompra[];
}

export interface NuevoPagoProveedor {
  compraId: ID;
  fecha: FechaISO;
  monto: number;
}

/**
 * Filtro de compras: el listado, el resumen y los movimientos.
 *
 * Todos se aplican en el backend. El caso de uso solo traduce `soloProducto`
 * (clave de negocio) a `productoIds` con el catálogo.
 */
export interface FiltroCompras extends RangoFechas {
  proveedorId?: ID;
  productoId?: ID;
  /** Resuelto por el caso de uso a partir de `soloProducto`. */
  productoIds?: ID[];
  /** Filtra por la clave de negocio del producto; lo usa "Control de aceite". */
  soloProducto?: "aceite" | "combustible";
  estadoPago?: EstadoPago;
  busqueda?: string;
  limite?: number;
}

/**
 * Filtro de líneas de inventario, para el cuadre y el selector de ventas.
 *
 * Es distinto de `FiltroCompras` porque aquí la unidad es la línea: filtrar
 * por producto significa quedarse con las líneas de ese producto, no con las
 * facturas que lo contienen.
 */
export interface FiltroLotes extends RangoFechas {
  proveedorId?: ID;
  productoId?: ID;
  productoIds?: ID[];
  soloProducto?: "aceite" | "combustible";
  /** Solo líneas con existencia > 0, para el selector de ventas. */
  soloDisponibles?: boolean;
  /** Factura, proveedor o producto. La aplica el backend del cuadre (`/api/cuadre`). */
  busqueda?: string;
  limite?: number;
}

/** Tope de filas por consulta, para que un listado sin filtros no traiga la tabla entera. */
export const LIMITE_LOTES_POR_DEFECTO = 500;

/** Tope de líneas por compra: no es un límite del negocio, es una guarda del formulario. */
export const MAXIMO_LINEAS_COMPRA = 30;

// --- Reglas ------------------------------------------------------------------

/** Valor de factura que se propone en el formulario antes de que el usuario lo ajuste. */
export function valorFacturaSugerido(lineas: readonly NuevaLineaCompra[]): number {
  return sumarMontos(
    lineas.map((linea) => linea.cantidadComprada * linea.precioUnitario),
  );
}

export function valorDeLinea(cantidad: number, precio: number): number {
  return redondearMonto(cantidad * precio);
}

/** Cantidad ya despachada de la línea a través de ventas. */
export function cantidadDespachada(lote: LoteCompra): number {
  return redondearCantidad(Math.max(lote.cantidadComprada - lote.cantidadDisponible, 0));
}

/** Porcentaje de la línea consumido, para las barras de progreso del cuadre. */
export function porcentajeConsumido(lote: LoteCompra): number {
  if (lote.cantidadComprada <= 0) return 0;
  return Math.min(100, (cantidadDespachada(lote) / lote.cantidadComprada) * 100);
}

export function loteAgotado(lote: LoteCompra): boolean {
  return lote.cantidadDisponible <= 0.0001;
}

/**
 * Una compra sin líneas no existe: sería una factura de nada. Los errores de
 * cada línea se devuelven con la clave `lineas.<índice>.<campo>` para que el
 * formulario pueda pintarlos en la fila que les toca.
 */
export function validarNuevaCompra(datos: NuevaCompra): NuevaCompra {
  const campos: Record<string, string> = {};

  if (!datos.proveedorId) campos.proveedorId = "Selecciona el proveedor.";

  if (!datos.fecha || !esFechaISOValida(datos.fecha)) {
    campos.fecha = "Indica una fecha válida.";
  }

  const lineas = datos.lineas ?? [];
  if (lineas.length === 0) {
    campos.lineas = "Añade al menos un producto a la compra.";
  } else if (lineas.length > MAXIMO_LINEAS_COMPRA) {
    campos.lineas = `Una compra no puede pasar de ${MAXIMO_LINEAS_COMPRA} líneas.`;
  }

  const productosVistos = new Set<ID>();

  lineas.forEach((linea, indice) => {
    if (!linea.productoId) {
      campos[`lineas.${indice}.productoId`] = "Selecciona el producto.";
    } else if (productosVistos.has(linea.productoId)) {
      // Dos líneas del mismo producto darían dos lotes que compiten por la
      // misma existencia y confundirían el cuadre. Se suman en una.
      campos[`lineas.${indice}.productoId`] =
        "Este producto ya está en otra línea. Súmalo ahí.";
    } else {
      productosVistos.add(linea.productoId);
    }

    const errorCantidad = revisarImporte(linea.cantidadComprada, "La cantidad");
    if (errorCantidad) campos[`lineas.${indice}.cantidadComprada`] = errorCantidad;

    const errorPrecio = revisarImporte(linea.precioUnitario, "El precio unitario", { monto: true });
    if (errorPrecio) campos[`lineas.${indice}.precioUnitario`] = errorPrecio;
  });

  const errorValorFactura = revisarImporte(datos.valorFactura, "El valor de la factura", { monto: true });
  if (errorValorFactura) campos.valorFactura = errorValorFactura;

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos de la compra.", campos);
  }

  return {
    ...datos,
    numeroFactura: textoONulo(datos.numeroFactura),
    valorFactura: redondearMonto(datos.valorFactura),
    lineas: lineas.map((linea) => ({
      productoId: linea.productoId,
      cantidadComprada: redondearCantidad(linea.cantidadComprada),
      precioUnitario: redondearMonto(linea.precioUnitario),
    })),
  };
}

/**
 * Fila del reporte histórico de pago a proveedor (y de Control de aceite, que
 * es el mismo ledger filtrado a un producto).
 *
 * Reproduce cómo se anota en el cuaderno físico: una fila de "apertura" con la
 * factura completa, seguida de una fila por cada abono con su propia fecha,
 * cada una con el saldo que queda después de ese movimiento. La arma el
 * backend, con el saldo calculado sobre todo el historial de la factura.
 */
export interface FilaLedgerProveedor {
  fecha: FechaISO;
  tipo: "apertura" | "abono";
  compraId: ID;
  numeroFactura: string | null;
  proveedor: Proveedor | null;
  /**
   * Cantidades de la factura por unidad; solo en la apertura (vacío en los
   * abonos). Una factura con galones y cajas trae las dos, sin sumarlas.
   */
  cantidades: CantidadEnUnidad[];
  /** Precio implícito (valorFactura ÷ cantidad); solo en la apertura de una factura de una sola unidad. */
  precioUnitario: number | null;
  /** Cargo a la cuenta: el valor de la factura, solo en la apertura. */
  cargo: number | null;
  /** Abono aplicado a la factura; solo en las filas de abono. */
  abono: number | null;
  /** Saldo de la factura después de este movimiento. */
  saldo: number;
}

/** Reporte de pago a proveedor tal como lo arma el backend, con sus totales. */
export interface MovimientosProveedor {
  filas: FilaLedgerProveedor[];
  totales: { cargos: number; abonos: number };
}

export const MOVIMIENTOS_PROVEEDOR_VACIOS: MovimientosProveedor = {
  filas: [],
  totales: { cargos: 0, abonos: 0 },
};

/**
 * Un abono nunca puede exceder el saldo de la factura: si lo permitiéramos, el
 * proveedor quedaría con saldo negativo y el cuadre dejaría de cerrar.
 */
export function validarAbonoProveedor(
  datos: NuevoPagoProveedor,
  saldoActual: number,
): NuevoPagoProveedor {
  const campos: Record<string, string> = {};

  if (!datos.compraId) campos.compraId = "Selecciona la compra.";

  if (!datos.fecha || !esFechaISOValida(datos.fecha)) {
    campos.fecha = "Indica una fecha válida.";
  }

  const monto = redondearMonto(datos.monto);
  const errorMonto = revisarImporte(monto, "El monto del abono", { monto: true });
  if (errorMonto) {
    campos.monto = errorMonto;
  } else if (monto > saldoActual + 0.005) {
    campos.monto = `El abono no puede superar el saldo pendiente de ${formatearMonto(saldoActual)}.`;
  }

  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos del abono.", campos);
  }

  return { ...datos, monto };
}
