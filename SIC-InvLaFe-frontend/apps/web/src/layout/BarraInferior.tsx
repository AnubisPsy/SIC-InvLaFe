import { usePermisos } from "@invlafe/query";
import { alpha, Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import { Ellipsis, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { NavLink, useLocation } from "react-router";
import {
  agruparPorGrupo,
  NAVEGACION,
  repartirBarraInferior,
  RUTA_INICIO,
  type EntradaNavegacion,
} from "../app/navegacion";
import { ALTURA_BARRA_INFERIOR } from "./medidas";

/**
 * Navegación del teléfono: los módulos del día a mano del pulgar y el resto
 * detrás de «Más», en una hoja que sube desde abajo.
 */
export function BarraInferior() {
  const { puedeVer } = usePermisos();
  const { pathname } = useLocation();
  const [masAbierto, setMasAbierto] = useState(false);
  const idHoja = useId();

  const visibles = NAVEGACION.filter((entrada) => puedeVer(entrada.modulo));
  const { fijas, resto } = repartirBarraInferior(visibles);
  const enResto = resto.some((entrada) => estaEnRuta(pathname, entrada.ruta));

  // Al navegar desde la hoja (o con el botón atrás) la hoja se cierra sola.
  useEffect(() => setMasAbierto(false), [pathname]);

  return (
    <>
      <Box
        component="nav"
        aria-label="Menú principal"
        sx={(tema) => ({
          position: "fixed",
          insetInline: 0,
          bottom: 0,
          zIndex: 40,
          display: { xs: "grid", md: "none" },
          gridTemplateColumns: `repeat(${1 + fijas.length + (resto.length > 0 ? 1 : 0)}, minmax(0, 1fr))`,
          borderTop: 1,
          borderColor: "divider",
          bgcolor: tema.palette.mode === "light" ? "rgba(255, 255, 255, 0.96)" : "rgba(21, 32, 36, 0.96)",
          backdropFilter: "saturate(1.4) blur(8px)",
          // La barra de gestos del teléfono no debe tapar los botones.
          pb: "env(safe-area-inset-bottom)",
          px: 0.5,
        })}
      >
        <BotonBarra
          como="enlace"
          to={RUTA_INICIO.ruta}
          exacta
          icono={RUTA_INICIO.icono}
          etiqueta={RUTA_INICIO.etiqueta}
        />
        {fijas.map((entrada) => (
          <BotonBarra
            key={entrada.modulo}
            como="enlace"
            to={entrada.ruta}
            icono={entrada.icono}
            etiqueta={entrada.etiquetaCorta ?? entrada.etiqueta}
          />
        ))}
        {resto.length > 0 && (
          <BotonBarra
            como="boton"
            icono={Ellipsis}
            etiqueta="Más"
            activo={enResto}
            onClick={() => setMasAbierto(true)}
            aria-haspopup="dialog"
            aria-expanded={masAbierto}
            aria-controls={masAbierto ? idHoja : undefined}
          />
        )}
      </Box>

      <Drawer
        anchor="bottom"
        open={masAbierto}
        onClose={() => setMasAbierto(false)}
        slotProps={{
          paper: {
            id: idHoja,
            "aria-label": "Más módulos",
            sx: {
              maxHeight: "85dvh",
              borderTopLeftRadius: 14,
              borderTopRightRadius: 14,
              pb: "env(safe-area-inset-bottom)",
            },
          },
        }}
      >
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", px: 2, pt: 1.5, pb: 0.5 }}>
          <Typography variant="h2" component="h2">
            Más módulos
          </Typography>
          <IconButton aria-label="Cerrar" onClick={() => setMasAbierto(false)} sx={{ width: 44, height: 44, mr: -1 }}>
            <X size={20} />
          </IconButton>
        </Stack>
        <Box className="custom-scrollbar" sx={{ overflowY: "auto", px: 1, pb: 2 }}>
          {agruparPorGrupo(resto).map((grupo) => (
            <Box key={grupo.clave} component="section" aria-label={grupo.etiqueta} sx={{ mt: 1.5 }}>
              <Typography
                component="h3"
                sx={{ px: 1.5, pb: 0.5, fontSize: 12, fontWeight: 600, color: "text.secondary" }}
              >
                {grupo.etiqueta}
              </Typography>
              {grupo.entradas.map((entrada) => (
                <FilaHoja key={entrada.modulo} entrada={entrada} />
              ))}
            </Box>
          ))}
        </Box>
      </Drawer>
    </>
  );
}

function estaEnRuta(pathname: string, ruta: string) {
  return pathname === ruta || pathname.startsWith(`${ruta}/`);
}

const tintaActiva = (tema: import("@mui/material").Theme) =>
  alpha(tema.palette.primary.main, tema.palette.mode === "light" ? 0.12 : 0.18);

type PropsBotonBarra = {
  icono: LucideIcon;
  etiqueta: string;
} & (
  | { como: "enlace"; to: string; exacta?: boolean }
  | {
      como: "boton";
      activo: boolean;
      onClick: () => void;
      "aria-haspopup": "dialog";
      "aria-expanded": boolean;
      "aria-controls"?: string;
    }
);

function BotonBarra(props: PropsBotonBarra) {
  const { icono: Icono, etiqueta } = props;

  const contenido = (
    <>
      <Box
        component="span"
        className="pastilla"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 52,
          height: 28,
          borderRadius: 999,
          transition: (tema) => tema.transitions.create("background-color", { duration: 150 }),
        }}
      >
        <Icono size={20} aria-hidden />
      </Box>
      <Box
        component="span"
        sx={{
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontSize: 11.5,
          lineHeight: 1.2,
        }}
      >
        {etiqueta}
      </Box>
    </>
  );

  const estilos = {
    display: "flex",
    minWidth: 0,
    height: ALTURA_BARRA_INFERIOR,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 0.5,
    border: 0,
    bgcolor: "transparent",
    font: "inherit",
    fontWeight: 500,
    color: "text.secondary",
    textDecoration: "none",
    WebkitTapHighlightColor: "transparent",
    "&:active .pastilla": { bgcolor: "action.hover" },
    "&.active, &[data-activo='true']": {
      color: "primary.main",
      fontWeight: 600,
      "& .pastilla": { bgcolor: tintaActiva },
    },
  } as const;

  if (props.como === "enlace") {
    return (
      <Box component={NavLink} to={props.to} end={props.exacta} sx={estilos}>
        {contenido}
      </Box>
    );
  }

  return (
    <Box
      component="button"
      type="button"
      onClick={props.onClick}
      data-activo={props.activo}
      aria-haspopup={props["aria-haspopup"]}
      aria-expanded={props["aria-expanded"]}
      aria-controls={props["aria-controls"]}
      sx={estilos}
    >
      {contenido}
    </Box>
  );
}

function FilaHoja({ entrada }: { entrada: EntradaNavegacion }) {
  return (
    <Box
      component={NavLink}
      to={entrada.ruta}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        minHeight: 56,
        px: 1.5,
        borderRadius: 1.5,
        color: "text.primary",
        textDecoration: "none",
        "&:active": { bgcolor: "action.hover" },
        "&.active": { bgcolor: tintaActiva, color: "primary.main" },
      }}
    >
      <Box component="span" sx={{ display: "flex", color: "inherit", opacity: 0.85 }}>
        <entrada.icono size={20} aria-hidden />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: "inherit" }}>
          {entrada.etiqueta}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: 1.4, color: "text.secondary" }}>
          {entrada.descripcion}
        </Typography>
      </Box>
    </Box>
  );
}
