import type { ID } from "../../../shared/tipos";
import type { VentaDetalle } from "../../ventas/domain/entidades";
import type { RepositorioVentas } from "../../ventas/domain/repositorios";
import type { FiltroCuadre, MovimientosCuadre, ResultadoCuadre } from "../domain/entidades";
import type { RepositorioCuadre } from "../infrastructure/repositorio.http";

export interface CasosUsoInventario {
  /** Lotes con sus cifras de cuadre y el resumen, todo calculado en el backend. */
  cuadreDeLotes(filtro?: FiltroCuadre): Promise<ResultadoCuadre>;
  /** El reporte exportable (una columna por producto con movimiento), armado en el backend. */
  movimientosCuadre(filtro?: FiltroCuadre): Promise<MovimientosCuadre>;
  /**
   * Las ventas de un lote, al abrirlo en el cuadre. Va por `POST /api/ventas/por-lotes`,
   * que permite el módulo Cuadre; `GET /api/ventas` exige Despachos o Cobros.
   */
  ventasDeLote(loteCompraId: ID): Promise<VentaDetalle[]>;
}

export function crearCasosUsoInventario(deps: {
  cuadre: RepositorioCuadre;
  ventas: RepositorioVentas;
}): CasosUsoInventario {
  const { cuadre, ventas } = deps;
  return {
    // Las ventas de cada lote ya no se cargan aquí de entrada: se piden al abrir el lote.
    cuadreDeLotes: (filtro = {}) => cuadre.consultar(filtro),
    movimientosCuadre: (filtro = {}) => cuadre.movimientos(filtro),
    ventasDeLote: (loteCompraId) => ventas.listarPorLote(loteCompraId),
  };
}
