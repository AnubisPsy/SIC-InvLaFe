import { ErrorNoEncontrado } from "../../../shared/errores";
import { normalizar } from "../../../shared/texto";
import type { ID } from "../../../shared/tipos";
import type {
  FilaLedgerCliente,
  FiltroVentas,
  NuevaVenta,
  NuevoPagoCliente,
  PagoCliente,
  ResumenCobroCliente,
  Venta,
  VentaDetalle,
} from "../domain/entidades";
import {
  agruparCobrosPorCliente,
  construirLedgerCliente,
  validarAbonoCliente,
} from "../domain/entidades";
import type {
  RepositorioPagosCliente,
  RepositorioVentas,
} from "../domain/repositorios";

export interface CasosUsoVentas {
  listarVentas(filtro?: FiltroVentas): Promise<VentaDetalle[]>;
  obtenerVenta(id: ID): Promise<VentaDetalle>;
  /** Registra la venta y descuenta la existencia del lote (una transacción del servidor). */
  registrarVenta(datos: NuevaVenta): Promise<Venta>;
  /** Elimina la venta y devuelve la existencia al lote (una transacción del servidor). */
  anularVenta(id: ID): Promise<void>;

  listarAbonosDeVenta(ventaId: ID): Promise<PagoCliente[]>;
  registrarAbonoCliente(datos: NuevoPagoCliente): Promise<PagoCliente>;
  /**
   * Elimina el abono. El backend borra el abono y restituye su monto al
   * saldo pendiente de la venta en una sola transacción (a diferencia de
   * `eliminarAbono` de compras, aquí `saldoPendiente` es una columna propia
   * de `ventas` y no se puede dejar descuadrada entre dos llamadas).
   */
  eliminarAbonoCliente(id: ID): Promise<void>;

  /** Saldos agrupados por cliente para la pantalla de cobros. */
  resumenCobrosPorCliente(filtro?: FiltroVentas): Promise<ResumenCobroCliente[]>;

  /**
   * Ledger histórico para el reporte: cada venta del filtro con cada uno de
   * sus abonos como fila propia, recortado al rango de fechas pedido.
   */
  listarMovimientosCliente(filtro?: FiltroVentas): Promise<FilaLedgerCliente[]>;
}

export function crearCasosUsoVentas(deps: {
  ventas: RepositorioVentas;
  pagos: RepositorioPagosCliente;
}): CasosUsoVentas {
  const { ventas, pagos } = deps;

  /** Filtros que dependen de tablas embebidas y no se pueden expresar en la consulta. */
  function aplicarFiltrosDerivados(
    resultado: VentaDetalle[],
    filtro: FiltroVentas,
  ): VentaDetalle[] {
    let items = resultado;

    if (filtro.productoId) {
      items = items.filter((venta) => venta.lote?.productoId === filtro.productoId);
    }

    const busqueda = normalizar(filtro.busqueda);
    if (busqueda) {
      items = items.filter((venta) =>
        [
          venta.numeroFactura,
          venta.cliente?.nombre,
          venta.lote?.producto?.nombre,
          venta.lote?.numeroFactura,
        ]
          .map(normalizar)
          .some((campo) => campo.includes(busqueda)),
      );
    }

    return items;
  }

  async function listar(filtro: FiltroVentas = {}): Promise<VentaDetalle[]> {
    return aplicarFiltrosDerivados(await ventas.listar(filtro), filtro);
  }

  return {
    listarVentas: listar,

    async obtenerVenta(id) {
      const venta = await ventas.obtener(id);
      if (!venta) throw new ErrorNoEncontrado("la venta", id);
      return venta;
    },

    /**
     * El backend valida, descuenta la existencia y registra la venta en una
     * sola transacción, y calcula el valor total. Aquí solo se llama.
     */
    registrarVenta: (datos) => ventas.crear(datos),

    /**
     * El backend borra la venta y devuelve su cantidad al lote en una sola
     * transacción; rechaza con 409 si la venta ya tiene abonos.
     */
    anularVenta: (id) => ventas.eliminar(id),

    listarAbonosDeVenta: (ventaId) => pagos.listarPorVenta(ventaId),
    eliminarAbonoCliente: (id) => pagos.eliminar(id),

    /**
     * El backend descuenta el saldo y crea el abono en una sola transacción;
     * aquí solo se valida (con el saldo que se acaba de leer, para un
     * mensaje de error inmediato) y se llama al endpoint.
     */
    async registrarAbonoCliente(datos) {
      const venta = await ventas.obtener(datos.ventaId);
      if (!venta) throw new ErrorNoEncontrado("la venta", datos.ventaId);

      const validos = validarAbonoCliente(datos, venta.saldoPendiente);
      return pagos.crear(validos);
    },

    async resumenCobrosPorCliente(filtro = {}) {
      const items = await listar({ ...filtro, soloConSaldo: true });
      return agruparCobrosPorCliente(items);
    },

    /**
     * Mismo razonamiento que `listarMovimientosProveedor`: las ventas y sus
     * abonos se piden sin filtro de fecha para que el saldo de cada fila
     * refleje el historial completo, y el recorte al rango pedido se aplica
     * al final, sobre las filas ya calculadas.
     */
    async listarMovimientosCliente(filtro = {}) {
      const { desde, hasta, ...sinFecha } = filtro;
      const relevantes = await listar(sinFecha);
      const ventaIds = relevantes.map((venta) => venta.id);

      const todosPagos =
        ventaIds.length > 0 ? await pagos.listarEnRango({ ventaIds }) : [];

      const ledger = construirLedgerCliente(relevantes, todosPagos);

      return ledger.filter((fila) => {
        if (desde && fila.fecha < desde) return false;
        if (hasta && fila.fecha > hasta) return false;
        return true;
      });
    },
  };
}
