import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { keyframes } from "@emotion/react";
import { Moon, Sun } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import logo from "../assets/logo-inversioneslafe-transparente.png";
import { petroleo } from "../config/tema";
import { useTema } from "../contextos/TemaContexto";

/** El disco del logo asienta desde un poco más pequeño: el único movimiento de la pantalla. */
const asentar = keyframes`
  from { transform: scale(0.94); opacity: 0.5; }
  to { transform: scale(1); opacity: 1; }
`;

/**
 * Marco de las pantallas sin sesión: login, recuperación y cambio de contraseña.
 *
 * - **Computadora (`lg`):** a la izquierda, el panel de marca con el logo en
 *   grande; a la derecha, el formulario.
 * - **Tablet y celular:** una franja de marca arriba con el logo montado sobre
 *   su borde, y el formulario debajo.
 *
 * El logo va sobre un disco blanco porque el nombre está en azul oscuro y
 * sobre el petróleo no se leería. Se usa la versión con fondo transparente:
 * el original tiene un blanco que no es puro y se marcaba como un cuadro.
 */
export function LayoutAuth({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: ReactNode;
  children: ReactNode;
}) {
  const { tema, alternar } = useTema();
  const etiquetaTema = tema === "claro" ? "Cambiar a modo oscuro" : "Cambiar a modo claro";

  useEffect(() => {
    const anterior = document.title;
    document.title = `${titulo} · Inversiones La Fe`;
    return () => {
      document.title = anterior;
    };
  }, [titulo]);

  return (
    <Box
      sx={{
        position: "relative",
        minHeight: "100dvh",
        display: "grid",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" },
        gridTemplateRows: { xs: "auto 1fr", lg: "1fr" },
        bgcolor: "background.paper",
      }}
    >
      <PanelMarca />

      <Tooltip title={etiquetaTema}>
        <IconButton
          onClick={alternar}
          aria-label={etiquetaTema}
          sx={{
            position: "absolute",
            top: { xs: 12, sm: 20 },
            right: { xs: 12, sm: 20 },
            width: 44,
            height: 44,
            zIndex: 1,
            color: { xs: petroleo[50], lg: "text.secondary" },
            "&:hover": { bgcolor: { xs: "rgba(255,255,255,0.1)", lg: "action.hover" } },
          }}
        >
          {tema === "claro" ? <Moon size={18} /> : <Sun size={18} />}
        </IconButton>
      </Tooltip>

      <Stack
        component="main"
        sx={{
          justifyContent: { xs: "flex-start", lg: "center" },
          px: { xs: 2.5, sm: 5 },
          // En celular deja sitio a la mitad del disco que cuelga de la franja.
          pt: { xs: "92px", sm: "128px", lg: 8 },
          pb: { xs: 5, lg: 8 },
        }}
      >
        <Box sx={{ mx: "auto", width: "100%", maxWidth: 400 }}>
          <Typography
            variant="h1"
            sx={{
              fontSize: { xs: 24, sm: 28 },
              textAlign: { xs: "center", lg: "left" },
              textWrap: "balance",
            }}
          >
            {titulo}
          </Typography>
          <Typography
            component="div"
            sx={{
              mt: 1,
              fontSize: 15,
              lineHeight: 1.55,
              color: "text.secondary",
              textAlign: { xs: "center", lg: "left" },
              textWrap: "pretty",
            }}
          >
            {descripcion}
          </Typography>

          <Box sx={{ mt: { xs: 3.5, sm: 4 } }}>{children}</Box>
        </Box>
      </Stack>
    </Box>
  );
}

function PanelMarca() {
  return (
    <Stack
      sx={{
        position: "relative",
        overflow: { xs: "visible", lg: "hidden" },
        alignItems: "center",
        justifyContent: { xs: "flex-end", lg: "center" },
        height: { xs: 148, sm: 248, lg: "auto" },
        px: { lg: 6 },
        color: "#fff",
        // Sin overflow oculto en celular (el disco cuelga del borde), así que
        // la trama va recortada en su propia capa.
        "&::before": {
          content: '""',
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          background: `linear-gradient(165deg, ${petroleo[800]} 0%, ${petroleo[900]} 55%, ${petroleo[950]} 100%)`,
        },
      }}
    >
      {/* Anillos concéntricos centrados en el logo, como ondas que salen del surtidor. */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          pointerEvents: "none",
          "&::before": {
            content: '""',
            position: "absolute",
            left: "50%",
            top: { xs: "100%", lg: "calc(50% - 82px)" },
            width: 1600,
            height: 1600,
            transform: "translate(-50%, -50%)",
            backgroundImage: `repeating-radial-gradient(circle at center, transparent 0 47px, rgba(255,255,255,0.07) 47px 48px)`,
            maskImage: "radial-gradient(circle at center, #000 15%, transparent 55%)",
          },
        }}
      />

      <Box
        sx={{
          position: "relative",
          // En celular el disco queda mitad dentro y mitad fuera de la franja.
          transform: { xs: "translateY(50%)", lg: "none" },
          mb: { lg: 5 },
        }}
      >
        <Box
          sx={{
            display: "grid",
            placeItems: "center",
            width: { xs: 136, sm: 196, lg: 300 },
            height: { xs: 136, sm: 196, lg: 300 },
            borderRadius: "50%",
            bgcolor: "#fff",
            boxShadow: {
              xs: "0 0 0 6px rgba(255,255,255,0.14), 0 12px 28px -10px rgba(4,29,35,0.45)",
              lg: "0 0 0 12px rgba(255,255,255,0.08), 0 32px 64px -20px rgba(0,0,0,0.55)",
            },
            animation: `${asentar} 700ms cubic-bezier(0.16, 1, 0.3, 1) both`,
          }}
        >
          <Box
            component="img"
            src={logo}
            alt="Inversiones La Fe"
            sx={{ width: "86%", height: "86%", objectFit: "contain" }}
          />
        </Box>
      </Box>

      <Box
        sx={{
          display: { xs: "none", lg: "block" },
          position: "relative",
          maxWidth: 440,
          textAlign: "center",
        }}
      >
        <Typography sx={{ fontSize: 26, fontWeight: 600, lineHeight: 1.25, letterSpacing: "-0.01em", textWrap: "balance" }}>
          Compras, despachos, cobros y cuadre de galones.
        </Typography>
        <Typography sx={{ mt: 1.5, fontSize: 15, lineHeight: 1.6, color: petroleo[100], textWrap: "pretty" }}>
          Cada lote de combustible, desde la factura del proveedor hasta el
          último abono del cliente.
        </Typography>
      </Box>
    </Stack>
  );
}
