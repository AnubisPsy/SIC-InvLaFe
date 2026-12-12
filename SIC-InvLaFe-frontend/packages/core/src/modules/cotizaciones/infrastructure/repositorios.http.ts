import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros, id } from "../../../infrastructure/http/consulta";
import {
  aFecha,
  aId,
  aProducto,
  aIdOpcional,
  aNumero,
  type FilaCliente,
  type FilaCotizacion,
  type FilaCotizacionItem,
  type FilaProducto,
  type FilaVenta,
} from "../../../infrastructure/http/filas";
import type { ID } from "../../../shared/tipos";
import { unidadDe } from "../../../shared/unidades";
import type {
  Cotizacion,
  CotizacionDetalle,
  DatosConversion,
  DatosCotizacion,
  EstadoCotizacion,
  CifraCotizaciones,
  FiltroCotizaciones,
  LineaCotizacionDetalle,
  ResumenCotizaciones,
} from "../domain/entidades";
import { normalizarEstado } from "../domain/entidades";
import type { RepositorioCotizaciones } from "../domain/repositorios";
import { aVenta } from "../../ventas/infrastructure/repositorios.http";

/**
 * Cotizaciones a través del backend. Crear y editar van en una transacción
 * del lado del servidor: nunca queda una cotización a medias.
 */

interface FilaCotizacionExpandida extends FilaCotizacion {
  cliente: FilaCliente | null;
  lineas: (FilaCotizacionItem & { producto: FilaProducto | null })[] | null;
}

function aLinea(
  fila: FilaCotizacionItem & { producto: FilaProducto | null },
): LineaCotizacionDetalle {
  const cantidad = aNumero(fila.cantidad);
  const precioUnitario = aNumero(fila.precio_unitario);

  return {
    id: aId(fila.id),
    cotizacionId: aId(fila.cotizacion_id),
    productoId: aId(fila.producto_id),
    cantidad,
    precioUnitario,
    ventaId: aIdOpcional(fila.venta_id),
    creadoEn: fila.creado_en,
    producto: fila.producto
      ? aProducto(fila.producto)
      : null,
    subtotal: aNumero(fila.subtotal ?? 0),
  };
}

function aCotizacion(fila: FilaCotizacion): Cotizacion {
  return {
    id: aId(fila.id),
    clienteId: aId(fila.cliente_id),
    fecha: aFecha(fila.fecha),
    nota: fila.detalle,
    estado: normalizarEstado(fila.estado),
    ventaId: aIdOpcional(fila.venta_id),
    creadoEn: fila.creado_en,
  };
}

function aCotizacionDetalle(fila: FilaCotizacionExpandida): CotizacionDetalle {
  // PostgREST no garantiza el orden de un recurso embebido; se ordena por id
  // para que las líneas no bailen entre recargas.
  const lineas = (fila.lineas ?? [])
    .map(aLinea)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  return {
    ...aCotizacion(fila),
    cliente: fila.cliente
      ? {
          id: aId(fila.cliente.id),
          nombre: fila.cliente.nombre,
          telefono: fila.cliente.telefono,
          creadoEn: fila.cliente.creado_en,
        }
      : null,
    lineas,
    total: aNumero(fila.total ?? 0),
    porUnidad: (fila.por_unidad ?? []).map((u) => ({ unidad: unidadDe(u.unidad), cantidad: aNumero(u.cantidad) })),
  };
}

interface FilaCifra {
  cantidad: number | string;
  monto: number | string;
}

interface RespuestaResumen {
  resumen: {
    cotizadas: FilaCifra;
    pendientes: FilaCifra;
    aceptadas: FilaCifra;
    rechazadas: FilaCifra;
    facturadas: FilaCifra;
    por_facturar: FilaCifra;
    porcentaje_aceptado: number | string;
  };
}

const aCifra = (fila: FilaCifra): CifraCotizaciones => ({ cantidad: aNumero(fila.cantidad), monto: aNumero(fila.monto) });

function aResumen({ resumen: r }: RespuestaResumen): ResumenCotizaciones {
  return {
    cotizadas: aCifra(r.cotizadas),
    pendientes: aCifra(r.pendientes),
    aceptadas: aCifra(r.aceptadas),
    rechazadas: aCifra(r.rechazadas),
    facturadas: aCifra(r.facturadas),
    porFacturar: aCifra(r.por_facturar),
    porcentajeAceptado: aNumero(r.porcentaje_aceptado),
  };
}

/** Los filtros del listado y del resumen, en la URL. */
const parametros = (filtro: FiltroCotizaciones) => ({
  desde: filtro.desde,
  hasta: filtro.hasta,
  clienteId: filtro.clienteId,
  productoId: filtro.productoId,
  busqueda: filtro.busqueda,
});

function cuerpoCotizacion(datos: DatosCotizacion) {
  return {
    clienteId: datos.clienteId,
    fecha: datos.fecha,
    nota: datos.nota,
    estado: datos.estado,
    lineas: datos.lineas.map((linea) => ({
      productoId: linea.productoId,
      cantidad: linea.cantidad,
      precioUnitario: linea.precioUnitario,
    })),
  };
}

export function crearRepositorioCotizaciones(api: ClienteApi): RepositorioCotizaciones {
  return {
    async listar(filtro: FiltroCotizaciones = {}) {
      // Todos los filtros van al servidor, también el estado y la búsqueda.
      const r = await api.solicitar<{ filas: FilaCotizacionExpandida[] }>(
        conFiltros("/api/cotizaciones", {
          ...parametros(filtro),
          estado: filtro.estado,
          limite: filtro.limite,
        }),
        { contexto: "cargar las cotizaciones" },
      );
      return r.filas.map(aCotizacionDetalle);
    },

    async resumen(filtro: FiltroCotizaciones = {}) {
      // Sin `estado`: las tarjetas cuentan todos los estados del periodo.
      const r = await api.solicitar<RespuestaResumen>(
        conFiltros("/api/cotizaciones/resumen", parametros(filtro)),
        { contexto: "resumir las cotizaciones" },
      );
      return aResumen(r);
    },

    async obtener(cotizacionId: ID) {
      const r = await api.solicitar<{ fila: FilaCotizacionExpandida | null }>(
        `/api/cotizaciones/${id(cotizacionId)}`,
        { contexto: "cargar la cotización" },
      );
      return r.fila ? aCotizacionDetalle(r.fila) : null;
    },

    async crear(datos: DatosCotizacion) {
      const r = await api.solicitar<{ fila: FilaCotizacion }>("/api/cotizaciones", {
        metodo: "POST",
        contexto: "crear la cotización",
        cuerpo: cuerpoCotizacion(datos),
      });
      return aCotizacion(r.fila);
    },

    async actualizar(cotizacionId: ID, datos: DatosCotizacion) {
      const r = await api.solicitar<{ fila: FilaCotizacion }>(`/api/cotizaciones/${id(cotizacionId)}`, {
        metodo: "PUT",
        contexto: "actualizar la cotización",
        cuerpo: cuerpoCotizacion(datos),
      });
      return aCotizacion(r.fila);
    },

    async cambiarEstado(cotizacionId: ID, estado: EstadoCotizacion) {
      const r = await api.solicitar<{ fila: FilaCotizacion }>(
        `/api/cotizaciones/${id(cotizacionId)}/estado`,
        { metodo: "PATCH", contexto: "cambiar el estado de la cotización", cuerpo: { estado } },
      );
      return aCotizacion(r.fila);
    },

    async convertir(cotizacionId: ID, datos: DatosConversion) {
      const r = await api.solicitar<{ cotizacion: FilaCotizacion; ventas: FilaVenta[] }>(
        `/api/cotizaciones/${id(cotizacionId)}/convertir`,
        {
          metodo: "POST",
          contexto: "convertir la cotización en venta",
          cuerpo: {
            fecha: datos.fecha,
            numeroFactura: datos.numeroFactura,
            lineas: datos.lineas.map((linea) => ({
              lineaId: linea.lineaId,
              loteCompraId: linea.loteCompraId,
              cantidad: linea.cantidad,
              precioUnitario: linea.precioUnitario,
            })),
          },
        },
      );
      return { cotizacion: aCotizacion(r.cotizacion), ventas: r.ventas.map(aVenta) };
    },

    async anularConversion(cotizacionId: ID) {
      const r = await api.solicitar<{ fila: FilaCotizacion }>(
        `/api/cotizaciones/${id(cotizacionId)}/anular-conversion`,
        { metodo: "POST", contexto: "anular la conversión" },
      );
      return aCotizacion(r.fila);
    },

    async eliminar(cotizacionId: ID) {
      await api.solicitar<void>(`/api/cotizaciones/${id(cotizacionId)}`, {
        metodo: "DELETE",
        contexto: "eliminar la cotización",
      });
    },
  };
}
