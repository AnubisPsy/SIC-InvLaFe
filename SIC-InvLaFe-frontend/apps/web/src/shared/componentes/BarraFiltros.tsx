import { inicioDeMesISO, hoyISO, type FechaISO } from "@invlafe/core";
import { Box } from "@mui/material";
import { RotateCcw, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Boton, Entrada, Etiqueta, SelectorFecha } from "../ui";

export interface EstadoFiltros {
  busqueda: string;
  desde: FechaISO;
  hasta: FechaISO;
}

/**
 * Estado de filtros compartido por los listados.
 *
 * Arranca en el mes corriente en lugar de "todo": los listados de un negocio en
 * marcha crecen sin parar y abrir la pantalla con miles de filas no ayuda a
 * nadie.
 */
export function useFiltros(inicial?: Partial<EstadoFiltros>) {
  const porDefecto: EstadoFiltros = {
    busqueda: "",
    desde: inicioDeMesISO(),
    hasta: hoyISO(),
    ...inicial,
  };

  const [filtros, setFiltros] = useState<EstadoFiltros>(porDefecto);

  return {
    filtros,
    cambiar: <C extends keyof EstadoFiltros>(campo: C, valor: EstadoFiltros[C]) =>
      setFiltros((actual) => ({ ...actual, [campo]: valor })),
    reiniciar: () => setFiltros(porDefecto),
  };
}

export function BarraFiltros({
  filtros,
  alCambiar,
  alReiniciar,
  marcadorBusqueda = "Buscar…",
  children,
}: {
  filtros: EstadoFiltros;
  alCambiar: <C extends keyof EstadoFiltros>(
    campo: C,
    valor: EstadoFiltros[C],
  ) => void;
  alReiniciar: () => void;
  marcadorBusqueda?: string;
  /** Selectores propios del módulo (proveedor, cliente, estado…). */
  children?: ReactNode;
}) {
  return (
    <Box
      role="search"
      aria-label="Filtros"
      sx={{
        mb: 2,
        borderRadius: "8px",
        border: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        p: { xs: 1.5, sm: 2 },
      }}
    >
      <Box
        sx={{
          display: "grid",
          gap: { xs: 1.25, sm: 1.5 },
          alignItems: "end",
          // En el teléfono, búsqueda arriba y las dos fechas lado a lado.
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(4, minmax(0, 1fr))",
            xl: "repeat(5, minmax(0, 1fr))",
          },
        }}
      >
        <Box sx={{ gridColumn: "span 2" }}>
          <Etiqueta htmlFor="filtro-busqueda">Buscar</Etiqueta>
          <Box sx={{ position: "relative" }}>
            <Box
              component="span"
              aria-hidden
              sx={{
                position: "absolute",
                left: 12,
                top: "50%",
                transform: "translateY(-50%)",
                display: "flex",
                pointerEvents: "none",
                zIndex: 1,
                color: "text.secondary",
              }}
            >
              <Search size={16} />
            </Box>
            <Entrada
              id="filtro-busqueda"
              type="search"
              value={filtros.busqueda}
              placeholder={marcadorBusqueda}
              sx={{ pl: 4.25 }}
              onChange={(evento) => alCambiar("busqueda", evento.target.value)}
            />
          </Box>
        </Box>

        <Box>
          <Etiqueta htmlFor="filtro-desde">Desde</Etiqueta>
          <SelectorFecha
            id="filtro-desde"
            value={filtros.desde}
            max={filtros.hasta}
            onChange={(fecha) => alCambiar("desde", fecha)}
          />
        </Box>

        <Box>
          <Etiqueta htmlFor="filtro-hasta">Hasta</Etiqueta>
          <SelectorFecha
            id="filtro-hasta"
            value={filtros.hasta}
            min={filtros.desde}
            onChange={(fecha) => alCambiar("hasta", fecha)}
          />
        </Box>

        {children}

        <Box sx={{ display: "flex", alignItems: "flex-end", gridColumn: { xs: "span 2", sm: "auto" } }}>
          <Boton
            variante="contorno"
            anchoCompleto
            onClick={alReiniciar}
            iconoInicio={<RotateCcw size={16} aria-hidden />}
          >
            Limpiar
          </Boton>
        </Box>
      </Box>
    </Box>
  );
}
