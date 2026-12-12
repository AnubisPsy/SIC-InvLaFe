import type { ProductoColumna } from "../../catalogos/domain/entidades";
import type { FiltroLotes, LoteCompraDetalle } from "../../compras/domain/entidades";
import type { FechaISO, ID } from "../../../shared/tipos";
import type { Unidad } from "../../../shared/unidades";

/** Filtros de `GET /api/cuadre`. `soloDescuadrados` acota solo la lista: el resumen y el reporte lo ignoran. */
export interface FiltroCuadre extends FiltroLotes {
  soloDescuadrados?: boolean;
}

/**
 * Trazabilidad de un lote: la entrada (compra) con sus salidas (ventas) debajo.
 *
 * Las cifras (vendido, facturado, diferencia, cuadra) las calcula el backend
 * con la regla de `SIC-InvLaFe-backend/src/modulos/inventario/cuadre.ts`; aquí
 * solo se reciben. Las ventas de un lote se piden al abrirlo.
 */
export interface CuadreLote {
  lote: LoteCompraDetalle;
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
  /** Vendido sobre comprado, sin redondear (la barra del lote). */
  porcentajeDespachado: number;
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
  /** Vendido sobre comprado, sin redondear. */
  porcentajeDespachado: number;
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
  /** Galones vendidos sobre galones comprados, sin redondear. */
  porcentajeDespachado: number;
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
  porcentajeDespachado: 0,
  otros: [],
  lotesDescuadrados: 0,
};

/** Un producto con movimiento en el reporte: una columna de cantidad y otra de existencia. */
export type ProductoMovimiento = ProductoColumna;

/** Una compra (entrada) o una venta (salida), con la existencia corrida de cada producto. */
export interface FilaMovimientoCuadre {
  fecha: FechaISO;
  tipo: "compra" | "venta";
  contraparte: string | null;
  numeroFactura: string | null;
  productoId: ID;
  cantidad: number;
  /** Por id de producto. */
  existencias: Record<ID, number>;
}

/**
 * El reporte «Cuadre de galones cargados», armado por el backend con todos los
 * lotes del filtro. Las columnas salen de `productos` (los que tienen
 * movimiento, galones primero), no de nombres fijos.
 */
export interface MovimientosCuadre {
  productos: ProductoMovimiento[];
  filas: FilaMovimientoCuadre[];
}
