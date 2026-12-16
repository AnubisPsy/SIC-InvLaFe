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
import { MensajeError } from "./MensajeError";
import { X } from "lucide-react";
import { memo, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { erroresDeCampo } from "../utiles/errores";
import { Alerta } from "./Retroalimentacion";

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
  /**
   * Error de la última acción del diálogo (normalmente `mutacion.error`).
   *
   * Si trae errores por campo, el formulario ya los pinta junto a cada campo y
   * aquí solo se lleva el foco al primero. Si no, se muestra arriba, dentro
   * del diálogo —detrás no lo vería nadie— y recibe el foco para que el
   * lector de pantalla lo lea.
   */
  error?: unknown;
  /** Título del error general, p. ej. «No se pudo anular la venta». */
  tituloError?: string;
  /** Sustituye el texto del error general; `null` para no mostrarlo aquí. */
  mensajeError?: ReactNode | null;
  /**
   * Mientras se guarda, el diálogo no se cierra (ni con Esc, ni con la X, ni
   * pulsando fuera): cerrarlo a medias dejaría sin ver si salió bien o mal.
   */
  ocupado?: boolean;
}

const ANCHO_A_MUI: Record<NonNullable<PropsModal["ancho"]>, DialogProps["maxWidth"]> = {
  sm: "xs",
  md: "sm",
  lg: "md",
  xl: "lg",
};

/**
 * Mientras el diálogo se desvanece no se vuelve a pintar. Quien lo abre suele
 * vaciar lo seleccionado al cerrar, y sin esto se vería un instante otro
 * título («Nuevo…» en lugar de «Editar…») o el texto sin el nombre.
 */
const Contenido = memo(
  ({ children }: { abierto: boolean; children: ReactNode }) => <>{children}</>,
  (_, siguiente) => !siguiente.abierto,
);

export function Modal({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  children,
  acciones,
  ancho = "md",
  error,
  tituloError,
  mensajeError,
  ocupado = false,
}: PropsModal) {
  // En el teléfono los formularios ocupan la pantalla: un diálogo flotante de
  // 90 % del ancho deja los campos estrechos y el teclado tapa los botones.
  const pantallaCompleta = useMediaQuery((tema: Theme) => tema.breakpoints.down("sm"));
  const idTitulo = useId();
  const idDescripcion = useId();
  const contenido = useRef<HTMLDivElement>(null);
  const alerta = useRef<HTMLDivElement>(null);

  const campos = erroresDeCampo(error);
  const hayCampos = Object.keys(campos).length > 0;
  const textoError =
    mensajeError !== undefined ? mensajeError : error && !hayCampos ? <MensajeError error={error} /> : null;

  // Cada error nuevo lleva el foco a donde está el problema.
  useEffect(() => {
    if (!error) return;
    const marco = requestAnimationFrame(() => {
      const marcoContenido = contenido.current;
      // El control mismo: algunos campos marcan también su contenedor, que
      // recibiría el foco sin dejar escribir.
      const campo =
        marcoContenido?.querySelector<HTMLElement>(
          'input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"]',
        ) ?? marcoContenido?.querySelector<HTMLElement>('[aria-invalid="true"]');
      // Si el formulario pinta su propia alerta (`mensajeError={null}`), se
      // enfoca esa.
      const otraAlerta = marcoContenido?.querySelector<HTMLElement>('[role="alert"]');
      const destino = campo ?? alerta.current ?? otraAlerta;
      if (destino && !destino.matches("input, select, textarea, button, [tabindex]")) {
        destino.setAttribute("tabindex", "-1");
      }
      destino?.focus();
      destino?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(marco);
  }, [error]);

  const cerrar = () => {
    if (!ocupado) alCerrar();
  };

  return (
    <Dialog
      open={abierto}
      onClose={cerrar}
      fullWidth
      fullScreen={pantallaCompleta}
      maxWidth={ANCHO_A_MUI[ancho]}
      aria-labelledby={idTitulo}
      aria-describedby={descripcion ? idDescripcion : undefined}
    >
      <Contenido abierto={abierto}>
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
          <IconButton aria-label="Cerrar" onClick={cerrar} disabled={ocupado} sx={{ mt: -0.5, mr: -1, width: 40, height: 40, flexShrink: 0 }}>
            <X size={18} />
          </IconButton>
        </DialogTitle>

        <DialogContent
          ref={contenido}
          dividers
          className="custom-scrollbar"
          aria-busy={ocupado || undefined}
          sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}
        >
          {textoError && (
            <Alerta
              ref={alerta}
              tipo="error"
              titulo={tituloError}
              rol="alert"
              sx={{ mb: 2, "&:focus-visible": { outlineOffset: 2 } }}
            >
              {textoError}
            </Alerta>
          )}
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
      </Contenido>
    </Dialog>
  );
}
