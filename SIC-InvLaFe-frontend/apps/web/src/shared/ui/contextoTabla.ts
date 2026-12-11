import { createContext, useContext } from "react";

/** Lo que una consulta en curso le pide a la `Tabla` que la contiene. */
export interface EstadoRecargaTabla {
  /** `aria-busy`: los datos de la tabla se están actualizando. */
  ocupada: boolean;
  /** Barra fina arriba: la recarga ya tarda lo bastante como para notarse. */
  barra: boolean;
  /** Filas atenuadas: lo que se ve es de los filtros anteriores. */
  atenuada: boolean;
}

export const RECARGA_INACTIVA: EstadoRecargaTabla = { ocupada: false, barra: false, atenuada: false };

/**
 * `EstadoConsulta` vive dentro de `<tbody>`, donde no puede envolver las filas
 * en nada; por eso le avisa a la tabla y es ella la que pinta la barra y
 * atenúa las filas.
 */
export const ContextoTabla = createContext<((estado: EstadoRecargaTabla) => void) | null>(null);

export const useAvisarTabla = () => useContext(ContextoTabla);
