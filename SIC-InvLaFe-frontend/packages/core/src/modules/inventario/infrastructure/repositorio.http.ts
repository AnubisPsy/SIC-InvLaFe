import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros } from "../../../infrastructure/http/consulta";
import { aNumero } from "../../../infrastructure/http/filas";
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
    total_comprado: number;
    total_vendido: number;
    total_disponible: number;
    aceite_comprado: number;
    aceite_vendido: number;
    aceite_disponible: number;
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
          totalComprado: aNumero(r.resumen.total_comprado),
          totalVendido: aNumero(r.resumen.total_vendido),
          totalDisponible: aNumero(r.resumen.total_disponible),
          aceiteComprado: aNumero(r.resumen.aceite_comprado),
          aceiteVendido: aNumero(r.resumen.aceite_vendido),
          aceiteDisponible: aNumero(r.resumen.aceite_disponible),
          lotesDescuadrados: r.resumen.lotes_descuadrados,
        },
      };
    },
  };
}
