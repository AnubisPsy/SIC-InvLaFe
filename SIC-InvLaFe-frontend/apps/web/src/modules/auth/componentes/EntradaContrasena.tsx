import { Box, IconButton } from "@mui/material";
import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Entrada } from "../../../shared/ui";

/**
 * Campo de contraseña con el botón para mostrarla u ocultarla.
 *
 * Recibe lo mismo que `Entrada` (incluidas las props que pasa `Campo`), salvo
 * `type`, que controla el propio botón.
 */
export function EntradaContrasena(props: Omit<ComponentProps<typeof Entrada>, "type">) {
  const [visible, setVisible] = useState(false);
  const etiqueta = visible ? "Ocultar contraseña" : "Mostrar contraseña";

  return (
    <Box sx={{ position: "relative" }}>
      <Entrada {...props} type={visible ? "text" : "password"} sx={{ "& input": { pr: 6 } }} />
      <IconButton
        type="button"
        onClick={() => setVisible((valor) => !valor)}
        aria-label={etiqueta}
        sx={{
          position: "absolute",
          right: 4,
          top: "50%",
          transform: "translateY(-50%)",
          width: 40,
          height: 40,
          color: "text.secondary",
          "&:hover": { color: "text.primary" },
        }}
      >
        {visible ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
      </IconButton>
    </Box>
  );
}
