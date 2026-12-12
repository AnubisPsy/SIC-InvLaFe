import type {
  LoteCompraDetalle,
} from "../../compras/domain/entidades";
import type { VentaDetalle } from "../../ventas/domain/entidades";
import type { Unidad } from "../../../shared/unidades";

/**
 * Trazabilidad de un lote: la entrada (compra) con sus salidas (ventas) debajo.
 *
 * Las cifras (vendido, facturado, diferencia, cuadra) las calcula el backend
 * con la regla de `SIC-InvLaFe-backend/src/modulos/inventario/cuadre.ts`; aquí
 * solo se reciben. Las ventas vienen aparte, para pintar las filas.
 */
export interface CuadreLote {
  lote: LoteCompraDetalle;
  ventas: VentaDetalle[];
  /** Suma de las cantidades vendidas del lote. */
  totalVendido: number;
  /** Suma del valor de esas ventas. */
  totalFacturado: number;
  /** Lo que aún queda físicamente, según la propia columna del lote. */
  disponible: number;
  /**
   * `comprado - vendido - disponible`. Debería ser 0; cualquier otro valor
   * significa que el lote se movió por fuera del registro de ventas.
   */
  diferencia: number;
  cuadra: boolean;
}

/** Cifras de un producto que no se mide en galones (el aceite, en cajas). */
export interface CuadreOtraUnidad {
  producto: string;
  unidad: Unidad;
  /** Lotes de este producto en el filtro. */
  lotes: number;
  /** De esos, los que aún tienen existencia. */
  lotesConExistencia: number;
  comprado: number;
  vendido: number;
  disponible: number;
}

/**
 * Totales de la pantalla de cuadre, sobre los lotes ya filtrados. Los
 * `total*` son galones (solo productos en 'gal'), y `lotes` y
 * `lotesConExistencia` cuentan solo lotes en galones; los demás van aparte en
 * `otros`, uno por producto con su unidad y sus lotes.
 *
 * `lotesDescuadrados` cuenta lotes de cualquier unidad, sobre `lotesTotal`.
 */
export interface ResumenCuadre {
  lotes: number;
  lotesConExistencia: number;
  lotesTotal: number;
  totalComprado: number;
  totalVendido: number;
  totalDisponible: number;
  otros: CuadreOtraUnidad[];
  lotesDescuadrados: number;
}

/** Lo que devuelve `GET /api/cuadre`: los lotes y el resumen del mismo conjunto. */
export interface ResultadoCuadre {
  lotes: CuadreLote[];
  resumen: ResumenCuadre;
}

export const RESUMEN_CUADRE_VACIO: ResumenCuadre = {
  lotes: 0,
  lotesConExistencia: 0,
  lotesTotal: 0,
  totalComprado: 0,
  totalVendido: 0,
  totalDisponible: 0,
  otros: [],
  lotesDescuadrados: 0,
};
