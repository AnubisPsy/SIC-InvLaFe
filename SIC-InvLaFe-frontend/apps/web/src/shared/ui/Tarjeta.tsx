import { Box, Card, Stack, Typography, type SxProps, type Theme } from "@mui/material";
import type { ReactNode } from "react";

export function Tarjeta({
  titulo,
  descripcion,
  acciones,
  children,
  className,
  sx,
  sinRelleno = false,
}: {
  titulo?: string;
  descripcion?: string;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
  sx?: SxProps<Theme>;
  /** Para tarjetas que envuelven una tabla, que ya trae su propio borde. */
  sinRelleno?: boolean;
}) {
  return (
    <Card className={className} sx={[{ borderRadius: "8px" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {(titulo || acciones) && (
        <Stack
          direction="row"
          sx={{
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            borderBottom: 1,
            borderColor: "divider",
            px: { xs: 2, sm: 2.5 },
            py: 1.75,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            {titulo && (
              <Typography variant="h2" component="h2" sx={{ fontSize: 15 }}>
                {titulo}
              </Typography>
            )}
            {descripcion && (
              <Typography sx={{ mt: 0.25, fontSize: 13.5, lineHeight: 1.5, color: "text.secondary" }}>
                {descripcion}
              </Typography>
            )}
          </Box>
          {acciones && (
            <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1 }}>
              {acciones}
            </Stack>
          )}
        </Stack>
      )}
      <Box sx={sinRelleno ? undefined : { p: { xs: 2, sm: 2.5 } }}>{children}</Box>
    </Card>
  );
}

/**
 * Cifra de resumen: etiqueta, valor y nota opcional.
 *
 * El color va en la cifra y solo cuando dice algo (un saldo pendiente, un
 * descuadre); el icono es una pista discreta junto a la etiqueta.
 */
export function TarjetaMetrica({
  icono,
  etiqueta,
  valor,
  nota,
  secundario,
  tono = "neutro",
}: {
  icono: ReactNode;
  etiqueta: string;
  valor: string;
  nota?: ReactNode;
  /** Cifra aparte bajo el valor, p. ej. «Aceite: 40 gal» junto a los galones de combustible. */
  secundario?: ReactNode;
  tono?: "neutro" | "exito" | "advertencia" | "error";
}) {
  const colorValor = {
    neutro: "text.primary",
    exito: "success.main",
    advertencia: "warning.main",
    error: "error.main",
  } as const;

  return (
    <Stack
      sx={{
        minWidth: 0,
        gap: 0.5,
        borderRadius: "8px",
        border: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        px: { xs: 1.75, sm: 2 },
        py: { xs: 1.5, sm: 1.75 },
      }}
    >
      <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, color: "text.secondary", minWidth: 0 }}>
        <Box
          component="span"
          aria-hidden
          sx={{ display: "flex", flexShrink: 0, "& svg": { width: 15, height: 15 } }}
        >
          {icono}
        </Box>
        <Typography noWrap sx={{ fontSize: 13, fontWeight: 500, color: "inherit" }}>
          {etiqueta}
        </Typography>
      </Stack>
      <Typography
        className="cifras"
        sx={{
          fontSize: { xs: 20, sm: 22 },
          fontWeight: 600,
          lineHeight: 1.25,
          letterSpacing: "-0.01em",
          color: colorValor[tono],
          overflowWrap: "anywhere",
        }}
      >
        {valor}
      </Typography>
      {secundario && (
        <Typography className="cifras" sx={{ fontSize: 13, fontWeight: 500, color: "text.secondary" }}>
          {secundario}
        </Typography>
      )}
      {nota && (
        <Box
          sx={{
            fontSize: 12.5,
            lineHeight: 1.4,
            color: "text.secondary",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {nota}
        </Box>
      )}
    </Stack>
  );
}
