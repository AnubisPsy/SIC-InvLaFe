import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import { X } from "lucide-react";
import { useId, type ReactNode } from "react";

export interface PropsPanelLateral {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  /** Botonera inferior, fija bajo el scroll del cuerpo. */
  acciones?: ReactNode;
  /** md ≈ 480 px, lg ≈ 640 px, xl ≈ 820 px. En el teléfono siempre ocupa la pantalla. */
  ancho?: "md" | "lg" | "xl";
}

const ANCHOS: Record<NonNullable<PropsPanelLateral["ancho"]>, number> = {
  md: 480,
  lg: 640,
  xl: 820,
};

/**
 * Formularios largos (nueva compra, registrar carga, cotización).
 *
 * Mismas props que `Modal`, para cambiar uno por otro sin tocar el formulario.
 * Entra desde la derecha y deja ver a su izquierda la pantalla de la que se
 * partió; en el teléfono ocupa la pantalla entera, porque un diálogo flotante
 * deja los campos estrechos y el teclado tapa los botones.
 */
export function PanelLateral({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
  ancho = "lg",
}: PropsPanelLateral) {
  const idTitulo = useId();
  const idDescripcion = useId();

  return (
    <Drawer
      anchor="right"
      open={abierto}
      onClose={alCerrar}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-modal": true,
          "aria-labelledby": idTitulo,
          "aria-describedby": descripcion ? idDescripcion : undefined,
          sx: (tema) => ({
            width: { xs: "100%", sm: `min(${ANCHOS[ancho]}px, 100% - 48px)` },
            display: "flex",
            flexDirection: "column",
            bgcolor: "background.paper",
            borderLeft: { xs: 0, sm: `1px solid ${tema.superficie.borde}` },
            boxShadow:
              tema.palette.mode === "light"
                ? "-16px 0 40px -16px rgba(12, 18, 21, 0.22)"
                : "-16px 0 40px -16px rgba(0, 0, 0, 0.7)",
          }),
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 2,
          flexShrink: 0,
          borderBottom: 1,
          borderColor: "divider",
          px: { xs: 2, sm: 3 },
          // La zona del notch en pantalla completa.
          pt: { xs: "max(12px, env(safe-area-inset-top))", sm: 2.5 },
          pb: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 17, textWrap: "balance" }}>
            {titulo}
          </Typography>
          {descripcion && (
            <Typography
              id={idDescripcion}
              sx={{ mt: 0.5, maxWidth: "60ch", fontSize: 14, lineHeight: 1.5, color: "text.secondary" }}
            >
              {descripcion}
            </Typography>
          )}
        </Box>
        <IconButton
          aria-label="Cerrar"
          onClick={alCerrar}
          sx={{ mt: -0.5, mr: -1, width: 40, height: 40, flexShrink: 0 }}
        >
          <X size={18} />
        </IconButton>
      </Stack>

      <Box
        className="custom-scrollbar"
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: { xs: 2, sm: 3 }, py: 2.5 }}
      >
        {children}
      </Box>

      {acciones && (
        <Stack
          direction={{ xs: "column-reverse", sm: "row" }}
          sx={{
            flexShrink: 0,
            justifyContent: "flex-end",
            gap: 1,
            borderTop: 1,
            borderColor: "divider",
            px: { xs: 2, sm: 3 },
            pt: 1.75,
            // Margen extra para la barra de gestos del teléfono.
            pb: { xs: "max(14px, env(safe-area-inset-bottom))", sm: 1.75 },
            "& > *": { width: { xs: "100%", sm: "auto" } },
          }}
        >
          {acciones}
        </Stack>
      )}
    </Drawer>
  );
}
