import type {
  LoteCompraDetalle,
} from "../../compras/domain/entidades";
import type { VentaDetalle } from "../../ventas/domain/entidades";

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

/**
 * Totales de la pantalla de cuadre, sobre los lotes ya filtrados. Los
 * `total*` son galones de combustible; el aceite va aparte en `aceite*`.
 */
export interface ResumenCuadre {
  lotes: number;
  totalComprado: number;
  totalVendido: number;
  totalDisponible: number;
  aceiteComprado: number;
  aceiteVendido: number;
  aceiteDisponible: number;
  lotesDescuadrados: number;
}

/** Lo que devuelve `GET /api/cuadre`: los lotes y el resumen del mismo conjunto. */
export interface ResultadoCuadre {
  lotes: CuadreLote[];
  resumen: ResumenCuadre;
}

export const RESUMEN_CUADRE_VACIO: ResumenCuadre = {
  lotes: 0,
  totalComprado: 0,
  totalVendido: 0,
  totalDisponible: 0,
  aceiteComprado: 0,
  aceiteVendido: 0,
  aceiteDisponible: 0,
  lotesDescuadrados: 0,
};
