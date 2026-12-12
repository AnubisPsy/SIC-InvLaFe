import { ErrorNoEncontrado } from "../../../shared/errores";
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
} from "../domain/entidades";
import {
  validarAbonoProveedor,
  validarNuevaCompra,
} from "../domain/entidades";
import type {
  RepositorioCompras,
  RepositorioLotes,
  RepositorioPagosProveedor,
} from "../domain/repositorios";

export interface CasosUsoCompras {
  listarCompras(filtro?: FiltroCompras): Promise<CompraDetalle[]>;
  /** Totales de todas las compras del filtro (las tarjetas de la pantalla). */
  resumenCompras(filtro?: FiltroCompras): Promise<ResumenCompras>;
  obtenerCompra(id: ID): Promise<CompraDetalle>;
  registrarCompra(datos: NuevaCompra): Promise<Compra>;
  /**
   * Elimina la compra y, en cascada, sus líneas y sus abonos.
   *
   * El backend la bloquea si alguna línea ya tiene ventas despachadas: borrar
   * la compra borraría el lote del que esas ventas siguen dependiendo. No se
   * bloquea por los abonos porque, a diferencia de un cliente, el saldo al
   * proveedor se puede seguir reconciliando fuera de la app.
   */
  anularCompra(id: ID): Promise<void>;

  /** Líneas de inventario sueltas: alimentan el cuadre. */
  listarLotes(filtro?: FiltroLotes): Promise<LoteCompraDetalle[]>;
  /** Solo las que tienen existencia: alimentan el selector de ventas. */
  listarLotesDisponibles(filtro?: FiltroLotes): Promise<LoteCompraDetalle[]>;
  obtenerLote(id: ID): Promise<LoteCompraDetalle>;

  listarAbonos(compraId: ID): Promise<PagoProveedor[]>;
  registrarAbono(datos: NuevoPagoProveedor): Promise<PagoProveedor>;
  eliminarAbono(id: ID): Promise<void>;

  /**
   * Reporte histórico: cada factura del filtro con cada uno de sus abonos como
   * fila propia, recortado al rango de fechas pedido, y sus totales. Lo arma
   * el backend.
   */
  listarMovimientosProveedor(filtro?: FiltroCompras): Promise<MovimientosProveedor>;
}

export function crearCasosUsoCompras(deps: {
  compras: RepositorioCompras;
  lotes: RepositorioLotes;
  pagos: RepositorioPagosProveedor;
}): CasosUsoCompras {
  const { compras, lotes, pagos } = deps;

  async function listarLineas(
    filtro: FiltroLotes = {},
    soloDisponibles: boolean,
  ): Promise<LoteCompraDetalle[]> {
    const consulta = { ...filtro, soloDisponibles };
    // El backend filtra y ordena (por fecha de la compra, la más reciente primero).
    return soloDisponibles ? lotes.listarDisponibles(consulta) : lotes.listar(consulta);
  }

  const casosUso: CasosUsoCompras = {
    /**
     * El backend filtra todo (fechas, proveedor, producto, estado de pago y
     * búsqueda). El filtro por producto no recorta la factura: decide si entra,
     * así que en Control de aceite se sigue viendo qué más venía en el camión.
     */
    listarCompras: (filtro = {}) => compras.listar(filtro),

    resumenCompras: (filtro = {}) => compras.resumen(filtro),

    async obtenerCompra(id) {
      const compra = await compras.obtener(id);
      if (!compra) throw new ErrorNoEncontrado("la compra", id);
      return compra;
    },

    registrarCompra(datos) {
      return compras.crear(validarNuevaCompra(datos));
    },

    // El backend comprueba que no haya galones despachados y responde con el
    // mensaje para el usuario si los hay.
    anularCompra: (id) => compras.eliminar(id),

    listarLotes: (filtro) => listarLineas(filtro, false),
    listarLotesDisponibles: (filtro) => listarLineas(filtro, true),

    async obtenerLote(id) {
      const lote = await lotes.obtener(id);
      if (!lote) throw new ErrorNoEncontrado("el lote de compra", id);
      return lote;
    },

    listarAbonos: (compraId) => pagos.listarPorCompra(compraId),

    /**
     * Validación previa con el saldo recién leído, para un mensaje inmediato.
     * La que manda es la del backend, que vuelve a comprobar el saldo dentro de
     * la misma transacción en la que guarda el abono.
     */
    async registrarAbono(datos) {
      const compra = await compras.obtener(datos.compraId);
      if (!compra) throw new ErrorNoEncontrado("la compra", datos.compraId);

      const validos = validarAbonoProveedor(datos, compra.saldoPendiente);
      return pagos.crear(validos);
    },

    eliminarAbono: (id) => pagos.eliminar(id),

    listarMovimientosProveedor(filtro = {}) {
      const { estadoPago: _, ...sinEstado } = filtro;
      return compras.movimientos(sinEstado);
    },
  };

  return casosUso;
}
