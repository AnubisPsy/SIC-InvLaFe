import type { ID } from "../../../shared/tipos";
import type {
  Compra,
  CompraDetalle,
  FiltroCompras,
  FiltroLotes,
  LoteCompraDetalle,
  MovimientosProveedor,
  NuevaCompra,
  NuevoPagoProveedor,
  PagoProveedor,
  ResumenCompras,
} from "./entidades";

export interface RepositorioCompras {
  /** Compras con su proveedor, sus líneas y sus cifras, ya filtradas por el backend. */
  listar(filtro?: FiltroCompras): Promise<CompraDetalle[]>;
  obtener(id: ID): Promise<CompraDetalle | null>;
  /** Totales de todas las compras del filtro, sin el tope del listado. */
  resumen(filtro?: FiltroCompras): Promise<ResumenCompras>;
  /** Reporte de pago a proveedor (aperturas y abonos con su saldo) y sus totales. */
  movimientos(filtro?: FiltroCompras): Promise<MovimientosProveedor>;
  /** Inserta la cabecera y sus líneas; el backend lo hace en una sola transacción. */
  crear(datos: NuevaCompra): Promise<Compra>;
  /**
   * Borra la compra y, en cascada, sus líneas y sus abonos. El backend lo
   * rechaza si alguna línea ya tiene galones despachados.
   */
  eliminar(id: ID): Promise<void>;
}

export interface RepositorioLotes {
  /** Líneas de inventario enriquecidas con proveedor y producto. */
  listar(filtro?: FiltroLotes): Promise<LoteCompraDetalle[]>;
  obtener(id: ID): Promise<LoteCompraDetalle | null>;
  /** Solo las líneas con existencia disponible, para el selector de ventas. */
  listarDisponibles(filtro?: FiltroLotes): Promise<LoteCompraDetalle[]>;

  /**
   * Descuenta existencia de la línea de forma condicional.
   *
   * Devuelve `false` si otra escritura cambió la disponibilidad entre la
   * lectura y el descuento. El caso de uso lo traduce en un conflicto para que
   * el usuario reintente con el dato fresco.
   */
  descontarExistencia(
    id: ID,
    cantidad: number,
    disponibleEsperada: number,
  ): Promise<boolean>;

  /** Devuelve existencia. Se usa para compensar una venta fallida o anulada. */
  devolverExistencia(id: ID, cantidad: number): Promise<void>;
}

export interface RepositorioPagosProveedor {
  listarPorCompra(compraId: ID): Promise<PagoProveedor[]>;
  /** El backend valida que el abono no supere el saldo de la factura. */
  crear(datos: NuevoPagoProveedor): Promise<PagoProveedor>;
  eliminar(id: ID): Promise<void>;
}
