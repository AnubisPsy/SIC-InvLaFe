import { usePermisos } from "@invlafe/query";
import { alpha, Box, Button, Drawer, IconButton, Stack, Typography, type Theme } from "@mui/material";
import { Ellipsis, Settings2, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { useBarraPersonalizada } from "../app/barraPersonalizada";
import {
  agruparPorGrupo,
  CLAVE_INICIO,
  destinosDisponibles,
  NAVEGACION,
  resolverBarra,
} from "../app/navegacion";
import { ALTURA_BARRA_INFERIOR } from "./medidas";
import { PersonalizarBarra } from "./PersonalizarBarra";

/**
 * Navegación del teléfono: los cuatro accesos que elige cada usuario y, al
 * final y siempre, «Más», que abre el resto en una hoja que sube desde abajo.
 */
export function BarraInferior() {
  const { puedeVer } = usePermisos();
  const { pathname } = useLocation();
  const { guardada, guardar, restaurar } = useBarraPersonalizada();
  const [masAbierto, setMasAbierto] = useState(false);
  const [vista, setVista] = useState<"modulos" | "personalizar">("modulos");
  const [aviso, setAviso] = useState("");
  const botonPersonalizar = useRef<HTMLButtonElement>(null);
  const volverAlBoton = useRef(false);
  const idHoja = useId();

  // Solo lo que el rol puede ver: un módulo fijado cuyo permiso se perdió
  // desaparece de la barra y su hueco se rellena (ver `resolverBarra`).
  const visibles = NAVEGACION.filter((entrada) => puedeVer(entrada.modulo));
  const disponibles = destinosDisponibles(visibles);
  const fijas = resolverBarra(guardada, disponibles);
  const claveFijas = new Set<string>(fijas.map((destino) => destino.clave));
  const restoModulos = visibles.filter((entrada) => !claveFijas.has(entrada.modulo));
  const inicioEnMas = !claveFijas.has(CLAVE_INICIO);
  const enResto =
    restoModulos.some((entrada) => estaEnRuta(pathname, entrada.ruta)) || (inicioEnMas && pathname === "/");

  // Al navegar desde la hoja (o con el botón atrás) la hoja se cierra sola.
  useEffect(() => setMasAbierto(false), [pathname]);

  // Al volver de «Personalizar barra», el foco regresa al botón que la abrió.
  useEffect(() => {
    if (vista === "modulos" && volverAlBoton.current) {
      volverAlBoton.current = false;
      botonPersonalizar.current?.focus();
    }
  }, [vista]);

  function cerrarHoja() {
    setMasAbierto(false);
    setVista("modulos");
    setAviso("");
  }

  function volverDePersonalizar(mensaje = "") {
    volverAlBoton.current = true;
    setVista("modulos");
    setAviso(mensaje);
  }

  return (
    <>
      <Box
        component="nav"
        aria-label="Menú principal"
        sx={(tema) => ({
          position: "fixed",
          insetInline: 0,
          bottom: 0,
          zIndex: 40,
          display: { xs: "grid", md: "none" },
          gridTemplateColumns: `repeat(${fijas.length + 1}, minmax(0, 1fr))`,
          borderTop: 1,
          borderColor: "divider",
          bgcolor: tema.palette.mode === "light" ? "rgba(255, 255, 255, 0.96)" : "rgba(21, 32, 36, 0.96)",
          backdropFilter: "saturate(1.4) blur(8px)",
          // La barra de gestos del teléfono no debe tapar los botones.
          pb: "env(safe-area-inset-bottom)",
          px: 0.5,
        })}
      >
        {fijas.map((destino) => (
          <BotonBarra
            key={destino.clave}
            como="enlace"
            to={destino.ruta}
            exacta={destino.exacta}
            icono={destino.icono}
            etiqueta={destino.etiquetaCorta ?? destino.etiqueta}
          />
        ))}
        <BotonBarra
          como="boton"
          icono={Ellipsis}
          etiqueta="Más"
          activo={enResto}
          onClick={() => setMasAbierto(true)}
          aria-haspopup="dialog"
          aria-expanded={masAbierto}
          aria-controls={masAbierto ? idHoja : undefined}
        />
      </Box>

      <Drawer
        anchor="bottom"
        open={masAbierto}
        onClose={cerrarHoja}
        slotProps={{
          paper: {
            id: idHoja,
            role: "dialog",
            "aria-modal": true,
            "aria-label": vista === "personalizar" ? "Personalizar barra" : "Más módulos",
            sx: {
              display: "flex",
              flexDirection: "column",
              // Personalizar necesita la pantalla entera: dos listas y la botonera.
              ...(vista === "personalizar"
                ? { height: "100dvh", maxHeight: "100dvh", borderRadius: 0 }
                : {
                    maxHeight: "85dvh",
                    borderTopLeftRadius: 14,
                    borderTopRightRadius: 14,
                    pb: "env(safe-area-inset-bottom)",
                  }),
            },
          },
        }}
      >
        {/* Un solo aviso en voz alta para las dos vistas: no se desmonta al cambiar. */}
        <Box role="status" aria-live="polite" sx={visualmenteOculto}>
          {aviso}
        </Box>

        {vista === "personalizar" ? (
          <PersonalizarBarra
            disponibles={disponibles}
            actual={fijas}
            anunciar={setAviso}
            alVolver={() => volverDePersonalizar()}
            alRestaurar={restaurar}
            alGuardar={(destinos) => {
              guardar(destinos);
              volverDePersonalizar("Barra guardada.");
            }}
          />
        ) : (
          <>
            <Stack
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between", flexShrink: 0, px: 2, pt: 1.5, pb: 0.5 }}
            >
              <Typography variant="h2" component="h2">
                Más módulos
              </Typography>
              <IconButton aria-label="Cerrar" onClick={cerrarHoja} sx={{ width: 44, height: 44, mr: -1 }}>
                <X size={20} />
              </IconButton>
            </Stack>

            <Box className="custom-scrollbar" sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 1, pb: 1 }}>
              {inicioEnMas && (
                <Box sx={{ mt: 1 }}>
                  <FilaHoja
                    ruta={disponibles[0]!.ruta}
                    exacta
                    icono={disponibles[0]!.icono}
                    etiqueta={disponibles[0]!.etiqueta}
                    descripcion="Lo que está abierto hoy."
                  />
                </Box>
              )}
              {agruparPorGrupo(restoModulos).map((grupo) => (
                <Box key={grupo.clave} component="section" aria-label={grupo.etiqueta} sx={{ mt: 1.5 }}>
                  <Typography
                    component="h3"
                    sx={{ px: 1.5, pb: 0.5, fontSize: 12, fontWeight: 600, color: "text.secondary" }}
                  >
                    {grupo.etiqueta}
                  </Typography>
                  {grupo.entradas.map((entrada) => (
                    <FilaHoja
                      key={entrada.modulo}
                      ruta={entrada.ruta}
                      icono={entrada.icono}
                      etiqueta={entrada.etiqueta}
                      descripcion={entrada.descripcion}
                    />
                  ))}
                </Box>
              ))}
              {restoModulos.length === 0 && !inicioEnMas && (
                <Typography sx={{ px: 1.5, py: 2, fontSize: 14, lineHeight: 1.55, color: "text.secondary" }}>
                  Todos tus módulos ya están en la barra.
                </Typography>
              )}
            </Box>

            <Box sx={{ flexShrink: 0, borderTop: 1, borderColor: "divider", px: 2, py: 1.5 }}>
              <Button
                ref={botonPersonalizar}
                fullWidth
                variant="outlined"
                color="inherit"
                startIcon={<Settings2 size={18} />}
                onClick={() => {
                  setAviso("");
                  setVista("personalizar");
                }}
                sx={{ minHeight: 48, justifyContent: "center" }}
              >
                Personalizar barra
              </Button>
            </Box>
          </>
        )}
      </Drawer>
    </>
  );
}

const visualmenteOculto = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

function estaEnRuta(pathname: string, ruta: string) {
  return pathname === ruta || pathname.startsWith(`${ruta}/`);
}

const tintaActiva = (tema: Theme) =>
  alpha(tema.palette.primary.main, tema.palette.mode === "light" ? 0.12 : 0.18);

type PropsBotonBarra = {
  icono: LucideIcon;
  etiqueta: string;
} & (
  | { como: "enlace"; to: string; exacta?: boolean }
  | {
      como: "boton";
      activo: boolean;
      onClick: () => void;
      "aria-haspopup": "dialog";
      "aria-expanded": boolean;
      "aria-controls"?: string;
    }
);

function BotonBarra(props: PropsBotonBarra) {
  const { icono: Icono, etiqueta } = props;

  const contenido = (
    <>
      <Box
        component="span"
        className="pastilla"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 52,
          height: 28,
          borderRadius: 999,
          transition: (tema) => tema.transitions.create("background-color", { duration: 150 }),
        }}
      >
        <Icono size={20} aria-hidden />
      </Box>
      <Box
        component="span"
        sx={{
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontSize: 11.5,
          lineHeight: 1.2,
        }}
      >
        {etiqueta}
      </Box>
    </>
  );

  const estilos = {
    display: "flex",
    minWidth: 0,
    height: ALTURA_BARRA_INFERIOR,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 0.5,
    border: 0,
    bgcolor: "transparent",
    font: "inherit",
    fontWeight: 500,
    color: "text.secondary",
    textDecoration: "none",
    WebkitTapHighlightColor: "transparent",
    "&:active .pastilla": { bgcolor: "action.hover" },
    "&.active, &[data-activo='true']": {
      color: "primary.main",
      fontWeight: 600,
      "& .pastilla": { bgcolor: tintaActiva },
    },
  } as const;

  if (props.como === "enlace") {
    return (
      <Box component={NavLink} to={props.to} end={props.exacta} sx={estilos}>
        {contenido}
      </Box>
    );
  }

  return (
    <Box
      component="button"
      type="button"
      onClick={props.onClick}
      data-activo={props.activo}
      aria-haspopup={props["aria-haspopup"]}
      aria-expanded={props["aria-expanded"]}
      aria-controls={props["aria-controls"]}
      sx={estilos}
    >
      {contenido}
    </Box>
  );
}

function FilaHoja({
  ruta,
  exacta = false,
  icono: Icono,
  etiqueta,
  descripcion,
}: {
  ruta: string;
  exacta?: boolean;
  icono: LucideIcon;
  etiqueta: string;
  descripcion: string;
}) {
  return (
    <Box
      component={NavLink}
      to={ruta}
      end={exacta}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        minHeight: 56,
        px: 1.5,
        borderRadius: 1.5,
        color: "text.primary",
        textDecoration: "none",
        "&:active": { bgcolor: "action.hover" },
        "&.active": { bgcolor: tintaActiva, color: "primary.main" },
      }}
    >
      <Box component="span" sx={{ display: "flex", color: "inherit", opacity: 0.85 }}>
        <Icono size={20} aria-hidden />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35, color: "inherit" }}>
          {etiqueta}
        </Typography>
        <Typography noWrap sx={{ fontSize: 13, lineHeight: 1.4, color: "text.secondary" }}>
          {descripcion}
        </Typography>
      </Box>
    </Box>
  );
}
