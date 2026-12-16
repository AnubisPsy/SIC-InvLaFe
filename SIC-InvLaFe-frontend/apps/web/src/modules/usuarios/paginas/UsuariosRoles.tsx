import { Box, Stack } from "@mui/material";
import { ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { EncabezadoPagina } from "../../../shared/ui";
import { PanelRoles } from "../componentes/PanelRoles";
import { PanelUsuarios } from "../componentes/PanelUsuarios";

type Pestana = "usuarios" | "roles";

const PESTANAS = [
  { clave: "usuarios" as const, etiqueta: "Usuarios", icono: Users },
  { clave: "roles" as const, etiqueta: "Roles y permisos", icono: ShieldCheck },
];

export function UsuariosRoles() {
  const [pestana, setPestana] = useState<Pestana>("usuarios");

  return (
    <>
      <EncabezadoPagina
        titulo="Usuarios y roles"
        descripcion="Da de alta usuarios, crea roles y define qué puede hacer cada rol en cada módulo."
      />

      <Stack
        direction="row"
        role="tablist"
        aria-label="Secciones de administración"
        sx={{ mb: 3, gap: 1, borderBottom: 1, borderColor: "divider" }}
      >
        {PESTANAS.map(({ clave, etiqueta, icono: Icono }) => (
          <Box
            component="button"
            key={clave}
            type="button"
            role="tab"
            aria-selected={pestana === clave}
            onClick={() => setPestana(clave)}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flex: { xs: 1, sm: "0 0 auto" },
              gap: 1,
              minHeight: 44,
              px: 1.5,
              mb: "-1px",
              border: 0,
              borderBottom: 2,
              borderColor: pestana === clave ? "primary.main" : "transparent",
              bgcolor: "transparent",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 14,
              fontWeight: 500,
              color: pestana === clave ? "primary.main" : "text.secondary",
              "&:hover": { color: "primary.main" },
            }}
          >
            <Icono size={16} aria-hidden />
            {etiqueta}
          </Box>
        ))}
      </Stack>

      {pestana === "usuarios" ? <PanelUsuarios /> : <PanelRoles />}
    </>
  );
}
