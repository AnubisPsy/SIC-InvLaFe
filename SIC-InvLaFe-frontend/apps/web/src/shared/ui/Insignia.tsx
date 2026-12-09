import { Chip, alpha, type SxProps, type Theme } from "@mui/material";
import type { ReactNode } from "react";

export type ColorInsignia =
  | "primario"
  | "exito"
  | "error"
  | "advertencia"
  | "info"
  | "neutro";

/**
 * Fondo tenue y texto oscuro de la misma familia: el estado se distingue por
 * color, pero también se lee por su texto (contraste ≥ 4.5:1 en ambos modos).
 */
function tono(clave: "primary" | "success" | "error" | "warning" | "info") {
  return (tema: Theme) => {
    const color = tema.palette[clave];
    return tema.palette.mode === "light"
      ? { bgcolor: color[50], color: color[800], borderColor: color[100] }
      : { bgcolor: alpha(color.main, 0.14), color: color.main, borderColor: alpha(color.main, 0.24) };
  };
}

const TONOS: Record<ColorInsignia, (tema: Theme) => { bgcolor?: string; color?: string; borderColor?: string }> = {
  primario: tono("primary"),
  exito: tono("success"),
  error: tono("error"),
  advertencia: tono("warning"),
  info: tono("info"),
  neutro: (tema) => ({
    bgcolor: tema.palette.mode === "light" ? tema.palette.grey[100] : "rgba(255, 255, 255, 0.06)",
    color: tema.palette.text.secondary,
    borderColor: tema.superficie.borde,
  }),
};

export function Insignia({
  color = "neutro",
  icono,
  children,
  className,
  sx,
}: {
  color?: ColorInsignia;
  icono?: ReactNode;
  children: ReactNode;
  className?: string;
  sx?: SxProps<Theme>;
}) {
  return (
    <Chip
      className={className}
      size="small"
      icon={icono as React.ReactElement | undefined}
      label={children}
      sx={[
        {
          fontSize: 12,
          fontWeight: 500,
          height: 22,
          border: 1,
          borderRadius: "4px",
          "& .MuiChip-label": { px: 0.875 },
          "& .MuiChip-icon": { ml: 0.75, mr: -0.25, color: "inherit" },
        },
        TONOS[color],
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
