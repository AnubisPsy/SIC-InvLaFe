import type {
  DatosConversion,
  DatosCotizacion,
  EstadoCotizacion,
  FiltroCotizaciones,
  ID,
} from "@invlafe/core";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { claves } from "./claves";
import { useCore } from "./contexto";

export function useCotizaciones(filtro?: FiltroCotizaciones) {
  const core = useCore();
  return useQuery({
    queryKey: claves.cotizaciones.lista(filtro),
    // Al cambiar los filtros, las filas anteriores siguen a la vista (atenuadas)
    // hasta que llegan las nuevas, en vez de vaciar la tabla.
    placeholderData: keepPreviousData,
    queryFn: () => core.cotizaciones.listar(filtro),
  });
}

/** Cifras de las tarjetas (sin el filtro de estado: el servidor lo ignora). */
export function useResumenCotizaciones(filtro?: FiltroCotizaciones) {
  const core = useCore();
  return useQuery({
    queryKey: claves.cotizaciones.resumen(filtro),
    // Al cambiar los filtros, las cifras anteriores siguen a la vista hasta
    // que llegan las nuevas, en vez de volver a cero.
    placeholderData: keepPreviousData,
    queryFn: () => core.cotizaciones.resumen(filtro),
  });
}

export function useCotizacion(id: ID | null | undefined) {
  const core = useCore();
  return useQuery({
    queryKey: claves.cotizaciones.cotizacion(id ?? ""),
    queryFn: () => core.cotizaciones.obtener(id as ID),
    enabled: Boolean(id),
  });
}

export function useCrearCotizacion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (datos: DatosCotizacion) => core.cotizaciones.crear(datos),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
    },
  });
}

export function useActualizarCotizacion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: ({ id, datos }: { id: ID; datos: DatosCotizacion }) =>
      core.cotizaciones.actualizar(id, datos),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
    },
  });
}

export function useCambiarEstadoCotizacion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: ({ id, estado }: { id: ID; estado: EstadoCotizacion }) =>
      core.cotizaciones.cambiarEstado(id, estado),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
    },
  });
}

export function useEliminarCotizacion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (id: ID) => core.cotizaciones.eliminar(id),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
    },
  });
}

/**
 * Convertir genera una venta por línea cotizada, así que invalida también
 * compras e inventario: la existencia de varios lotes acaba de bajar.
 */
export function useConvertirCotizacion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: ({ id, datos }: { id: ID; datos: DatosConversion }) =>
      core.cotizaciones.convertirEnVenta(id, datos),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.compras.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.inventario.todo });
    },
  });
}

/**
 * Anular la conversión borra las ventas y devuelve su existencia a los lotes,
 * así que invalida lo mismo que convertir.
 */
export function useAnularConversion() {
  const core = useCore();
  const clienteQuery = useQueryClient();

  return useMutation({
    mutationFn: (id: ID) => core.cotizaciones.anularConversion(id),
    onSuccess: () => {
      clienteQuery.invalidateQueries({ queryKey: claves.cotizaciones.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.ventas.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.compras.todo });
      clienteQuery.invalidateQueries({ queryKey: claves.inventario.todo });
    },
  });
}
