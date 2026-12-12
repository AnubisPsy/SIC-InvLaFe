import { RESUMEN_CUADRE_VACIO, type FiltroCuadre, type ID } from "@invlafe/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { claves } from "./claves";
import { useCore } from "./contexto";

/**
 * Cuadre de galones: cada lote con sus cifras y el resumen agregado (las
 * ventas de un lote se piden al abrirlo, con `useVentasDeLote`).
 *
 * Las cifras y el resumen los calcula el backend (`GET /api/cuadre`) sobre el
 * mismo conjunto de lotes; aquí solo se separan para la pantalla.
 */
export function useCuadre(filtro?: FiltroCuadre) {
  const core = useCore();

  const consulta = useQuery({
    queryKey: claves.inventario.cuadre(filtro),
    // Al cambiar los filtros, las filas anteriores siguen a la vista (atenuadas)
    // hasta que llegan las nuevas, en vez de vaciar la tabla.
    placeholderData: keepPreviousData,
    queryFn: () => core.inventario.cuadreDeLotes(filtro),
  });

  return {
    ...consulta,
    data: consulta.data?.lotes,
    resumen: consulta.data?.resumen ?? RESUMEN_CUADRE_VACIO,
  };
}

/** Las ventas de un lote del cuadre, al abrirlo (con el permiso de Cuadre). */
export function useVentasDeLote(loteCompraId: ID) {
  const core = useCore();
  return useQuery({
    queryKey: claves.ventas.deLote(loteCompraId),
    queryFn: () => core.inventario.ventasDeLote(loteCompraId),
  });
}

/** Lo abierto hoy, ya calculado y filtrado por permisos en el backend. */
export function usePendientes() {
  const core = useCore();
  return useQuery({
    queryKey: claves.pendientes,
    queryFn: () => core.pendientes.obtener(),
    // Es la pantalla de entrada: al volver a ella siempre se pide de nuevo.
    staleTime: 0,
  });
}
