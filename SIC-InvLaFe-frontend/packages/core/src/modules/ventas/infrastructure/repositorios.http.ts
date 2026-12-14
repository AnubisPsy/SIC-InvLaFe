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
import { unidadDe } from "../../../shared/unidades";
import {
  aLoteDetalleDesdeLinea,
  type FilaLoteExpandida,
} from "../../compras/infrastructure/repositorios.http";
import type {
  EstadoCobro,
  FilaReporteCarga,
  FiltroVentas,
  MovimientosCliente,
  NuevaVenta,
  NuevoPagoCliente,
  PagoCliente,
  ReporteCarga,
  ResumenCobroCliente,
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
  otros: { producto: string; unidad: string; cantidad: number | string }[] | null;
  facturado: number | string;
  cobrado: number | string;
  porcentaje_cobrado: number | string;
  por_cobrar: number | string;
  clientes_atendidos: number | string;
  clientes_con_saldo: number | string;
  ventas_con_saldo: number | string;
}

interface FilaDeudaCliente {
  cliente: FilaCliente | null;
  ventas: number | string;
  total_facturado: number | string;
  total_cobrado: number | string;
  saldo_pendiente: number | string;
}

interface FilaMovimientoCliente {
  fecha: string;
  tipo: "apertura" | "abono";
  venta_id: string | number;
  numero_factura: string | null;
  cliente: FilaCliente | null;
  cantidad: number | string | null;
  unidad: string | null;
  cargo: number | string | null;
  abono: number | string | null;
  saldo: number | string;
}

interface FilaPorFactura {
  fecha: string;
  numero_factura: string | null;
  cliente: { id: string | number; nombre: string } | null;
  detalle: string | null;
  precio: number | string | null;
  galonaje: number | string;
  cantidades: Record<string, number | string>;
  valor_lubricante: number | string;
  valor_combustible: number | string;
  valores_categoria?: Record<string, number | string>;
  total: number | string;
  total_abonado: number | string;
  saldo: number | string;
}

interface RespuestaPorFactura {
  productos: { id: string | number; nombre: string; unidad: string }[];
  categorias?: { id: string | number; nombre: string }[];
  filas: FilaPorFactura[];
  totales: {
    lubricante: number | string;
    combustible: number | string;
    por_categoria?: Record<string, number | string>;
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
  otros: (fila.otros ?? []).map((o) => ({
    producto: o.producto,
    unidad: unidadDe(o.unidad),
    cantidad: aNumero(o.cantidad),
  })),
  facturado: aNumero(fila.facturado),
  cobrado: aNumero(fila.cobrado),
  porcentajeCobrado: aNumero(fila.porcentaje_cobrado),
  porCobrar: aNumero(fila.por_cobrar),
  clientesAtendidos: aNumero(fila.clientes_atendidos),
  clientesConSaldo: aNumero(fila.clientes_con_saldo),
  ventasConSaldo: aNumero(fila.ventas_con_saldo),
});

const aCliente = (fila: FilaCliente) => ({
  id: aId(fila.id),
  nombre: fila.nombre,
  telefono: fila.telefono,
  creadoEn: fila.creado_en,
});

const numeroONulo = (valor: number | string | null): number | null =>
  valor === null ? null : aNumero(valor);

/** `{ id: cifra }` del backend con los ids como texto y las cifras como número. */
const porId = (valores: Record<string, number | string> | undefined): Record<ID, number> =>
  Object.fromEntries(Object.entries(valores ?? {}).map(([clave, valor]) => [String(clave), aNumero(valor)]));

const aFilaReporteCarga = (fila: FilaPorFactura): FilaReporteCarga => ({
  fecha: aFecha(fila.fecha),
  numeroFactura: fila.numero_factura,
  cliente: fila.cliente ? { id: aId(fila.cliente.id), nombre: fila.cliente.nombre } : null,
  detalle: fila.detalle,
  precio: fila.precio === null ? null : aNumero(fila.precio),
  galonaje: aNumero(fila.galonaje),
  cantidades: Object.fromEntries(
    Object.entries(fila.cantidades ?? {}).map(([id, cantidad]) => [String(id), aNumero(cantidad)]),
  ),
  valorLubricante: aNumero(fila.valor_lubricante),
  valorCombustible: aNumero(fila.valor_combustible),
  valoresCategoria: porId(fila.valores_categoria),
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
    cliente: fila.cliente ? aCliente(fila.cliente) : null,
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
        productos: r.productos.map((p) => ({ id: aId(p.id), nombre: p.nombre, unidad: unidadDe(p.unidad) })),
        categorias: (r.categorias ?? []).map((c) => ({ id: aId(c.id), nombre: c.nombre })),
        filas: r.filas.map(aFilaReporteCarga),
        totales: {
          lubricante: aNumero(r.totales.lubricante),
          combustible: aNumero(r.totales.combustible),
          porCategoria: porId(r.totales.por_categoria),
          total: aNumero(r.totales.total),
          totalAbonado: aNumero(r.totales.total_abonado),
        },
      };
    },

    async deudaPorCliente(filtro: FiltroVentas = {}): Promise<ResumenCobroCliente[]> {
      const r = await api.solicitar<{ clientes: FilaDeudaCliente[] }>(
        conFiltros("/api/ventas/deuda-por-cliente", parametrosVentas(filtro)),
        { contexto: "cargar la deuda por cliente" },
      );
      // El backend agrupa por el cliente de la venta, que siempre existe.
      return r.clientes.flatMap((fila) =>
        fila.cliente
          ? [
              {
                cliente: aCliente(fila.cliente),
                ventas: aNumero(fila.ventas),
                totalFacturado: aNumero(fila.total_facturado),
                totalCobrado: aNumero(fila.total_cobrado),
                saldoPendiente: aNumero(fila.saldo_pendiente),
              },
            ]
          : [],
      );
    },

    async movimientosCliente(filtro: FiltroVentas = {}): Promise<MovimientosCliente> {
      const r = await api.solicitar<{
        filas: FilaMovimientoCliente[];
        totales: { cargos: number | string; abonos: number | string };
      }>(
        conFiltros("/api/ventas/movimientos", {
          ...parametrosVentas(filtro),
          soloConSaldo: undefined,
        }),
        { contexto: "cargar los movimientos de los clientes" },
      );
      return {
        filas: r.filas.map((fila) => ({
          fecha: aFecha(fila.fecha),
          tipo: fila.tipo,
          ventaId: aId(fila.venta_id),
          numeroFactura: fila.numero_factura,
          cliente: fila.cliente ? aCliente(fila.cliente) : null,
          cantidad: numeroONulo(fila.cantidad),
          unidad: unidadDe(fila.unidad),
          cargo: numeroONulo(fila.cargo),
          abono: numeroONulo(fila.abono),
          saldo: aNumero(fila.saldo),
        })),
        totales: { cargos: aNumero(r.totales.cargos), abonos: aNumero(r.totales.abonos) },
      };
    },

    listarPorLote: (loteCompraId: ID) => porLotes([loteCompraId], "cargar las ventas del lote"),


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
