import { usePermisos } from "@invlafe/query";
import { alpha, Box, Stack, Typography } from "@mui/material";
import { useEffect, useRef } from "react";
import { NavLink } from "react-router";
import { NAVEGACION, RUTA_INICIO } from "../app/navegacion";
import { useBarraLateral } from "../contextos/BarraLateralContexto";
import { Marca } from "./Marca";
import { ANCHO_COLAPSADA, ANCHO_EXPANDIDA } from "./medidas";


export function BarraLateral() {
  const { expandida, abiertaMovil, sobrevolada, setSobrevolada, cerrarMovil } =
    useBarraLateral();
  const { puedeVer } = usePermisos();
  const navegacion = useRef<HTMLElement>(null);

  // El menú solo lista lo que el rol puede ver: esconder la entrada evita que
  // el usuario navegue a una pantalla que el backend le va a negar.
  const visibles = NAVEGACION.filter((entrada) => puedeVer(entrada.modulo));
  const mostrarTexto = expandida || sobrevolada || abiertaMovil;

  // En el teléfono el menú se abre encima del contenido: el foco entra en él
  // y Escape lo cierra, como cualquier otro panel superpuesto.
  useEffect(() => {
    if (!abiertaMovil) return;
    navegacion.current?.querySelector<HTMLElement>("a")?.focus();
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") cerrarMovil();
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [abiertaMovil, cerrarMovil]);

  return (
    <Box
      component="aside"
      aria-label="Menú principal"
      onMouseEnter={() => !expandida && setSobrevolada(true)}
      onMouseLeave={() => setSobrevolada(false)}
      sx={(tema) => ({
        position: "fixed",
        left: 0,
        top: 0,
        zIndex: 50,
        display: "flex",
        height: "100dvh",
        flexDirection: "column",
        borderRight: 1,
        borderColor: "divider",
        bgcolor: tema.superficie.lateral,
        width: mostrarTexto ? ANCHO_EXPANDIDA : ANCHO_COLAPSADA,
        boxShadow: sobrevolada && !expandida ? "8px 0 24px -12px rgba(12, 18, 21, 0.25)" : "none",
        transition: tema.transitions.create(["width", "transform", "visibility", "box-shadow"], {
          duration: 180,
        }),
        transform: { xs: abiertaMovil ? "translateX(0)" : "translateX(-100%)", lg: "translateX(0)" },
        // Fuera de la pantalla también debe quedar fuera del recorrido con Tab.
        visibility: { xs: abiertaMovil ? "visible" : "hidden", lg: "visible" },
      })}
    >
      <Box
        sx={{
          display: "flex",
          height: 60,
          flexShrink: 0,
          alignItems: "center",
          px: mostrarTexto ? 2 : 0,
          justifyContent: mostrarTexto ? "flex-start" : "center",
        }}
      >
        <NavLink to="/" onClick={cerrarMovil} aria-label="Ir al inicio">
          <Marca soloIsotipo={!mostrarTexto} />
        </NavLink>
      </Box>

      <Stack
        component="nav"
        ref={navegacion}
        aria-label="Módulos"
        className="no-scrollbar"
        sx={{ flex: 1, gap: 0.25, overflowY: "auto", px: mostrarTexto ? 1.5 : 1, pt: 1.5, pb: 3 }}
      >
        <EnlaceMenu
          to={RUTA_INICIO.ruta}
          icono={<RUTA_INICIO.icono size={18} aria-hidden />}
          etiqueta={RUTA_INICIO.etiqueta}
          mostrarTexto={mostrarTexto}
          alNavegar={cerrarMovil}
          exacta
        />

        {visibles.length > 0 && (
          <Box sx={{ my: 1.25, mx: 1, borderTop: 1, borderColor: "divider" }} role="presentation" />
        )}

        {visibles.map((entrada) => (
          <EnlaceMenu
            key={entrada.modulo}
            to={entrada.ruta}
            icono={<entrada.icono size={18} aria-hidden />}
            etiqueta={entrada.etiqueta}
            mostrarTexto={mostrarTexto}
            alNavegar={cerrarMovil}
          />
        ))}

        {visibles.length === 0 && mostrarTexto && (
          <Typography sx={{ px: 1.5, py: 2, fontSize: 13, lineHeight: 1.6, color: "text.secondary" }}>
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
  alNavegar,
  exacta = false,
}: {
  to: string;
  icono: React.ReactNode;
  etiqueta: string;
  mostrarTexto: boolean;
  alNavegar: () => void;
  exacta?: boolean;
}) {
  return (
    <Box
      component={NavLink}
      to={to}
      end={exacta}
      onClick={alNavegar}
      // Colapsada solo queda el icono: el nombre sigue disponible para el
      // lector de pantalla y como globo al pasar el cursor.
      aria-label={mostrarTexto ? undefined : etiqueta}
      title={mostrarTexto ? undefined : etiqueta}
      sx={{
        display: "flex",
        width: "100%",
        minHeight: { xs: 44, lg: 38 },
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
