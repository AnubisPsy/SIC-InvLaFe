import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
  useMediaQuery,
  type DialogProps,
  type Theme,
} from "@mui/material";
import { X } from "lucide-react";
import { useCallback, useId, useState, type ReactNode } from "react";

export function useModal(inicial = false) {
  const [abierto, setAbierto] = useState(inicial);

  const abrir = useCallback(() => setAbierto(true), []);
  const cerrar = useCallback(() => setAbierto(false), []);

  return { abierto, abrir, cerrar };
}

export interface PropsModal {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  /** Botonera inferior; se separa del cuerpo para que quede fija bajo el scroll. */
  acciones?: ReactNode;
  ancho?: "sm" | "md" | "lg" | "xl";
}

const ANCHO_A_MUI: Record<NonNullable<PropsModal["ancho"]>, DialogProps["maxWidth"]> = {
  sm: "xs",
  md: "sm",
  lg: "md",
  xl: "lg",
};

export function Modal({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
  ancho = "md",
}: PropsModal) {
  // En el teléfono los formularios ocupan la pantalla: un diálogo flotante de
  // 90 % del ancho deja los campos estrechos y el teclado tapa los botones.
  const pantallaCompleta = useMediaQuery((tema: Theme) => tema.breakpoints.down("sm"));
  const idTitulo = useId();
  const idDescripcion = useId();

  return (
    <Dialog
      open={abierto}
      onClose={alCerrar}
      fullWidth
      fullScreen={pantallaCompleta}
      maxWidth={ANCHO_A_MUI[ancho]}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
    >
      <DialogTitle
        component="div"
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 2,
          px: { xs: 2, sm: 3 },
          pt: { xs: 1.5, sm: 2.5 },
          pb: 2,
        }}
      >
        <div>
          <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 17 }}>
            {titulo}
          </Typography>
          {descripcion && (
            <Typography id={idDescripcion} sx={{ mt: 0.5, fontSize: 14, lineHeight: 1.5, color: "text.secondary" }}>
              {descripcion}
            </Typography>
          )}
        </div>
        <IconButton aria-label="Cerrar" onClick={alCerrar} sx={{ mt: -0.5, mr: -1, width: 40, height: 40, flexShrink: 0 }}>
          <X size={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers className="custom-scrollbar" sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}>
        {children}
      </DialogContent>

      {acciones && (
        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.75,
            // En pantalla completa, margen extra para la barra de gestos del teléfono.
            pb: { xs: "max(14px, env(safe-area-inset-bottom))", sm: 1.75 },
          }}
        >
          <Stack
            direction={{ xs: "column-reverse", sm: "row" }}
            sx={{ gap: 1, width: { xs: "100%", sm: "auto" }, "& > *": { width: { xs: "100%", sm: "auto" } } }}
          >
            {acciones}
          </Stack>
        </DialogActions>
      )}
    </Dialog>
  );
}
