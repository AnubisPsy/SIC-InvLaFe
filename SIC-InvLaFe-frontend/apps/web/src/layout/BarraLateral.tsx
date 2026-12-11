import { usePermisos } from "@invlafe/query";
import { alpha, Box, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { agruparPorGrupo, NAVEGACION, RUTA_INICIO } from "../app/navegacion";
import { useBarraLateral } from "../contextos/BarraLateralContexto";
import { Marca } from "./Marca";
import { ALTURA_ENCABEZADO, ANCHO_COLAPSADA, ANCHO_EXPANDIDA } from "./medidas";

/** Oculto a la vista pero presente para el lector de pantalla. */
const VISUALMENTE_OCULTO = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

/**
 * Menú de escritorio y tableta. En el teléfono no se muestra: lo sustituye la
 * barra inferior (ver `BarraInferior`).
 */
export function BarraLateral() {
  const { expandida, sobrevolada, setSobrevolada } = useBarraLateral();
  const { puedeVer } = usePermisos();

  // El menú solo lista lo que el rol puede ver: esconder la entrada evita que
  // el usuario navegue a una pantalla que el backend le va a negar.
  const grupos = agruparPorGrupo(NAVEGACION.filter((entrada) => puedeVer(entrada.modulo)));
  const mostrarTexto = expandida || sobrevolada;

  return (
    <Box
      component="aside"
      aria-label="Menú principal"
      onMouseEnter={() => !expandida && setSobrevolada(true)}
      onMouseLeave={() => setSobrevolada(false)}
      // Con el teclado el riel también se abre, para que se lean los nombres.
      onFocus={() => !expandida && setSobrevolada(true)}
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setSobrevolada(false);
      }}
      sx={(tema) => ({
        position: "fixed",
        left: 0,
        top: 0,
        zIndex: 50,
        display: { xs: "none", md: "flex" },
        height: "100dvh",
        flexDirection: "column",
        borderRight: 1,
        borderColor: "divider",
        bgcolor: tema.superficie.lateral,
        width: mostrarTexto ? ANCHO_EXPANDIDA : ANCHO_COLAPSADA,
        boxShadow: sobrevolada && !expandida ? "8px 0 24px -12px rgba(12, 18, 21, 0.25)" : "none",
        transition: tema.transitions.create(["width", "box-shadow"], { duration: 180 }),
      })}
    >
      <Box
        sx={{
          display: "flex",
          height: ALTURA_ENCABEZADO,
          flexShrink: 0,
          alignItems: "center",
          px: mostrarTexto ? 2 : 0,
          justifyContent: mostrarTexto ? "flex-start" : "center",
        }}
      >
        <NavLink to="/" aria-label="Ir al inicio">
          <Marca soloIsotipo={!mostrarTexto} />
        </NavLink>
      </Box>

      <Stack
        component="nav"
        aria-label="Módulos"
        className="no-scrollbar"
        sx={{ flex: 1, overflowY: "auto", overflowX: "hidden", px: mostrarTexto ? 1.5 : 1, pt: 1, pb: 3 }}
      >
        <EnlaceMenu
          to={RUTA_INICIO.ruta}
          icono={<RUTA_INICIO.icono size={18} aria-hidden />}
          etiqueta={RUTA_INICIO.etiqueta}
          mostrarTexto={mostrarTexto}
          exacta
        />

        {grupos.map((grupo) => (
          <Box
            key={grupo.clave}
            component="section"
            aria-labelledby={`grupo-menu-${grupo.clave}`}
            sx={{ mt: mostrarTexto ? 2 : 1.25 }}
          >
            {/*
              Con el riel cerrado el nombre del grupo no cabe: queda una línea
              que separa los bloques y el nombre sigue ahí para el lector.
            */}
            <Typography
              id={`grupo-menu-${grupo.clave}`}
              sx={
                mostrarTexto
                  ? {
                      px: 1.25,
                      pb: 0.75,
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1.4,
                      color: "text.secondary",
                      whiteSpace: "nowrap",
                    }
                  : VISUALMENTE_OCULTO
              }
            >
              {grupo.etiqueta}
            </Typography>
            {!mostrarTexto && (
              <Box role="presentation" sx={{ mx: 1.5, mb: 1.25, borderTop: 1, borderColor: "divider" }} />
            )}
            <Stack sx={{ gap: 0.25 }}>
              {grupo.entradas.map((entrada) => (
                <EnlaceMenu
                  key={entrada.modulo}
                  to={entrada.ruta}
                  icono={<entrada.icono size={18} aria-hidden />}
                  etiqueta={entrada.etiqueta}
                  mostrarTexto={mostrarTexto}
                />
              ))}
            </Stack>
          </Box>
        ))}

        {grupos.length === 0 && mostrarTexto && (
          <Typography sx={{ px: 1.25, py: 2, fontSize: 13, lineHeight: 1.6, color: "text.secondary" }}>
            Tu rol todavía no tiene módulos asignados. Pide al administrador que
            configure tus permisos.
          </Typography>
        )}
      </Stack>
    </Box>
  );
}

function EnlaceMenu({
  to,
  icono,
  etiqueta,
  mostrarTexto,
  exacta = false,
}: {
  to: string;
  icono: ReactNode;
  etiqueta: string;
  mostrarTexto: boolean;
  exacta?: boolean;
}) {
  return (
    <Box
      component={NavLink}
      to={to}
      end={exacta}
      // Colapsada solo queda el icono: el nombre sigue disponible para el
      // lector de pantalla y como globo al pasar el cursor.
      aria-label={mostrarTexto ? undefined : etiqueta}
      title={mostrarTexto ? undefined : etiqueta}
      sx={{
        display: "flex",
        width: "100%",
        minHeight: 38,
        alignItems: "center",
        justifyContent: mostrarTexto ? "flex-start" : "center",
        gap: 1.25,
        borderRadius: 1,
        px: mostrarTexto ? 1.25 : 0,
        fontSize: 14,
        fontWeight: 500,
        color: "text.secondary",
        transition: (tema) => tema.transitions.create(["background-color", "color"], { duration: 120 }),
        "&:hover": { bgcolor: "action.hover", color: "text.primary" },
        "&.active": {
          bgcolor: (tema) => alpha(tema.palette.primary.main, tema.palette.mode === "light" ? 0.1 : 0.16),
          color: "primary.main",
          fontWeight: 600,
        },
      }}
    >
      <Box component="span" sx={{ display: "flex", flexShrink: 0 }}>
        {icono}
      </Box>
      {mostrarTexto && (
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {etiqueta}
        </Box>
      )}
    </Box>
  );
}
