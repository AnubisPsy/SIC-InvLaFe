import { Box } from "@mui/material";
import { Outlet } from "react-router";
import {
  ProveedorBarraLateral,
  useBarraLateral,
} from "../contextos/BarraLateralContexto";
import { BarraLateral } from "./BarraLateral";
import { ANCHO_COLAPSADA, ANCHO_EXPANDIDA } from "./medidas";
import { Cortina, Encabezado } from "./Encabezado";

function Contenido() {
  // Solo `expandida` mueve el contenido: al pasar el cursor sobre la barra
  // colapsada, esta se abre por encima sin empujar la tabla que se está leyendo.
  const { expandida } = useBarraLateral();

  return (
    <Box sx={{ minHeight: "100dvh", bgcolor: "background.default" }}>
      <Box
        component="a"
        href="#contenido"
        sx={{
          position: "fixed",
          left: 12,
          top: 12,
          zIndex: 100,
          px: 2,
          py: 1.25,
          borderRadius: 1,
          bgcolor: "primary.main",
          color: "primary.contrastText",
          fontSize: 14,
          fontWeight: 600,
          transform: "translateY(-200%)",
          "&:focus-visible": { transform: "none" },
        }}
      >
        Saltar al contenido
      </Box>

      <BarraLateral />
      <Cortina />

      <Box
        sx={{
          display: "flex",
          minHeight: "100dvh",
          flexDirection: "column",
          transition: (tema) => tema.transitions.create("margin-left", { duration: 180 }),
          // El margen solo existe en escritorio: en el teléfono la barra flota encima.
          ml: { xs: 0, lg: `${expandida ? ANCHO_EXPANDIDA : ANCHO_COLAPSADA}px` },
        }}
      >
        <Encabezado />
        <Box
          component="main"
          id="contenido"
          tabIndex={-1}
          sx={{
            mx: "auto",
            width: "100%",
            maxWidth: 1600,
            flex: 1,
            px: { xs: 2, sm: 3, xl: 4 },
            pt: { xs: 2.5, md: 3 },
            pb: { xs: 6, md: 5 },
            "&:focus": { outline: "none" },
          }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

export function LayoutApp() {
  return (
    <ProveedorBarraLateral>
      <Contenido />
    </ProveedorBarraLateral>
  );
}
