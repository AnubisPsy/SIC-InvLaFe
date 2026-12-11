import { alpha, createTheme, type PaletteMode, type ThemeOptions } from "@mui/material";

/**
 * Sistema visual de SIC.
 *
 * Neutros fríos con un solo acento, azul petróleo. El color se reserva para lo
 * que tiene que llamar la atención: la acción principal, lo seleccionado y los
 * estados (saldado, pendiente, descuadrado). Todo lo demás es tinta y borde.
 *
 * Cada color trae la escala completa (`25`…`950`) además de `main`, para poder
 * escribir `sx={{ bgcolor: "error.50" }}`. `main` está elegido para que sirva
 * también como color de texto sobre fondo claro (contraste ≥ 4.5:1); los
 * tonos 400–500 de las escalas de estado son para iconos y rellenos, no para
 * texto pequeño.
 */
export const petroleo = {
  25: "#f3f8f9",
  50: "#e7f1f3",
  100: "#cfe3e8",
  200: "#a3cad3",
  300: "#6fabb9",
  400: "#3f8b9c",
  500: "#1b6f81",
  600: "#0e5a6b",
  700: "#0b4957",
  800: "#093b46",
  900: "#072e37",
  950: "#041d23",
} as const;

/** Neutros con un punto de petróleo, para que el gris no se vea sucio junto al acento. */
export const neutro = {
  25: "#fbfcfc",
  50: "#f5f7f8",
  100: "#edf1f2",
  200: "#dfe5e7",
  300: "#c7d0d3",
  400: "#93a0a5",
  500: "#66747a",
  600: "#4b585e",
  700: "#364349",
  800: "#222d32",
  900: "#151d21",
  950: "#0c1215",
} as const;

const exito = {
  25: "#f4fbf6",
  50: "#e8f6ed",
  100: "#cdebd7",
  200: "#9fd8b3",
  300: "#66bf88",
  400: "#35a262",
  500: "#1d8a4c",
  600: "#17763f",
  700: "#146236",
  800: "#124f2d",
  900: "#0f3f25",
  950: "#082716",
} as const;

const error = {
  25: "#fffafa",
  50: "#fdf1f0",
  100: "#fbe0dd",
  200: "#f6bfb9",
  300: "#ee948a",
  400: "#e2665a",
  500: "#cc3f31",
  600: "#b42f22",
  700: "#95261c",
  800: "#7a2119",
  900: "#641e17",
  950: "#3d0f0b",
} as const;

const advertencia = {
  25: "#fffbf3",
  50: "#fef5e4",
  100: "#fde8c0",
  200: "#fad08a",
  300: "#f5b04e",
  400: "#e98f20",
  500: "#cc730c",
  600: "#a85a08",
  700: "#88470a",
  800: "#6f3a0d",
  900: "#5c310e",
  950: "#351904",
} as const;

const info = {
  25: "#f4f9fd",
  50: "#e8f2fb",
  100: "#cfe3f6",
  200: "#a2c9ee",
  300: "#6ea8e1",
  400: "#3f86cf",
  500: "#2569b4",
  600: "#1d5596",
  700: "#19467a",
  800: "#173b64",
  900: "#153252",
  950: "#0c1e33",
} as const;

export const FUENTE =
  '"IBM Plex Sans Variable", "IBM Plex Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

/** Sombra única para lo que flota (menús, calendario, diálogos). */
const sombraFlotante = (claro: boolean) =>
  claro
    ? "0 1px 2px rgba(12, 18, 21, 0.06), 0 8px 24px -6px rgba(12, 18, 21, 0.14)"
    : "0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 28px -6px rgba(0, 0, 0, 0.55)";

export function construirTema(modo: PaletteMode) {
  const claro = modo === "light";

  const superficie = {
    /** Fondo de la zona de trabajo. */
    fondo: claro ? neutro[50] : "#0f1619",
    /** Tarjetas, tablas, diálogos. */
    papel: claro ? "#ffffff" : "#152024",
    /** Segunda capa neutra: barra lateral y cabeceras de tabla. */
    lateral: claro ? "#eef2f3" : "#0b1114",
    borde: claro ? neutro[200] : "rgba(255, 255, 255, 0.09)",
    bordeSuave: claro ? neutro[100] : "rgba(255, 255, 255, 0.06)",
    // Contraste ≥ 3:1 con el fondo: el borde es lo que dice «aquí se escribe».
    bordeCampo: claro ? "#808d93" : "#64737a",
    /** Sombra de lo que flota sobre la página (menús, diálogos, avisos). */
    sombra: sombraFlotante(claro),
  };

  // En modo oscuro el acento y los estados suben de tono: el 600 de petróleo
  // sobre casi negro no se distingue del fondo.
  const acento = claro
    ? { light: petroleo[400], main: petroleo[600], dark: petroleo[700], contrastText: "#ffffff" }
    : { light: petroleo[200], main: petroleo[300], dark: petroleo[400], contrastText: petroleo[950] };

  const estado = <E extends Record<number, string>>(escala: E, claroMain: string, oscuroMain: string) => ({
    ...escala,
    light: claro ? escala[300 as keyof E] : escala[200 as keyof E],
    main: claro ? claroMain : oscuroMain,
    dark: claro ? escala[800 as keyof E] : escala[400 as keyof E],
    contrastText: claro ? "#ffffff" : neutro[950],
  });

  const anilloFoco = {
    outline: `2px solid ${acento.main}`,
    outlineOffset: 2,
  };

  const opciones: ThemeOptions = {
    palette: {
      mode: modo,
      primary: { ...petroleo, ...acento },
      success: estado(exito, exito[600], exito[300]),
      error: estado(error, error[600], error[300]),
      warning: estado(advertencia, advertencia[600], advertencia[300]),
      info: estado(info, info[600], info[300]),
      grey: neutro,
      background: { default: superficie.fondo, paper: superficie.papel },
      text: {
        primary: claro ? neutro[900] : "#e9eef0",
        secondary: claro ? neutro[600] : "#a7b4b9",
        disabled: claro ? neutro[400] : "rgba(233, 238, 240, 0.38)",
      },
      divider: superficie.borde,
      action: {
        hover: claro ? alpha(neutro[900], 0.04) : "rgba(255, 255, 255, 0.06)",
        selected: claro ? alpha(petroleo[600], 0.08) : alpha(petroleo[300], 0.14),
      },
    },
    shape: { borderRadius: 6 },
    typography: {
      fontFamily: FUENTE,
      fontSize: 14,
      h1: { fontSize: "1.375rem", fontWeight: 600, lineHeight: 1.3, letterSpacing: "-0.01em" },
      h2: { fontSize: "1rem", fontWeight: 600, lineHeight: 1.4 },
      h3: { fontSize: "0.875rem", fontWeight: 600, lineHeight: 1.4 },
      body1: { fontSize: "0.875rem", lineHeight: 1.5 },
      body2: { fontSize: "0.8125rem", lineHeight: 1.5 },
      button: { textTransform: "none", fontWeight: 500, letterSpacing: 0 },
    },
    transitions: {
      duration: { shortest: 120, shorter: 150, short: 180, standard: 200, complex: 250 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ":root": {
            colorScheme: claro ? "light" : "dark",
            "--scrollbar-thumb": claro ? neutro[300] : "rgba(255, 255, 255, 0.18)",
          },
          body: {
            backgroundColor: superficie.fondo,
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
          },
          "::selection": {
            backgroundColor: claro ? petroleo[100] : alpha(petroleo[300], 0.35),
            color: "inherit",
          },
          // Un solo anillo de foco para toda la app, visible solo con teclado.
          ":focus-visible": anilloFoco,
          // Sin esto, cualquier <a>/<NavLink> sin pasar por MuiLink hereda el
          // azul y el subrayado por defecto del navegador.
          a: { color: "inherit", textDecoration: "none" },
          "@media (prefers-reduced-motion: reduce)": {
            "*, *::before, *::after": {
              animationDuration: "0.01ms !important",
              // Sin esto, una animación infinita de 0,01 ms parpadea sin parar.
              animationIterationCount: "1 !important",
              transitionDuration: "0.01ms !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiButtonBase: {
        // El efecto de onda de MUI no aporta nada en una herramienta de
        // oficina; el foco lo marca el anillo de arriba.
        defaultProps: { disableRipple: true },
        styleOverrides: { root: { "&.Mui-focusVisible": anilloFoco } },
      },
      MuiPaper: {
        styleOverrides: { root: { backgroundImage: "none" } },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { border: `1px solid ${superficie.borde}`, borderRadius: 8 },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 6,
            minHeight: 40,
            paddingInline: 16,
            whiteSpace: "nowrap",
            transition: theme.transitions.create(["background-color", "border-color", "color"], {
              duration: 150,
            }),
            [theme.breakpoints.down("sm")]: { minHeight: 44 },
          }),
          sizeSmall: ({ theme }) => ({
            minHeight: 32,
            paddingInline: 10,
            fontSize: "0.8125rem",
            [theme.breakpoints.down("sm")]: { minHeight: 40 },
          }),
          outlined: {
            borderColor: superficie.bordeCampo,
            backgroundColor: superficie.papel,
            "&:hover": { borderColor: claro ? neutro[600] : "#93a0a5" },
          },
          contained: {
            "&.MuiButton-colorPrimary:hover": { backgroundColor: claro ? petroleo[700] : petroleo[200] },
          },
          startIcon: { marginRight: 6 },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 6,
            color: theme.palette.text.secondary,
            "&:hover": { color: theme.palette.text.primary },
          }),
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 500, borderRadius: 4 } },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: 10, boxShadow: sombraFlotante(claro), border: `1px solid ${superficie.borde}` },
          paperFullScreen: { borderRadius: 0, border: 0 },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: {
            backgroundColor: claro ? "rgba(12, 18, 21, 0.45)" : "rgba(0, 0, 0, 0.6)",
            "&.MuiBackdrop-invisible": { backgroundColor: "transparent" },
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { border: `1px solid ${superficie.borde}`, boxShadow: sombraFlotante(claro), marginTop: 4 },
          list: { padding: 4 },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 4,
            minHeight: 36,
            fontSize: "0.875rem",
            [theme.breakpoints.down("sm")]: { minHeight: 44 },
          }),
        },
      },
      MuiListItemIcon: {
        styleOverrides: { root: { minWidth: 28, color: "inherit" } },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: superficie.bordeSuave },
          head: { borderColor: superficie.borde },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 6,
            backgroundColor: superficie.papel,
            fontSize: "0.875rem",
            "& .MuiOutlinedInput-notchedOutline": { borderColor: superficie.bordeCampo },
            "&:hover:not(.Mui-disabled, .Mui-error) .MuiOutlinedInput-notchedOutline": {
              borderColor: claro ? neutro[600] : "#93a0a5",
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: 2 },
            // En el teléfono, 16 px evita que Safari haga zoom al enfocar.
            [theme.breakpoints.down("sm")]: { fontSize: "1rem" },
          }),
          input: {
            "&::placeholder": { color: claro ? neutro[500] : "#8a989e", opacity: 1 },
          },
        },
      },
      MuiNativeSelect: {
        styleOverrides: {
          // La altura la fija el contorno (40 / 44 px); sin esto el relleno
          // vertical por defecto deja los selectores más altos que los campos.
          select: {
            height: "100%",
            boxSizing: "border-box",
            paddingTop: 0,
            paddingBottom: 0,
            display: "flex",
            alignItems: "center",
            "&:focus": { backgroundColor: "transparent" },
          },
        },
      },
      MuiFormHelperText: {
        styleOverrides: { root: { fontSize: "0.8125rem", marginInline: 0 } },
      },
      MuiCheckbox: {
        styleOverrides: { root: { padding: 8 } },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 6, fontSize: "0.875rem", alignItems: "flex-start" },
          icon: { paddingTop: 9, opacity: 1 },
          message: { paddingTop: 8 },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: claro ? neutro[900] : neutro[100],
            color: claro ? "#fff" : neutro[900],
            fontSize: "0.75rem",
            fontWeight: 500,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: { textTransform: "none", fontWeight: 500, minHeight: 44, fontSize: "0.875rem" },
        },
      },
      MuiTabs: {
        styleOverrides: { root: { minHeight: 44 } },
      },
      MuiSkeleton: {
        styleOverrides: { root: { borderRadius: 4 } },
      },
    },
  };

  const tema = createTheme(opciones);
  return Object.assign(tema, { superficie });
}

/** Escala numérica añadida a `success`/`error`/`warning`/`info`/`primary`. */
interface EscalaColor {
  25?: string;
  50?: string;
  100?: string;
  200?: string;
  300?: string;
  400?: string;
  500?: string;
  600?: string;
  700?: string;
  800?: string;
  900?: string;
  950?: string;
}

declare module "@mui/material/styles" {
  interface PaletteColor extends EscalaColor {}
  interface SimplePaletteColorOptions extends EscalaColor {}
  interface Theme {
    /** Superficies del sistema, para lo que no encaja en `palette.background`. */
    superficie: {
      fondo: string;
      papel: string;
      lateral: string;
      borde: string;
      bordeSuave: string;
      bordeCampo: string;
      sombra: string;
    };
  }
}
