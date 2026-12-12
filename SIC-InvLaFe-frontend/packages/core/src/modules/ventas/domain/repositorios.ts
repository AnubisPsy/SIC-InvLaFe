import type { ID } from "../../../shared/tipos";
import type {
  FiltroVentas,
  MovimientosCliente,
  NuevaVenta,
  NuevoPagoCliente,
  PagoCliente,
  ReporteCarga,
  ResumenCobroCliente,
  ResumenVentas,
  Venta,
  VentaDetalle,
} from "./entidades";

export interface RepositorioVentas {
  listar(filtro?: FiltroVentas): Promise<VentaDetalle[]>;
  /** Totales de todas las ventas del filtro (sin el tope del listado). */
  resumen(filtro?: FiltroVentas): Promise<ResumenVentas>;
  /** Reporte de Control de carga: una fila por factura, con todo el filtro. */
  reportePorFactura(filtro?: FiltroVentas): Promise<ReporteCarga>;
  /** Ventas con saldo del filtro sumadas por cliente, del mayor saldo al menor. */
  deudaPorCliente(filtro?: FiltroVentas): Promise<ResumenCobroCliente[]>;
  /** Reporte de cobro a clientes (aperturas y abonos con su saldo) y sus totales. */
  movimientosCliente(filtro?: FiltroVentas): Promise<MovimientosCliente>;
  obtener(id: ID): Promise<VentaDetalle | null>;
  /** Ventas de un lote, para la trazabilidad del cuadre de galones. */
  listarPorLote(loteCompraId: ID): Promise<VentaDetalle[]>;
  /** Ventas de varios lotes en una sola consulta, para el listado del cuadre. */
  listarPorLotes(loteCompraIds: readonly ID[]): Promise<VentaDetalle[]>;

  /**
   * Inserta la venta. No toca el lote: el descuento de existencia lo coordina
   * el caso de uso `registrarVenta` para poder compensarlo si algo falla.
   */
  /** El servidor valida, calcula el valor total y descuenta la existencia. */
  crear(datos: NuevaVenta): Promise<Venta>;
  eliminar(id: ID): Promise<void>;
}

export interface RepositorioPagosCliente {
  listarPorVenta(ventaId: ID): Promise<PagoCliente[]>;
  crear(datos: NuevoPagoCliente): Promise<PagoCliente>;
  eliminar(id: ID): Promise<void>;
}
