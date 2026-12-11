import { Box, Breadcrumbs, Link as MuiLink, Stack, Typography } from "@mui/material";
import { ChevronRight } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router";

/** Fija el `<title>` del documento mientras la pantalla está montada. */
export function useTituloDocumento(titulo: string) {
  useEffect(() => {
    const anterior = document.title;
    document.title = `${titulo} · Inversiones La Fe`;
    return () => {
      document.title = anterior;
    };
  }, [titulo]);
}

export function EncabezadoPagina({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}) {
  useTituloDocumento(titulo);

  return (
    <Stack
      direction={{ xs: "column", md: "row" }}
      sx={{
        alignItems: { xs: "stretch", md: "flex-end" },
        justifyContent: "space-between",
        gap: { xs: 2, md: 3 },
        mb: { xs: 2.5, md: 3 },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Breadcrumbs
          separator={<ChevronRight size={14} aria-hidden />}
          aria-label="Ruta de navegación"
          sx={{
            mb: 0.75,
            fontSize: 13,
            color: "text.secondary",
            // En el teléfono sobra (el menú ya dice dónde estás) y en la
            // pantalla de entrada repetiría «Pendientes › Pendientes».
            display: { xs: "none", sm: titulo === "Pendientes" ? "none" : "block" },
            "& .MuiBreadcrumbs-separator": { mx: 0.5 },
          }}
        >
          <MuiLink component={Link} to="/" underline="hover" color="inherit" sx={{ fontSize: 13 }}>
            Pendientes
          </MuiLink>
          <Typography aria-current="page" sx={{ fontSize: 13, color: "text.secondary" }}>
            {titulo}
          </Typography>
        </Breadcrumbs>
        <Typography variant="h1" sx={{ textWrap: "balance" }}>
          {titulo}
        </Typography>
        {descripcion && (
          <Typography sx={{ mt: 0.75, maxWidth: "68ch", fontSize: 14, lineHeight: 1.55, color: "text.secondary" }}>
            {descripcion}
          </Typography>
        )}
      </Box>
      {acciones && (
        <Stack
          direction="row"
          sx={{
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1,
            flexShrink: 0,
            // En el teléfono las acciones se reparten el ancho: son las que
            // más se tocan y no deben quedar como botones diminutos a un lado.
            "& > *": { flex: { xs: "1 1 auto", md: "0 0 auto" } },
          }}
        >
          {acciones}
        </Stack>
      )}
    </Stack>
  );
}
