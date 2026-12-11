import { Box, Stack, Typography, useMediaQuery, type Theme } from "@mui/material";
import { ArrowLeft } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { ALTO_ELEMENTO_LISTA, ALTURA_ENCABEZADO } from "./medidas";

export interface PropsListaDetalle {
  /** Nombre de la lista, para el botón «Volver a …» del teléfono. */
  etiquetaLista: string;
  lista: ReactNode;
  /** El registro abierto, o `null` si no hay ninguno. */
  detalle: ReactNode | null;
  /** Lo que se ve a la derecha en escritorio cuando no hay nada abierto. */
  sinSeleccion?: ReactNode;
  alCerrarDetalle: () => void;
}

/**
 * Lista a la izquierda y registro abierto a la derecha. En el teléfono es una
 * cosa a la vez: la lista, y al tocar un elemento, su detalle.
 */
export function ListaDetalle({
  etiquetaLista,
  lista,
  detalle,
  sinSeleccion,
  alCerrarDetalle,
}: PropsListaDetalle) {
  const esTelefono = useMediaQuery((tema: Theme) => tema.breakpoints.down("md"));
  const hayDetalle = detalle !== null;
  const desplazamientoLista = useRef(0);
  const panelDetalle = useRef<HTMLDivElement>(null);
  const primeraVez = useRef(true);

  // En el teléfono la lista se desmonta al abrir un registro: se guarda por
  // dónde iba para devolver al mismo sitio, no al principio de cien filas.
  useLayoutEffect(() => {
    if (!esTelefono) return;
    if (hayDetalle) {
      globalThis.scrollTo({ top: 0 });
    } else if (!primeraVez.current) {
      globalThis.scrollTo({ top: desplazamientoLista.current });
    }
  }, [esTelefono, hayDetalle]);

  // En el teléfono el detalle sustituye a la lista: el foco va con él, para
  // teclado y lector de pantalla. En escritorio no se mueve, así quien recorre
  // la lista con el teclado sigue donde estaba.
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    if (esTelefono && hayDetalle) panelDetalle.current?.focus();
  }, [hayDetalle, esTelefono]);

  if (esTelefono) {
    if (!hayDetalle) {
      return (
        <Box
          onClickCapture={() => {
            desplazamientoLista.current = globalThis.scrollY;
          }}
        >
          {lista}
        </Box>
      );
    }
    return (
      <Box ref={panelDetalle} tabIndex={-1} sx={{ "&:focus": { outline: "none" } }}>
        <Box
          component="button"
          type="button"
          onClick={alCerrarDetalle}
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.75,
            minHeight: 44,
            mb: 1,
            ml: -1,
            px: 1,
            border: 0,
            borderRadius: 1,
            bgcolor: "transparent",
            font: "inherit",
            fontSize: 14,
            fontWeight: 500,
            color: "primary.main",
            "&:active": { bgcolor: "action.hover" },
          }}
        >
          <ArrowLeft size={18} aria-hidden />
          Volver a {etiquetaLista.toLowerCase()}
        </Box>
        {detalle}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { md: "minmax(300px, 360px) minmax(0, 1fr)", xl: "400px minmax(0, 1fr)" },
        alignItems: "start",
        gap: 2,
      }}
    >
      <Box sx={{ minWidth: 0 }}>{lista}</Box>
      <Box
        className="custom-scrollbar"
        sx={(tema) => ({
          position: "sticky",
          top: ALTURA_ENCABEZADO + 16,
          // El detalle se queda a la vista mientras la lista se desplaza.
          maxHeight: `calc(100dvh - ${ALTURA_ENCABEZADO + 32}px)`,
          overflowY: "auto",
          minWidth: 0,
          border: `1px solid ${tema.superficie.borde}`,
          borderRadius: 2,
          bgcolor: "background.paper",
        })}
      >
        {hayDetalle ? detalle : (sinSeleccion ?? <SinSeleccion />)}
      </Box>
    </Box>
  );
}

function SinSeleccion() {
  return (
    <Stack sx={{ alignItems: "center", justifyContent: "center", minHeight: 280, px: 3, textAlign: "center" }}>
      <Typography sx={{ fontSize: 14, color: "text.secondary", maxWidth: "36ch", lineHeight: 1.55 }}>
        Elige un elemento de la lista para ver su detalle.
      </Typography>
    </Stack>
  );
}

export interface PropsElementoLista {
  seleccionado: boolean;
  alElegir: () => void;
  /** Línea principal: quién o qué (p. ej. el proveedor). */
  titulo: ReactNode;
  /** Línea de apoyo: fecha, número de factura… */
  subtitulo?: ReactNode;
  /** Cifra a la derecha, con números tabulares. */
  valor?: ReactNode;
  /** Bajo la cifra: estado o insignia. */
  estado?: ReactNode;
}

/** Una fila de la lista: toda ella es el botón que abre el detalle. */
export function ElementoLista({ seleccionado, alElegir, titulo, subtitulo, valor, estado }: PropsElementoLista) {
  return (
    <Box component="li" sx={{ listStyle: "none" }}>
      <Box
        component="button"
        type="button"
        onClick={alElegir}
        aria-current={seleccionado ? "true" : undefined}
        sx={(tema) => ({
          display: "flex",
          width: "100%",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 2,
          minHeight: ALTO_ELEMENTO_LISTA,
          px: 1.75,
          py: 1.25,
          border: 0,
          borderBottom: `1px solid ${tema.superficie.bordeSuave}`,
          bgcolor: "transparent",
          font: "inherit",
          textAlign: "left",
          color: "text.primary",
          cursor: "pointer",
          transition: tema.transitions.create("background-color", { duration: 120 }),
          "&:hover": { bgcolor: "action.hover" },
          "&:focus-visible": { outline: `2px solid ${tema.palette.primary.main}`, outlineOffset: -2 },
          "&[aria-current='true']": { bgcolor: "action.selected" },
          "&[aria-current='true'] .titulo-elemento": { color: "primary.main" },
        })}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            className="titulo-elemento"
            noWrap
            sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}
          >
            {titulo}
          </Typography>
          {subtitulo && (
            <Typography noWrap sx={{ mt: 0.25, fontSize: 13, lineHeight: 1.4, color: "text.secondary" }}>
              {subtitulo}
            </Typography>
          )}
        </Box>
        {(valor || estado) && (
          <Stack sx={{ alignItems: "flex-end", gap: 0.5, flexShrink: 0 }}>
            {valor && (
              <Typography className="cifras" sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                {valor}
              </Typography>
            )}
            {estado}
          </Stack>
        )}
      </Box>
    </Box>
  );
}

/** Contenedor de `ElementoLista`, con el borde y el fondo de la lista. */
export function ContenedorLista({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <Box
      component="ul"
      aria-label={etiqueta}
      sx={(tema) => ({
        m: 0,
        p: 0,
        overflow: "hidden",
        border: `1px solid ${tema.superficie.borde}`,
        borderRadius: 2,
        bgcolor: "background.paper",
        "& > li:last-of-type > button": { borderBottom: 0 },
      })}
    >
      {children}
    </Box>
  );
}
