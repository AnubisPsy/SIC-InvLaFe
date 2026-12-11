import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros, id } from "../../../infrastructure/http/consulta";
import {
  aFecha,
  aId,
  aNumero,
  type FilaCliente,
  type FilaPagoCliente,
  type FilaVenta,
} from "../../../infrastructure/http/filas";
import type { ID } from "../../../shared/tipos";
import {
  aLoteDetalleDesdeLinea,
  type FilaLoteExpandida,
} from "../../compras/infrastructure/repositorios.http";
import type {
  EstadoCobro,
  FilaReporteCarga,
  FiltroVentas,
  NuevaVenta,
  NuevoPagoCliente,
  PagoCliente,
  ReporteCarga,
  ResumenVentas,
  Venta,
  VentaDetalle,
} from "../domain/entidades";
import { LIMITE_VENTAS_POR_DEFECTO } from "../domain/entidades";
import type {
  RepositorioPagosCliente,
  RepositorioVentas,
} from "../domain/repositorios";

/**
 * Ventas y cobros a clientes a través del backend. Igual que en compras, las
 * filas llegan en snake_case, con relaciones anidadas, y se convierten con las mismas
 * funciones de antes.
 */

/** Las lecturas traen además las cifras de cobro, calculadas por el backend. */
interface FilaVentaExpandida extends FilaVenta {
  cliente: FilaCliente | null;
  lote: FilaLoteExpandida | null;
  total_cobrado: number | string;
  estado_cobro: EstadoCobro;
}

interface FilaResumenVentas {
  ventas: number | string;
  galones: number | string;
  aceite: number | string;
  facturado: number | string;
  por_cobrar: number | string;
  clientes_atendidos: number | string;
  ventas_con_saldo: number | string;
}

interface FilaPorFactura {
  fecha: string;
  numero_factura: string | null;
  cliente: { id: string | number; nombre: string } | null;
  detalle: string | null;
  precio: number | string | null;
  galonaje: number | string;
  regular: number | string;
  diesel: number | string;
  kero: number | string;
  valor_lubricante: number | string;
  valor_combustible: number | string;
  total: number | string;
  total_abonado: number | string;
  saldo: number | string;
}

interface RespuestaPorFactura {
  filas: FilaPorFactura[];
  totales: {
    lubricante: number | string;
    combustible: number | string;
    total: number | string;
    total_abonado: number | string;
  };
}

/** Filtros de la URL: los mismos para el listado, el resumen y el reporte. */
const parametrosVentas = (filtro: FiltroVentas) => ({
  desde: filtro.desde,
  hasta: filtro.hasta,
  clienteId: filtro.clienteId,
  loteCompraId: filtro.loteCompraId,
  productoId: filtro.productoId,
  soloConSaldo: filtro.soloConSaldo,
  busqueda: filtro.busqueda,
});

const aResumenVentas = (fila: FilaResumenVentas): ResumenVentas => ({
  ventas: aNumero(fila.ventas),
  galones: aNumero(fila.galones),
  aceite: aNumero(fila.aceite),
  facturado: aNumero(fila.facturado),
  porCobrar: aNumero(fila.por_cobrar),
  clientesAtendidos: aNumero(fila.clientes_atendidos),
  ventasConSaldo: aNumero(fila.ventas_con_saldo),
});

const aFilaReporteCarga = (fila: FilaPorFactura): FilaReporteCarga => ({
  fecha: aFecha(fila.fecha),
  numeroFactura: fila.numero_factura,
  cliente: fila.cliente ? { id: aId(fila.cliente.id), nombre: fila.cliente.nombre } : null,
  detalle: fila.detalle,
  precio: fila.precio === null ? null : aNumero(fila.precio),
  galonaje: aNumero(fila.galonaje),
  regular: aNumero(fila.regular),
  diesel: aNumero(fila.diesel),
  kero: aNumero(fila.kero),
  valorLubricante: aNumero(fila.valor_lubricante),
  valorCombustible: aNumero(fila.valor_combustible),
  total: aNumero(fila.total),
  totalAbonado: aNumero(fila.total_abonado),
  saldo: aNumero(fila.saldo),
});

export function aVenta(fila: FilaVenta): Venta {
  return {
    id: aId(fila.id),
    loteCompraId: aId(fila.lote_compra_id),
    clienteId: aId(fila.cliente_id),
    fecha: aFecha(fila.fecha),
    numeroFactura: fila.numero_factura,
    cantidad: aNumero(fila.cantidad),
    precioUnitario: aNumero(fila.precio_unitario),
    valorTotal: aNumero(fila.valor_total),
    saldoPendiente: aNumero(fila.saldo_pendiente),
    detalle: fila.detalle,
    creadoEn: fila.creado_en,
  };
}

function aVentaDetalle(fila: FilaVentaExpandida): VentaDetalle {
  const venta = aVenta(fila);

  return {
    ...venta,
    cliente: fila.cliente
      ? {
          id: aId(fila.cliente.id),
          nombre: fila.cliente.nombre,
          telefono: fila.cliente.telefono,
          creadoEn: fila.cliente.creado_en,
        }
      : null,
    lote: fila.lote ? aLoteDetalleDesdeLinea(fila.lote) : null,
    totalCobrado: aNumero(fila.total_cobrado),
    estadoCobro: fila.estado_cobro,
  };
}

const aPagoCliente = (fila: FilaPagoCliente): PagoCliente => ({
  id: aId(fila.id),
  ventaId: aId(fila.venta_id),
  fecha: aFecha(fila.fecha),
  monto: aNumero(fila.monto),
  creadoEn: fila.creado_en,
});

export function crearRepositorioVentas(api: ClienteApi): RepositorioVentas {
  async function porLotes(loteCompraIds: readonly ID[], contexto: string) {
    if (loteCompraIds.length === 0) return [];
    const r = await api.solicitar<{ filas: FilaVentaExpandida[] }>("/api/ventas/por-lotes", {
      metodo: "POST",
      contexto,
      cuerpo: { loteCompraIds },
    });
    return r.filas.map(aVentaDetalle);
  }

  return {
    async listar(filtro: FiltroVentas = {}) {
      const r = await api.solicitar<{ filas: FilaVentaExpandida[] }>(
        conFiltros("/api/ventas", {
          ...parametrosVentas(filtro),
          limite: filtro.limite ?? LIMITE_VENTAS_POR_DEFECTO,
        }),
        { contexto: "cargar las ventas" },
      );
      return r.filas.map(aVentaDetalle);
    },

    async resumen(filtro: FiltroVentas = {}) {
      const r = await api.solicitar<{ resumen: FilaResumenVentas }>(
        conFiltros("/api/ventas/resumen", parametrosVentas(filtro)),
        { contexto: "cargar los totales de los despachos" },
      );
      return aResumenVentas(r.resumen);
    },

    async reportePorFactura(filtro: FiltroVentas = {}): Promise<ReporteCarga> {
      const r = await api.solicitar<RespuestaPorFactura>(
        conFiltros("/api/ventas/por-factura", parametrosVentas(filtro)),
        { contexto: "armar el reporte de despachos" },
      );
      return {
        filas: r.filas.map(aFilaReporteCarga),
        totales: {
          lubricante: aNumero(r.totales.lubricante),
          combustible: aNumero(r.totales.combustible),
          total: aNumero(r.totales.total),
          totalAbonado: aNumero(r.totales.total_abonado),
        },
      };
    },

    listarPorLote: (loteCompraId: ID) => porLotes([loteCompraId], "cargar las ventas del lote"),

    listarPorLotes: (loteCompraIds: readonly ID[]) =>
      porLotes(loteCompraIds, "cargar las ventas de los lotes"),

    async obtener(ventaId: ID) {
      const r = await api.solicitar<{ fila: FilaVentaExpandida | null }>(`/api/ventas/${id(ventaId)}`, {
        contexto: "cargar la venta",
      });
      return r.fila ? aVentaDetalle(r.fila) : null;
    },

    async crear(datos: NuevaVenta) {
      const r = await api.solicitar<{ fila: FilaVenta }>("/api/ventas", {
        metodo: "POST",
        contexto: "registrar la venta",
        cuerpo: {
          loteCompraId: datos.loteCompraId,
          clienteId: datos.clienteId,
          fecha: datos.fecha,
          numeroFactura: datos.numeroFactura,
          cantidad: datos.cantidad,
          precioUnitario: datos.precioUnitario,
          detalle: datos.detalle ?? null,
        },
      });
      return aVenta(r.fila);
    },

    async eliminar(ventaId: ID) {
      await api.solicitar<void>(`/api/ventas/${id(ventaId)}`, {
        metodo: "DELETE",
        contexto: "eliminar la venta",
      });
    },
  };
}

export function crearRepositorioPagosCliente(api: ClienteApi): RepositorioPagosCliente {
  return {
    async listarPorVenta(ventaId: ID) {
      const r = await api.solicitar<{ filas: FilaPagoCliente[] }>(`/api/ventas/${id(ventaId)}/pagos`, {
        contexto: "cargar los abonos de la venta",
      });
      return r.filas.map(aPagoCliente);
    },

    async listarEnRango(filtro) {
      if (filtro.ventaIds && filtro.ventaIds.length === 0) return [];

      const r = await api.solicitar<{ filas: FilaPagoCliente[] }>("/api/pagos-cliente/consulta-rango", {
        metodo: "POST",
        contexto: "cargar los abonos del periodo",
        cuerpo: { desde: filtro.desde, hasta: filtro.hasta, ventaIds: filtro.ventaIds },
      });
      return r.filas.map(aPagoCliente);
    },

    async crear(datos: NuevoPagoCliente) {
      const r = await api.solicitar<{ fila: FilaPagoCliente }>("/api/pagos-cliente", {
        metodo: "POST",
        contexto: "registrar el abono del cliente",
        cuerpo: { ventaId: datos.ventaId, fecha: datos.fecha, monto: datos.monto },
      });
      return aPagoCliente(r.fila);
    },

    async eliminar(pagoId: ID) {
      await api.solicitar<void>(`/api/pagos-cliente/${id(pagoId)}`, {
        metodo: "DELETE",
        contexto: "eliminar el abono",
      });
    },
  };
}
