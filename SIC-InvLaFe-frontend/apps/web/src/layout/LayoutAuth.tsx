import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { Moon, Sun } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { petroleo } from "../config/tema";
import { useTema } from "../contextos/TemaContexto";
import { Marca } from "./Marca";

/**
 * Marco de las pantallas sin sesión (login y cambio de contraseña).
 *
 * En escritorio, el formulario a la izquierda y una franja de marca a la
 * derecha; por debajo de `lg` la franja desaparece y el formulario ocupa todo.
 */
export function LayoutAuth({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: string;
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
    <Stack
      direction={{ xs: "column", lg: "row" }}
      sx={{ minHeight: "100dvh", bgcolor: "background.paper" }}
    >
      <Stack sx={{ flex: 1, px: { xs: 2.5, sm: 5 }, py: { xs: 2.5, sm: 4 } }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Marca />
          <Tooltip title={etiquetaTema}>
            <IconButton onClick={alternar} aria-label={etiquetaTema} sx={{ width: 44, height: 44 }}>
              {tema === "claro" ? <Moon size={18} /> : <Sun size={18} />}
            </IconButton>
          </Tooltip>
        </Stack>

        <Stack
          component="main"
          sx={{ flex: 1, justifyContent: { xs: "flex-start", sm: "center" }, pt: { xs: 6, sm: 8 }, pb: { xs: 4, sm: 8 } }}
        >
          <Box sx={{ mx: "auto", width: "100%", maxWidth: 400 }}>
            <Typography variant="h1" sx={{ fontSize: { xs: 24, sm: 26 } }}>
              {titulo}
            </Typography>
            <Typography sx={{ mt: 1, fontSize: 15, lineHeight: 1.55, color: "text.secondary" }}>
              {descripcion}
            </Typography>

            <Box sx={{ mt: 4 }}>{children}</Box>
          </Box>
        </Stack>
      </Stack>

      <Stack
        aria-hidden
        sx={{
          display: { xs: "none", lg: "flex" },
          width: "44%",
          maxWidth: 640,
          justifyContent: "flex-end",
          p: 6,
          bgcolor: petroleo[900],
          color: "#fff",
          position: "relative",
          overflow: "hidden",
          // Trama de líneas finas, como el papel cuadriculado de un cuaderno
          // de despacho. Solo textura: no compite con el texto.
          backgroundImage: `linear-gradient(${petroleo[800]} 1px, transparent 1px), linear-gradient(90deg, ${petroleo[800]} 1px, transparent 1px)`,
          backgroundSize: "32px 32px",
          backgroundPosition: "-1px -1px",
        }}
      >
        <Box sx={{ position: "relative", maxWidth: 420 }}>
          <Typography sx={{ fontSize: 28, fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.01em" }}>
            Compras, despachos, cobros y cuadre de galones.
          </Typography>
          <Typography sx={{ mt: 2, fontSize: 15, lineHeight: 1.6, color: petroleo[100] }}>
            Cada lote de combustible, desde la factura del proveedor hasta el
            último abono del cliente.
          </Typography>
        </Box>
      </Stack>
    </Stack>
  );
}
