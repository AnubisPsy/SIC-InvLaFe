import { Link, type SxProps, type Theme } from "@mui/material";
import type { ReactNode } from "react";
import { Link as RouterLink } from "react-router";

/**
 * Enlace de texto entre las pantallas de acceso («¿Olvidaste tu contraseña?»,
 * «Volver a iniciar sesión»). Con alto mínimo para tocarlo bien en el celular.
 */
export function EnlaceAuth({
  a,
  estado,
  icono,
  children,
  sx,
}: {
  a: string;
  estado?: unknown;
  icono?: ReactNode;
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  return (
    <Link
      component={RouterLink}
      to={a}
      state={estado}
      underline="hover"
      sx={[
        {
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          minHeight: 36,
          fontSize: 14,
          fontWeight: 500,
          color: "primary.main",
          textUnderlineOffset: "3px",
          borderRadius: "4px",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {icono}
      {children}
    </Link>
  );
}
