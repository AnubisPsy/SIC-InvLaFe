import { ErrorNoEncontrado } from "../../../shared/errores";
import { normalizar } from "../../../shared/texto";
import type { ID } from "../../../shared/tipos";
import type {
  Cotizacion,
  CotizacionDetalle,
  DatosConversion,
  DatosCotizacion,
  EstadoCotizacion,
  FiltroCotizaciones,
  ResultadoConversion,
} from "../domain/entidades";
import { validarCotizacion } from "../domain/entidades";
import type { RepositorioCotizaciones } from "../domain/repositorios";

export type { ResultadoConversion } from "../domain/entidades";

export interface CasosUsoCotizaciones {
  listar(filtro?: FiltroCotizaciones): Promise<CotizacionDetalle[]>;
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
    async listar(filtro = {}) {
      let items = await cotizaciones.listar(filtro);

      if (filtro.estado) {
        items = items.filter((cotizacion) => cotizacion.estado === filtro.estado);
      }

      if (filtro.productoId) {
        items = items.filter((cotizacion) =>
          cotizacion.lineas.some((linea) => linea.productoId === filtro.productoId),
        );
      }

      const busqueda = normalizar(filtro.busqueda);
      if (busqueda) {
        items = items.filter((cotizacion) =>
          [
            cotizacion.nota,
            cotizacion.cliente?.nombre,
            ...cotizacion.lineas.map((linea) => linea.producto?.nombre),
          ]
            .map(normalizar)
            .some((campo) => campo.includes(busqueda)),
        );
      }

      return items;
    },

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
