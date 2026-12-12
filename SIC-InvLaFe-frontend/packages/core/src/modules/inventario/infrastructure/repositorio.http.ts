import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros } from "../../../infrastructure/http/consulta";
import { aNumero } from "../../../infrastructure/http/filas";
import { unidadDe } from "../../../shared/unidades";
import {
  aLoteDetalleDesdeLinea,
  type FilaLoteExpandida,
} from "../../compras/infrastructure/repositorios.http";
import { LIMITE_LOTES_POR_DEFECTO, type FiltroLotes } from "../../compras/domain/entidades";
import type { CuadreLote, ResumenCuadre } from "../domain/entidades";

interface FilaCuadre {
  lote: FilaLoteExpandida;
  total_vendido: number | string;
  total_facturado: number | string;
  disponible: number | string;
  diferencia: number | string;
  cuadra: boolean;
}

interface RespuestaCuadre {
  lotes: FilaCuadre[];
  resumen: {
    lotes: number;
    lotes_con_existencia: number;
    lotes_total: number;
    total_comprado: number;
    total_vendido: number;
    total_disponible: number;
    otros: {
      producto: string;
      unidad: string;
      lotes: number;
      lotes_con_existencia: number;
      comprado: number;       vendido: number;
      disponible: number;
    }[] | null;
    lotes_descuadrados: number;
  };
}

export interface RepositorioCuadre {
  /** Lotes con sus cifras de cuadre (sin ventas) y el resumen, calculados en el backend. */
  consultar(filtro?: FiltroLotes): Promise<{ lotes: Omit<CuadreLote, "ventas">[]; resumen: ResumenCuadre }>;
}

export function crearRepositorioCuadre(api: ClienteApi): RepositorioCuadre {
  return {
    async consultar(filtro = {}) {
      const r = await api.solicitar<RespuestaCuadre>(
        conFiltros("/api/cuadre", {
          desde: filtro.desde,
          hasta: filtro.hasta,
          proveedorId: filtro.proveedorId,
          productoId: filtro.productoId,
          busqueda: filtro.busqueda,
          limite: filtro.limite ?? LIMITE_LOTES_POR_DEFECTO,
        }),
        { contexto: "cargar el cuadre de galones" },
      );

      return {
        lotes: r.lotes.map((fila) => ({
          lote: aLoteDetalleDesdeLinea(fila.lote),
          totalVendido: aNumero(fila.total_vendido),
          totalFacturado: aNumero(fila.total_facturado),
          disponible: aNumero(fila.disponible),
          diferencia: aNumero(fila.diferencia),
          cuadra: fila.cuadra,
        })),
        resumen: {
          lotes: r.resumen.lotes,
          lotesConExistencia: r.resumen.lotes_con_existencia,
          lotesTotal: r.resumen.lotes_total,
          totalComprado: aNumero(r.resumen.total_comprado),
          totalVendido: aNumero(r.resumen.total_vendido),
          totalDisponible: aNumero(r.resumen.total_disponible),
          otros: (r.resumen.otros ?? []).map((o) => ({
            producto: o.producto,
            unidad: unidadDe(o.unidad),
            lotes: o.lotes,
            lotesConExistencia: o.lotes_con_existencia,
            comprado: aNumero(o.comprado),
            vendido: aNumero(o.vendido),
            disponible: aNumero(o.disponible),
          })),
          lotesDescuadrados: r.resumen.lotes_descuadrados,
        },
      };
    },
  };
}
