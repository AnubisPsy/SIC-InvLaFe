import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros } from "../../../infrastructure/http/consulta";
import { aNumero } from "../../../infrastructure/http/filas";
import { unidadDe } from "../../../shared/unidades";
import {
  aLoteDetalleDesdeLinea,
  type FilaLoteExpandida,
} from "../../compras/infrastructure/repositorios.http";
import { LIMITE_LOTES_POR_DEFECTO } from "../../compras/domain/entidades";
import type { CuadreLote, FiltroCuadre, MovimientosCuadre, ResumenCuadre } from "../domain/entidades";

interface FilaCuadre {
  lote: FilaLoteExpandida;
  total_vendido: number | string;
  total_facturado: number | string;
  disponible: number | string;
  diferencia: number | string;
  cuadra: boolean;
  porcentaje_despachado: number | string;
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
    porcentaje_despachado: number;
    otros: {
      producto: string;
      unidad: string;
      lotes: number;
      lotes_con_existencia: number;
      porcentaje_despachado: number;
      comprado: number;       vendido: number;
      disponible: number;
    }[] | null;
    lotes_descuadrados: number;
  };
}

export interface RepositorioCuadre {
  /** Lotes con sus cifras de cuadre (sin ventas) y el resumen, calculados en el backend. */
  consultar(filtro?: FiltroCuadre): Promise<{ lotes: CuadreLote[]; resumen: ResumenCuadre }>;
  /** El reporte exportable, armado en el backend; se pide al exportar. */
  movimientos(filtro?: FiltroCuadre): Promise<MovimientosCuadre>;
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
          soloDescuadrados: filtro.soloDescuadrados || undefined,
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
          porcentajeDespachado: aNumero(fila.porcentaje_despachado),
        })),
        resumen: {
          lotes: r.resumen.lotes,
          lotesConExistencia: r.resumen.lotes_con_existencia,
          lotesTotal: r.resumen.lotes_total,
          totalComprado: aNumero(r.resumen.total_comprado),
          totalVendido: aNumero(r.resumen.total_vendido),
          totalDisponible: aNumero(r.resumen.total_disponible),
          porcentajeDespachado: aNumero(r.resumen.porcentaje_despachado),
          otros: (r.resumen.otros ?? []).map((o) => ({
            producto: o.producto,
            unidad: unidadDe(o.unidad),
            lotes: o.lotes,
            lotesConExistencia: o.lotes_con_existencia,
            porcentajeDespachado: aNumero(o.porcentaje_despachado),
            comprado: aNumero(o.comprado),
            vendido: aNumero(o.vendido),
            disponible: aNumero(o.disponible),
          })),
          lotesDescuadrados: r.resumen.lotes_descuadrados,
        },
      };
    },

    async movimientos(filtro = {}) {
      const r = await api.solicitar<RespuestaMovimientos>(
        conFiltros("/api/cuadre/movimientos", {
          desde: filtro.desde,
          hasta: filtro.hasta,
          proveedorId: filtro.proveedorId,
          productoId: filtro.productoId,
          busqueda: filtro.busqueda,
        }),
        { contexto: "armar el reporte del cuadre" },
      );
      return {
        productos: r.productos.map((p) => ({ id: String(p.id), nombre: p.nombre, unidad: unidadDe(p.unidad) })),
        filas: r.filas.map((f) => ({
          fecha: f.fecha,
          tipo: f.tipo,
          contraparte: f.contraparte,
          numeroFactura: f.numero_factura,
          productoId: String(f.producto_id),
          cantidad: aNumero(f.cantidad),
          existencias: Object.fromEntries(Object.entries(f.existencias).map(([id, valor]) => [id, aNumero(valor)])),
        })),
      };
    },
  };
}

interface RespuestaMovimientos {
  productos: { id: string | number; nombre: string; unidad: string }[];
  filas: {
    fecha: string;
    tipo: "compra" | "venta";
    contraparte: string | null;
    numero_factura: string | null;
    producto_id: string | number;
    cantidad: number | string;
    existencias: Record<string, number | string>;
  }[];
}
