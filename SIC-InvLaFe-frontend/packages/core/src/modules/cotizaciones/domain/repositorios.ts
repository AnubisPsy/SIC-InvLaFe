import type { ID } from "../../../shared/tipos";
import type {
  Cotizacion,
  CotizacionDetalle,
  DatosConversion,
  DatosCotizacion,
  EstadoCotizacion,
  FiltroCotizaciones,
  ResultadoConversion,
  ResumenCotizaciones,
} from "./entidades";

export interface RepositorioCotizaciones {
  listar(filtro?: FiltroCotizaciones): Promise<CotizacionDetalle[]>;
  /** Cifras de todo el filtro (sin tope ni estado), calculadas en el servidor. */
  resumen(filtro?: FiltroCotizaciones): Promise<ResumenCotizaciones>;
  obtener(id: ID): Promise<CotizacionDetalle | null>;
  /**
   * Inserta la cotización y sus líneas, compensando si el detalle falla: una
   * cotización sin productos no significa nada y es mejor no dejarla.
   */
  crear(datos: DatosCotizacion): Promise<Cotizacion>;
  /** Reemplaza la cotización y todas sus líneas. */
  actualizar(id: ID, datos: DatosCotizacion): Promise<Cotizacion>;
  cambiarEstado(id: ID, estado: EstadoCotizacion): Promise<Cotizacion>;
  /**
   * Una venta por línea, cada línea enlazada a su venta y la cotización
   * aceptada y enlazada: todo en una transacción del servidor.
   */
  convertir(id: ID, datos: DatosConversion): Promise<ResultadoConversion>;
  /**
   * Quita los enlaces, anula las ventas (devuelve la existencia) y deja la
   * cotización pendiente, en una transacción del servidor.
   */
  anularConversion(id: ID): Promise<Cotizacion>;
  eliminar(id: ID): Promise<void>;
}
