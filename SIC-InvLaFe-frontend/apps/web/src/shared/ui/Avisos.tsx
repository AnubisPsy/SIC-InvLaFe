import { Box, IconButton, Stack, Typography } from "@mui/material";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** Cuánto se queda a la vista un aviso de éxito. Los de error no se van solos. */
const DURACION_EXITO_MS = 4000;

type TipoAviso = "exito" | "error";

interface Aviso {
  id: number;
  tipo: TipoAviso;
  mensaje: string;
}

interface ContextoAvisos {
  /** Confirmación breve de que algo se guardó. Se cierra sola. */
  exito: (mensaje: string) => void;
  /** Fallo de una acción que no tiene un diálogo ni un formulario donde mostrarlo. Se queda hasta cerrarlo. */
  error: (mensaje: string) => void;
  /** Lee un texto al lector de pantalla sin mostrar nada (p. ej. «12 ventas»). */
  anunciar: (mensaje: string) => void;
}

const Contexto = createContext<ContextoAvisos | null>(null);

const OCULTO_A_LA_VISTA = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

/**
 * Avisos flotantes y la región `aria-live` de toda la app.
 *
 * Una sola región para anuncios: si cada componente montara la suya, los
 * lectores de pantalla no siempre anuncian una región que acaba de aparecer,
 * y varias a la vez se pisan.
 */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [anuncio, setAnuncio] = useState("");
  const siguiente = useRef(0);

  const quitar = useCallback((id: number) => setAvisos((actuales) => actuales.filter((aviso) => aviso.id !== id)), []);

  const agregar = useCallback((tipo: TipoAviso, mensaje: string) => {
    const id = ++siguiente.current;
    // El mismo error dos veces seguidas no se apila: se sustituye.
    setAvisos((actuales) => [...actuales.filter((aviso) => aviso.mensaje !== mensaje), { id, tipo, mensaje }].slice(-3));
  }, []);

  const anunciar = useCallback((mensaje: string) => {
    // Vaciar antes de escribir: un texto idéntico al anterior no se volvería a leer.
    setAnuncio("");
    requestAnimationFrame(() => setAnuncio(mensaje));
  }, []);

  const valor = useMemo<ContextoAvisos>(
    () => ({
      exito: (mensaje) => agregar("exito", mensaje),
      error: (mensaje) => agregar("error", mensaje),
      anunciar,
    }),
    [agregar, anunciar],
  );

  return (
    <Contexto.Provider value={valor}>
      {children}

      <Box role="status" aria-live="polite" aria-atomic="true" sx={OCULTO_A_LA_VISTA}>
        {anuncio}
      </Box>

      <Stack
        component="section"
        aria-label="Avisos"
        sx={{
          position: "fixed",
          zIndex: (tema) => tema.zIndex.snackbar,
          gap: 1,
          // Abajo, centrado en el teléfono (sobre la barra de gestos); abajo a la
          // derecha en escritorio, lejos de los botones principales.
          left: { xs: 12, sm: "auto" },
          right: { xs: 12, sm: 24 },
          bottom: { xs: "max(12px, env(safe-area-inset-bottom))", sm: 24 },
          width: { sm: 380 },
          pointerEvents: "none",
        }}
      >
        {avisos.map((aviso) => (
          <TarjetaAviso key={aviso.id} aviso={aviso} alCerrar={() => quitar(aviso.id)} />
        ))}
      </Stack>
    </Contexto.Provider>
  );
}

function TarjetaAviso({ aviso, alCerrar }: { aviso: Aviso; alCerrar: () => void }) {
  const esError = aviso.tipo === "error";

  // Evento de efecto: si el temporizador dependiera de `alCerrar`, que cambia
  // en cada render, cada aviso nuevo reiniciaría la cuenta de los anteriores.
  const cerrar = useEffectEvent(alCerrar);

  useEffect(() => {
    if (esError) return;
    const temporizador = setTimeout(() => cerrar(), DURACION_EXITO_MS);
    return () => clearTimeout(temporizador);
  }, [esError]);

  return (
    <Stack
      direction="row"
      // El error interrumpe; el éxito espera su turno.
      role={esError ? "alert" : "status"}
      sx={(tema) => ({
        pointerEvents: "auto",
        alignItems: "flex-start",
        gap: 1.25,
        pl: 1.75,
        pr: 0.75,
        py: 1,
        borderRadius: "8px",
        border: `1px solid ${tema.superficie.borde}`,
        bgcolor: "background.paper",
        boxShadow: tema.superficie.sombra,
        "@keyframes entrarAviso": {
          from: { opacity: 0, transform: "translateY(6px)" },
          to: { opacity: 1, transform: "none" },
        },
        animation: "entrarAviso 180ms cubic-bezier(0.2, 0, 0, 1)",
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      })}
    >
      <Box
        aria-hidden
        sx={{ display: "flex", mt: "9px", flexShrink: 0, color: esError ? "error.main" : "success.main" }}
      >
        {esError ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
      </Box>
      <Typography sx={{ flex: 1, py: "8px", fontSize: 14, lineHeight: 1.5, textWrap: "pretty" }}>
        {aviso.mensaje}
      </Typography>
      <IconButton aria-label="Cerrar aviso" onClick={alCerrar} sx={{ width: 36, height: 36, flexShrink: 0 }}>
        <X size={16} />
      </IconButton>
    </Stack>
  );
}

export function useAvisos(): ContextoAvisos {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error("useAvisos necesita <ProveedorAvisos> más arriba.");
  return contexto;
}
