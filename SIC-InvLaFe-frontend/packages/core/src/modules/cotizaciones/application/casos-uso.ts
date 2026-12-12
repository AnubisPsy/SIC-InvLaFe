import { ErrorNoEncontrado } from "../../../shared/errores";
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
} from "../domain/entidades";
import { validarCotizacion } from "../domain/entidades";
import type { RepositorioCotizaciones } from "../domain/repositorios";

export type { ResultadoConversion } from "../domain/entidades";

export interface CasosUsoCotizaciones {
  /** Filtros, búsqueda y tope se aplican en el servidor. */
  listar(filtro?: FiltroCotizaciones): Promise<CotizacionDetalle[]>;
  /** Cifras de las tarjetas: todo el filtro, sin el tope ni el filtro de estado. */
  resumen(filtro?: FiltroCotizaciones): Promise<ResumenCotizaciones>;
  obtener(id: ID): Promise<CotizacionDetalle>;
  crear(datos: DatosCotizacion): Promise<Cotizacion>;
  actualizar(id: ID, datos: DatosCotizacion): Promise<Cotizacion>;
  cambiarEstado(id: ID, estado: EstadoCotizacion): Promise<Cotizacion>;
  eliminar(id: ID): Promise<void>;
  /** Marca la cotización como aceptada y genera una venta por cada línea. */
  convertirEnVenta(id: ID, datos: DatosConversion): Promise<ResultadoConversion>;
  /**
   * Deshace la conversión: anula sus ventas (devuelve la existencia) y deja la
   * cotización pendiente. Se rechaza si alguna venta ya tiene abonos.
   */
  anularConversion(id: ID): Promise<Cotizacion>;
}

export function crearCasosUsoCotizaciones(deps: {
  cotizaciones: RepositorioCotizaciones;
}): CasosUsoCotizaciones {
  const { cotizaciones } = deps;

  async function obtener(id: ID): Promise<CotizacionDetalle> {
    const cotizacion = await cotizaciones.obtener(id);
    if (!cotizacion) throw new ErrorNoEncontrado("la cotización", id);
    return cotizacion;
  }

  return {
    listar: (filtro = {}) => cotizaciones.listar(filtro),
    resumen: (filtro = {}) => cotizaciones.resumen(filtro),

    obtener,

    crear(datos) {
      return cotizaciones.crear(validarCotizacion(datos));
    },

    // Una cotización convertida queda congelada: el servidor rechaza con 409
    // editarla, cambiarle el estado o borrarla (hay que anular la conversión).
    actualizar: (id, datos) => cotizaciones.actualizar(id, validarCotizacion(datos)),
    cambiarEstado: (id, estado) => cotizaciones.cambiarEstado(id, estado),
    eliminar: (id) => cotizaciones.eliminar(id),

    /**
     * El servidor hace todo en una transacción: acepta la cotización, emite una
     * venta por línea contra el lote de su producto (descontando la existencia)
     * y enlaza cada línea y la cotización. Si algo falla, no queda nada hecho.
     */
    convertirEnVenta: (id, datos) => cotizaciones.convertir(id, datos),

    anularConversion: (id) => cotizaciones.anularConversion(id),
  };
}
