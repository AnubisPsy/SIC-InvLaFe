import { iniciales } from "@invlafe/core";
import { useCerrarSesion, useSesion } from "@invlafe/query";
import {
  Avatar,
  Box,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { ChevronDown, LogOut, Menu as MenuIcon, Moon, PanelLeft, Sun } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { limpiarActividad } from "../modules/auth/utiles/inactividad";
import { useBarraLateral } from "../contextos/BarraLateralContexto";
import { useTema } from "../contextos/TemaContexto";
import { Marca } from "./Marca";

export function Encabezado() {
  const { abiertaMovil, expandida, alternar, alternarMovil } = useBarraLateral();
  const { tema, alternar: alternarTema } = useTema();
  const etiquetaTema = tema === "claro" ? "Cambiar a modo oscuro" : "Cambiar a modo claro";

  return (
    <Stack
      component="header"
      direction="row"
      sx={(t) => ({
        alignItems: "center",
        gap: 1,
        position: "sticky",
        top: 0,
        zIndex: 40,
        height: 60,
        width: "100%",
        borderBottom: 1,
        borderColor: "divider",
        // Ligeramente traslúcido: al desplazar, las filas se intuyen debajo
        // sin competir con el encabezado.
        bgcolor: t.palette.mode === "light" ? "rgba(255, 255, 255, 0.92)" : "rgba(21, 32, 36, 0.92)",
        backdropFilter: "saturate(1.4) blur(8px)",
        px: { xs: 1.5, sm: 3 },
      })}
    >
      <IconButton
        onClick={alternarMovil}
        aria-label={abiertaMovil ? "Cerrar menú" : "Abrir menú"}
        aria-expanded={abiertaMovil}
        sx={{ display: { lg: "none" }, width: 44, height: 44 }}
      >
        <MenuIcon size={20} />
      </IconButton>

      <Box sx={{ display: { xs: "flex", lg: "none" } }}>
        <Marca soloIsotipo />
      </Box>

      <Tooltip title={expandida ? "Contraer menú" : "Expandir menú"}>
        <IconButton
          onClick={alternar}
          aria-label={expandida ? "Contraer menú" : "Expandir menú"}
          aria-expanded={expandida}
          sx={{ display: { xs: "none", lg: "flex" }, width: 36, height: 36 }}
        >
          <PanelLeft size={18} />
        </IconButton>
      </Tooltip>

      <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, ml: "auto" }}>
        <Tooltip title={etiquetaTema}>
          <IconButton onClick={alternarTema} aria-label={etiquetaTema} sx={{ width: 40, height: 40 }}>
            {tema === "claro" ? <Moon size={18} /> : <Sun size={18} />}
          </IconButton>
        </Tooltip>

        <Divider orientation="vertical" flexItem sx={{ my: 1.5, mx: 0.5 }} />

        <MenuUsuario />
      </Stack>
    </Stack>
  );
}

function MenuUsuario() {
  const { data: sesion } = useSesion();
  const cerrarSesion = useCerrarSesion();
  const navegar = useNavigate();
  const [anclaje, setAnclaje] = useState<HTMLElement | null>(null);

  const nombre = sesion?.usuario?.nombre ?? sesion?.auth.correo ?? "Usuario";
  const rol = sesion?.usuario?.rol?.nombre;

  return (
    <>
      <Stack
        component="button"
        type="button"
        direction="row"
        onClick={(evento: React.MouseEvent<HTMLButtonElement>) => setAnclaje(evento.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={Boolean(anclaje)}
        aria-label={`Cuenta de ${nombre}`}
        sx={{
          alignItems: "center",
          gap: 1,
          minHeight: 44,
          border: 0,
          bgcolor: "transparent",
          color: "text.primary",
          borderRadius: 1,
          py: 0.5,
          pl: 0.5,
          pr: { xs: 0.5, sm: 1 },
          font: "inherit",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <Avatar
          sx={(t) => ({
            width: 32,
            height: 32,
            fontSize: 13,
            fontWeight: 600,
            bgcolor: t.palette.mode === "light" ? t.palette.primary[50] : "rgba(111, 171, 185, 0.16)",
            color: t.palette.mode === "light" ? t.palette.primary[800] : t.palette.primary.main,
          })}
        >
          {iniciales(nombre)}
        </Avatar>
        <Box sx={{ display: { xs: "none", sm: "block" }, textAlign: "left" }}>
          <Typography noWrap sx={{ maxWidth: 180, fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>
            {nombre}
          </Typography>
          {rol && (
            <Typography noWrap sx={{ maxWidth: 180, fontSize: 12, color: "text.secondary", lineHeight: 1.3 }}>
              {rol}
            </Typography>
          )}
        </Box>
        <Box component="span" sx={{ display: { xs: "none", sm: "flex" }, color: "text.secondary" }}>
          <ChevronDown size={16} aria-hidden />
        </Box>
      </Stack>

      <Menu
        anchorEl={anclaje}
        open={Boolean(anclaje)}
        onClose={() => setAnclaje(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 248 } } }}
      >
        <Box sx={{ px: 1.5, py: 1.25 }}>
          <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
            {nombre}
          </Typography>
          <Typography noWrap sx={{ fontSize: 13, color: "text.secondary" }}>
            {sesion?.auth.correo}
          </Typography>
          {rol && (
            <Typography noWrap sx={{ mt: 0.5, fontSize: 12, color: "text.secondary" }}>
              Rol: {rol}
            </Typography>
          )}
        </Box>
        <Divider sx={{ my: 0.5 }} />
        <MenuItem
          disabled={cerrarSesion.isPending}
          onClick={() => {
            // Sin esto, la marca de actividad sobreviviría al cierre y quien
            // volviera a entrar una hora después caducaría al instante.
            limpiarActividad();
            cerrarSesion.mutate(undefined, {
              onSuccess: () => navegar("/iniciar-sesion", { replace: true }),
            });
          }}
        >
          <ListItemIcon>
            <LogOut size={16} />
          </ListItemIcon>
          Cerrar sesión
        </MenuItem>
      </Menu>
    </>
  );
}

/** Capa oscura tras la barra lateral en el teléfono. */
export function Cortina() {
  const { abiertaMovil, cerrarMovil } = useBarraLateral();
  if (!abiertaMovil) return null;

  return (
    <Box
      aria-hidden
      onClick={cerrarMovil}
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: 45,
        bgcolor: "rgba(12, 18, 21, 0.45)",
        display: { lg: "none" },
      }}
    />
  );
}
