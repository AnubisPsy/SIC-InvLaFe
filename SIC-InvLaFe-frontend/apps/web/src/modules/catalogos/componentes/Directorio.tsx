import { formatearFecha, type UsoCliente, type UsoProducto, type UsoProveedor } from "@invlafe/core";
import { Box, Typography } from "@mui/material";
import { RotateCcw, Search } from "lucide-react";
import type { ReactNode } from "react";
import { Boton, Celda, Entrada, Etiqueta, EsqueletoMetricas, Modal, useRetardo } from "../../../shared/ui";
import { enumerar, partesDeUso } from "./uso";

/**
 * Piezas compartidas por las pantallas de Clientes, Proveedores y Productos:
 * todas muestran el directorio que calcula el backend (uso, saldos,
 * existencia) con las mismas métricas, filtros y celdas.
 */

/** Fila de métricas; mientras carga, el esqueleto con su forma (tras el retardo). */
export function MetricasDirectorio({
  cargando,
  cantidad,
  children,
}: {
  cargando: boolean;
  cantidad: number;
  children: ReactNode;
}) {
  const verEsqueleto = useRetardo(cargando);
  return (
    <Box
      aria-busy={cargando}
      sx={{
        mb: 3,
        display: "grid",
        gap: 2,
        gridTemplateColumns: { xs: "1fr", sm: `repeat(${cantidad}, minmax(0, 1fr))` },
      }}
    >
      {cargando ? (
        <Box sx={{ display: "contents", "& > *": { visibility: verEsqueleto ? "visible" : "hidden" } }}>
          <EsqueletoMetricas cantidad={cantidad} />
        </Box>
      ) : (
        children
      )}
    </Box>
  );
}

/**
 * Búsqueda, filtros propios de la pantalla y la acción de crear, en una barra.
 * «Limpiar» aparece solo cuando hay algo que limpiar.
 */
export function BarraDirectorio({
  busqueda,
  alBuscar,
  marcador,
  hayFiltros,
  alLimpiar,
  accion,
  children,
}: {
  busqueda: string;
  alBuscar: (texto: string) => void;
  marcador: string;
  hayFiltros: boolean;
  alLimpiar: () => void;
  /** El botón de crear, a la derecha (abajo en el teléfono). */
  accion?: ReactNode;
  /** Selectores de la pantalla, cada uno con su `Etiqueta`. */
  children?: ReactNode;
}) {
  return (
    <Box
      sx={{
        mb: 2,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        gap: { xs: 1.25, sm: 1.5 },
      }}
    >
      <Box
        role="search"
        aria-label="Filtros"
        sx={{
          display: "grid",
          flex: "1 1 auto",
          gap: { xs: 1.25, sm: 1.5 },
          alignItems: "end",
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            md: "minmax(220px, 320px) repeat(auto-fit, minmax(160px, 200px))",
          },
        }}
      >
        <Box sx={{ gridColumn: { xs: "span 2", md: "auto" } }}>
          <Etiqueta htmlFor="directorio-busqueda">Buscar</Etiqueta>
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
              id="directorio-busqueda"
              type="search"
              value={busqueda}
              placeholder={marcador}
              sx={{ pl: 4.25 }}
              onChange={(evento) => alBuscar(evento.target.value)}
            />
          </Box>
        </Box>
        {children}
        {hayFiltros && (
          <Box sx={{ gridColumn: { xs: "span 2", md: "auto" } }}>
            <Boton variante="contorno" onClick={alLimpiar} iconoInicio={<RotateCcw size={16} aria-hidden />}>
              Limpiar
            </Boton>
          </Box>
        )}
      </Box>
      {accion && <Box sx={{ flex: { xs: "1 1 100%", sm: "0 0 auto" }, "& > *": { width: { xs: "100%", sm: "auto" } } }}>{accion}</Box>}
    </Box>
  );
}

/** «3 ventas · 1 cotización», o «Sin movimientos» atenuado. */
export function CeldaUso({ uso }: { uso: UsoCliente | UsoProveedor | UsoProducto }) {
  const partes = partesDeUso(uso);
  return (
    <Celda etiqueta="Movimientos">
      {partes.length ? (
        partes.join(" · ")
      ) : (
        <Typography component="span" sx={{ fontSize: "inherit", color: "text.secondary" }}>
          Sin movimientos
        </Typography>
      )}
    </Celda>
  );
}

export function CeldaActividad({ fecha }: { fecha: string | null }) {
  return (
    <Celda etiqueta="Última actividad" sx={{ whiteSpace: "nowrap" }}>
      {fecha ? formatearFecha(fecha) : "—"}
    </Celda>
  );
}

/**
 * Lo que se ve al intentar eliminar un registro con movimientos: no se puede,
 * y por qué. Sin botón de confirmar: no hay nada que confirmar.
 */
export function ModalEnUso({
  nombre,
  uso,
  singular,
  alCerrar,
}: {
  nombre: string | null;
  uso: UsoCliente | UsoProveedor | UsoProducto | null;
  /** «cliente», «proveedor», «producto». */
  singular: string;
  alCerrar: () => void;
}) {
  const partes = uso ? partesDeUso(uso) : [];
  const verbo = uso && "compras" in uso && "ventas" in uso ? "aparece en" : "tiene";
  return (
    <Modal
      abierto={Boolean(nombre)}
      alCerrar={alCerrar}
      titulo={`No se puede eliminar el ${singular}`}
      acciones={<Boton onClick={alCerrar}>Entendido</Boton>}
    >
      <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
        <strong>{nombre}</strong> {verbo} {enumerar(partes)}. Los movimientos registrados lo
        necesitan, así que no se puede eliminar.
      </Typography>
    </Modal>
  );
}
