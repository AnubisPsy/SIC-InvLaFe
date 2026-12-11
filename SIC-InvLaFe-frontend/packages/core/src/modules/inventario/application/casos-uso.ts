import type { ID } from "../../../shared/tipos";
import type { FiltroLotes } from "../../compras/domain/entidades";
import type { RepositorioVentas } from "../../ventas/domain/repositorios";
import type { VentaDetalle } from "../../ventas/domain/entidades";
import type { ResultadoCuadre } from "../domain/entidades";
import type { RepositorioCuadre } from "../infrastructure/repositorio.http";

export interface CasosUsoInventario {
  /** Lotes con sus cifras de cuadre (del backend) y sus ventas anidadas, más el resumen. */
  cuadreDeLotes(filtro?: FiltroLotes): Promise<ResultadoCuadre>;
}

export function crearCasosUsoInventario(deps: {
  cuadre: RepositorioCuadre;
  ventas: RepositorioVentas;
}): CasosUsoInventario {
  const { cuadre, ventas } = deps;

  return {
    /**
     * Dos consultas: el cuadre ya calculado y, después, todas las ventas de
     * esos lotes de golpe, solo para pintar el detalle de cada uno.
     */
    async cuadreDeLotes(filtro) {
      const { lotes, resumen } = await cuadre.consultar(filtro);
      if (lotes.length === 0) return { lotes: [], resumen };

      const ventasDeLotes = await ventas.listarPorLotes(lotes.map((fila) => fila.lote.id));
      const porLote = new Map<ID, VentaDetalle[]>();
      for (const venta of ventasDeLotes) {
        const acumuladas = porLote.get(venta.loteCompraId);
        if (acumuladas) acumuladas.push(venta);
        else porLote.set(venta.loteCompraId, [venta]);
      }

      return {
        lotes: lotes.map((fila) => ({ ...fila, ventas: porLote.get(fila.lote.id) ?? [] })),
        resumen,
      };
    },
  };
}
