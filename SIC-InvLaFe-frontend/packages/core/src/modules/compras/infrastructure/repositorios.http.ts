import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { conFiltros, id } from "../../../infrastructure/http/consulta";
import {
  aFecha,
  aId,
  aNumero,
  type FilaCompra,
  type FilaLoteCompra,
  type FilaPagoProveedor,
  type FilaProducto,
  type FilaProveedor,
} from "../../../infrastructure/http/filas";
import type { ID } from "../../../shared/tipos";
import type { Proveedor } from "../../catalogos/domain/entidades";
import type {
  Compra,
  CompraDetalle,
  FiltroCompras,
  FiltroLotes,
  EstadoPago,
  LoteCompra,
  LoteCompraDetalle,
  MovimientosProveedor,
  NuevaCompra,
  NuevoPagoProveedor,
  PagoProveedor,
  ResumenCompras,
} from "../domain/entidades";
import { LIMITE_LOTES_POR_DEFECTO } from "../domain/entidades";
import type {
  RepositorioCompras,
  RepositorioLotes,
  RepositorioPagosProveedor,
} from "../domain/repositorios";

/**
 * Compras, lotes y pagos a proveedores a través del backend.
 *
 * El backend devuelve las filas en snake_case, con las relaciones anidadas y
 * con las cifras ya calculadas (saldo, estado de pago, totales, despachado).
 * Aquí solo se cambian los nombres: no se calcula nada.
 */

interface FilaCompraExpandida extends FilaCompra {
  proveedor: FilaProveedor | null;
  lineas: (FilaLoteCompra & { producto: FilaProducto | null })[] | null;
  total_pagado: number | string;
  saldo_pendiente: number | string;
  estado_pago: EstadoPago;
  total_lineas: number | string;
  total_comprado: number | string;
  total_disponible: number | string;
  difiere_de_factura: boolean;
}

interface FilaResumenCompras {
  compras: number;
  facturado: number | string;
  pagado: number | string;
  saldo: number | string;
  por_saldar: number;
  porcentaje_pagado: number;
  proveedores_con_saldo: number;
}

interface FilaMovimientoProveedor {
  fecha: string;
  tipo: "apertura" | "abono";
  compra_id: IdCrudoCompra;
  numero_factura: string | null;
  proveedor: FilaProveedor | null;
  cantidad: number | null;
  precio_unitario: number | null;
  cargo: number | null;
  abono: number | null;
  saldo: number;
}

type IdCrudoCompra = FilaCompra["id"];

interface FilaLoteExpandida extends FilaLoteCompra {
  producto: FilaProducto | null;
  compra: (FilaCompra & { proveedor: FilaProveedor | null }) | null;
}

const aProveedor = (fila: FilaProveedor): Proveedor => ({
  id: aId(fila.id),
  nombre: fila.nombre,
  telefono: fila.telefono,
  creadoEn: fila.creado_en,
});

function aCompra(fila: FilaCompra): Compra {
  return {
    id: aId(fila.id),
    proveedorId: aId(fila.proveedor_id),
    fecha: aFecha(fila.fecha),
    numeroFactura: fila.numero_factura,
    valorFactura: aNumero(fila.valor_factura),
    creadoEn: fila.creado_en,
  };
}

/**
 * Compone la línea con los datos de su cabecera.
 *
 * `fecha`, `numeroFactura` y `proveedorId` se copian aquí en vez de obligar a
 * cada consumidor a navegar hasta la compra: para el inventario, la línea es
 * la entidad completa.
 */
function aLoteDetalle(
  fila: FilaLoteCompra & { producto: FilaProducto | null },
  cabecera: Compra,
  proveedor: Proveedor | null,
): LoteCompraDetalle {
  const lote: LoteCompra = {
    id: aId(fila.id),
    compraId: aId(fila.compra_id),
    productoId: aId(fila.producto_id),
    cantidadComprada: aNumero(fila.cantidad_comprada),
    precioUnitario: aNumero(fila.precio_unitario),
    cantidadDisponible: aNumero(fila.cantidad_disponible),
    creadoEn: fila.creado_en,
    proveedorId: cabecera.proveedorId,
    fecha: cabecera.fecha,
    numeroFactura: cabecera.numeroFactura,
  };

  return {
    ...lote,
    proveedor,
    producto: fila.producto
      ? { id: aId(fila.producto.id), nombre: fila.producto.nombre }
      : null,
    cantidadDespachada: aNumero(fila.cantidad_despachada),
    valorLinea: aNumero(fila.valor_linea),
  };
}

/** Mapper de la consulta que arranca en la línea, no en la cabecera. */
function aLoteDetalleDesdeLinea(fila: FilaLoteExpandida): LoteCompraDetalle {
  const proveedor = fila.compra?.proveedor ? aProveedor(fila.compra.proveedor) : null;
  const cabecera: Compra = fila.compra
    ? aCompra(fila.compra)
    : {
        // Defensivo: `!inner` garantiza la cabecera, pero un lote huérfano de
        // una migración a medias no debería reventar la pantalla entera.
        id: aId(fila.compra_id),
        proveedorId: "",
        fecha: "",
        numeroFactura: null,
        valorFactura: 0,
        creadoEn: fila.creado_en,
      };

  return aLoteDetalle(fila, cabecera, proveedor);
}

function aCompraDetalle(fila: FilaCompraExpandida): CompraDetalle {
  const compra = aCompra(fila);
  const proveedor = fila.proveedor ? aProveedor(fila.proveedor) : null;
  const lineas = (fila.lineas ?? []).map((linea) =>
    aLoteDetalle(linea, compra, proveedor),
  );

  return {
    ...compra,
    proveedor,
    lineas,
    totalPagado: aNumero(fila.total_pagado),
    saldoPendiente: aNumero(fila.saldo_pendiente),
    estadoPago: fila.estado_pago,
    totalLineas: aNumero(fila.total_lineas),
    totalComprado: aNumero(fila.total_comprado),
    totalDisponible: aNumero(fila.total_disponible),
    difiereDeFactura: Boolean(fila.difiere_de_factura),
  };
}

const aResumenCompras = (fila: FilaResumenCompras): ResumenCompras => ({
  compras: aNumero(fila.compras),
  facturado: aNumero(fila.facturado),
  pagado: aNumero(fila.pagado),
  saldo: aNumero(fila.saldo),
  porSaldar: aNumero(fila.por_saldar),
  porcentajePagado: aNumero(fila.porcentaje_pagado),
  proveedoresConSaldo: aNumero(fila.proveedores_con_saldo),
});

/** Los filtros de compras, tal como los espera el backend. */
const parametrosCompras = (filtro: FiltroCompras) => ({
  desde: filtro.desde,
  hasta: filtro.hasta,
  proveedorId: filtro.proveedorId,
  productoId: filtro.productoId,
  productoIds: filtro.productoIds,
  estadoPago: filtro.estadoPago,
  busqueda: filtro.busqueda?.trim(),
});

const aPagoProveedor = (fila: FilaPagoProveedor): PagoProveedor => ({
  id: aId(fila.id),
  compraId: aId(fila.compra_id),
  fecha: aFecha(fila.fecha),
  monto: aNumero(fila.monto),
  creadoEn: fila.creado_en,
});

export function crearRepositorioCompras(api: ClienteApi): RepositorioCompras {
  return {
    async listar(filtro: FiltroCompras = {}) {
      const r = await api.solicitar<{ filas: FilaCompraExpandida[] }>(
        conFiltros("/api/compras", {
          ...parametrosCompras(filtro),
          limite: filtro.limite ?? LIMITE_LOTES_POR_DEFECTO,
        }),
        { contexto: "cargar las compras" },
      );
      return r.filas.map(aCompraDetalle);
    },

    async resumen(filtro: FiltroCompras = {}) {
      const r = await api.solicitar<{ resumen: FilaResumenCompras }>(
        conFiltros("/api/compras/resumen", parametrosCompras(filtro)),
        { contexto: "resumir las compras" },
      );
      return aResumenCompras(r.resumen);
    },

    async movimientos(filtro: FiltroCompras = {}): Promise<MovimientosProveedor> {
      const r = await api.solicitar<{
        filas: FilaMovimientoProveedor[];
        totales: { cargos: number; abonos: number };
      }>(
        conFiltros("/api/compras/movimientos", parametrosCompras(filtro)),
        { contexto: "cargar los movimientos del proveedor" },
      );
      return {
        filas: r.filas.map((fila) => ({
          fecha: aFecha(fila.fecha),
          tipo: fila.tipo,
          compraId: aId(fila.compra_id),
          numeroFactura: fila.numero_factura,
          proveedor: fila.proveedor ? aProveedor(fila.proveedor) : null,
          cantidad: fila.cantidad,
          precioUnitario: fila.precio_unitario,
          cargo: fila.cargo,
          abono: fila.abono,
          saldo: aNumero(fila.saldo),
        })),
        totales: { cargos: aNumero(r.totales.cargos), abonos: aNumero(r.totales.abonos) },
      };
    },

    async obtener(compraId: ID) {
      const r = await api.solicitar<{ fila: FilaCompraExpandida | null }>(
        `/api/compras/${id(compraId)}`,
        { contexto: "cargar la compra" },
      );
      return r.fila ? aCompraDetalle(r.fila) : null;
    },

    /** Cabecera y líneas: el backend las guarda en una sola transacción. */
    async crear(datos: NuevaCompra) {
      const r = await api.solicitar<{ fila: FilaCompra }>("/api/compras", {
        metodo: "POST",
        contexto: "registrar la compra",
        cuerpo: {
          proveedorId: datos.proveedorId,
          fecha: datos.fecha,
          numeroFactura: datos.numeroFactura,
          valorFactura: datos.valorFactura,
          lineas: datos.lineas.map((linea) => ({
            productoId: linea.productoId,
            cantidadComprada: linea.cantidadComprada,
            precioUnitario: linea.precioUnitario,
          })),
        },
      });
      return aCompra(r.fila);
    },

    async eliminar(compraId: ID) {
      await api.solicitar<void>(`/api/compras/${id(compraId)}`, {
        metodo: "DELETE",
        contexto: "eliminar la compra",
      });
    },
  };
}

export function crearRepositorioLotes(api: ClienteApi): RepositorioLotes {
  async function consultar(filtro: FiltroLotes = {}, contexto: string) {
    const r = await api.solicitar<{ filas: FilaLoteExpandida[] }>(
      conFiltros("/api/lotes", {
        desde: filtro.desde,
        hasta: filtro.hasta,
        proveedorId: filtro.proveedorId,
        productoId: filtro.productoId,
        productoIds: filtro.productoIds,
        soloDisponibles: filtro.soloDisponibles,
        limite: filtro.limite ?? LIMITE_LOTES_POR_DEFECTO,
      }),
      { contexto },
    );
    return r.filas.map(aLoteDetalleDesdeLinea);
  }

  return {
    listar: (filtro) => consultar(filtro, "cargar las líneas de compra"),

    listarDisponibles: (filtro) =>
      consultar({ ...filtro, soloDisponibles: true }, "cargar los lotes disponibles"),

    async obtener(loteId: ID) {
      const r = await api.solicitar<{ fila: FilaLoteExpandida | null }>(`/api/lotes/${id(loteId)}`, {
        contexto: "cargar el lote de compra",
      });
      return r.fila ? aLoteDetalleDesdeLinea(r.fila) : null;
    },

    /**
     * Bloqueo optimista: solo descuenta si la existencia sigue siendo la que se
     * leyó. Si otra venta se coló en medio, devuelve `false`.
     */
    async descontarExistencia(loteId, cantidad, disponibleEsperada) {
      const r = await api.solicitar<{ aplicado: boolean }>(`/api/lotes/${id(loteId)}/descontar`, {
        metodo: "POST",
        contexto: "descontar la existencia del lote",
        cuerpo: { cantidad, disponibleEsperada },
      });
      return r.aplicado;
    },

    async devolverExistencia(loteId, cantidad) {
      await api.solicitar<void>(`/api/lotes/${id(loteId)}/devolver`, {
        metodo: "POST",
        contexto: "devolver la existencia al lote",
        cuerpo: { cantidad },
      });
    },
  };
}

export function crearRepositorioPagosProveedor(api: ClienteApi): RepositorioPagosProveedor {
  return {
    async listarPorCompra(compraId: ID) {
      const r = await api.solicitar<{ filas: FilaPagoProveedor[] }>(
        `/api/compras/${id(compraId)}/pagos`,
        { contexto: "cargar los abonos de la compra" },
      );
      return r.filas.map(aPagoProveedor);
    },

    async crear(datos: NuevoPagoProveedor) {
      const r = await api.solicitar<{ fila: FilaPagoProveedor }>("/api/pagos-proveedor", {
        metodo: "POST",
        contexto: "registrar el abono al proveedor",
        cuerpo: { compraId: datos.compraId, fecha: datos.fecha, monto: datos.monto },
      });
      return aPagoProveedor(r.fila);
    },

    async eliminar(pagoId: ID) {
      await api.solicitar<void>(`/api/pagos-proveedor/${id(pagoId)}`, {
        metodo: "DELETE",
        contexto: "eliminar el abono",
      });
    },
  };
}

/** Exportado para que el repositorio de ventas reutilice el mismo convertidor. */
export { aLoteDetalleDesdeLinea, type FilaLoteExpandida };
