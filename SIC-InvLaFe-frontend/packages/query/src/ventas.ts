import {
  esErrorApp,
  type FiltroVentas,
  type ID,
  type NuevaVenta,
  type NuevoPagoCliente,
} from "@invlafe/core";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { claves } from "./claves";
import { useCore } from "./contexto";

export function useVentas(filtro?: FiltroVentas) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.lista(filtro),
    // Al cambiar los filtros, las filas anteriores siguen a la vista (atenuadas)
    // hasta que llegan las nuevas, en vez de vaciar la tabla.
    placeholderData: keepPreviousData,
    queryFn: () => core.ventas.listarVentas(filtro),
  });
}

/**
 * Totales de todas las ventas del filtro, calculados por el backend: las
 * tarjetas de Despachos ya no suman la lista visible (que tiene tope).
 */
export function useResumenVentas(filtro?: FiltroVentas) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.resumen(filtro),
    // Al cambiar los filtros, las cifras anteriores siguen a la vista hasta
    // que llegan las nuevas, en vez de volver a cero.
    placeholderData: keepPreviousData,
    queryFn: () => core.ventas.resumenVentas(filtro),
  });
}

export function useVenta(id: ID | null | undefined) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.venta(id ?? ""),
    queryFn: () => core.ventas.obtenerVenta(id as ID),
    enabled: Boolean(id),
  });
}

export function useAbonosCliente(ventaId: ID | null | undefined) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.abonos(ventaId ?? ""),
    queryFn: () => core.ventas.listarAbonosDeVenta(ventaId as ID),
    enabled: Boolean(ventaId),
  });
}

/** Saldos agrupados por cliente para la pantalla de cobros. */
export function useCobrosPorCliente(filtro?: FiltroVentas) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.cobrosPorCliente(filtro),
    // Al cambiar los filtros, las filas anteriores siguen a la vista (atenuadas)
    // hasta que llegan las nuevas, en vez de vaciar la tabla.
    placeholderData: keepPreviousData,
    queryFn: () => core.ventas.resumenCobrosPorCliente(filtro),
  });
}

/** Ledger histórico (ventas + abonos) para el reporte de cobro a clientes. */
export function useMovimientosCliente(filtro?: FiltroVentas) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.movimientos(filtro),
    // Al cambiar los filtros, las filas anteriores siguen a la vista (atenuadas)
    // hasta que llegan las nuevas, en vez de vaciar la tabla.
    placeholderData: keepPreviousData,
    queryFn: () => core.ventas.listarMovimientosCliente(filtro),
  });
}

/**
 * Registrar una venta mueve tres cosas: la venta, la existencia del lote y el
 * cuadre. Los tres módulos se invalidan juntos para que ninguna pantalla quede
 * mostrando galones que ya se despacharon.
 */
export function useRegistrarVenta() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (datos: NuevaVenta) => core.ventas.registrarVenta(datos),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.compras.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.pendientes });
      clienteQuery.invalidateQueries({ queryKey: claves.inventario.todo });
    },
  });
}

export function useAnularVenta() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (id: ID) => core.ventas.anularVenta(id),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.compras.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.pendientes });
      clienteQuery.invalidateQueries({ queryKey: claves.inventario.todo });
    },
  });
}

/**
 * Un 409 de bloqueo optimista significa que el saldo ya cambió en el
 * servidor: la pantalla debe refrescarse para mostrar el valor real. Otros
 * errores (validación, permisos, red) no tocaron el saldo, así que no hace
 * falta refrescar nada.
 */
function refrescarVentasSiHuboConflicto(clienteQuery: ReturnType<typeof useQueryClient>, error: unknown) {
  if (esErrorApp(error) && error.codigo === "CONFLICTO") {
    clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
    clienteQuery.invalidateQueries({ queryKey: claves.pendientes });
  }
}

export function useRegistrarAbonoCliente() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (datos: NuevoPagoCliente) => core.ventas.registrarAbonoCliente(datos),
    onSuccess: () => {
      // El saldo vive en la propia venta, así que basta con el módulo de ventas.
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.pendientes });
    },
    onError: (error) => refrescarVentasSiHuboConflicto(clienteQuery, error),
  });
}

export function useEliminarAbonoCliente() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (id: ID) => core.ventas.eliminarAbonoCliente(id),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.pendientes });
    },
    onError: (error) => refrescarVentasSiHuboConflicto(clienteQuery, error),
  });
}
