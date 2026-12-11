import {
  LinearProgress,
  Table as MuiTable,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  type SxProps,
  type Theme,
} from "@mui/material";
import { useState, type ReactNode } from "react";
import { ContextoTabla, RECARGA_INACTIVA, type EstadoRecargaTabla } from "./contextoTabla";

/**
 * Ancho por debajo del cual la tabla se desplaza en lugar de estrujarse.
 *
 * Sin suelo, una tabla de diez columnas en un teléfono reparte 30 px a cada
 * una y no se lee ninguna. Con él, en escritorio la tabla se adapta al ancho
 * disponible —que es lo normal— y solo en pantallas pequeñas aparece el
 * desplazamiento lateral.
 */
const ANCHOS_MINIMOS = {
  auto: undefined,
  md: "46rem",
  lg: "58rem",
} as const;

export type AnchoMinimoTabla = keyof typeof ANCHOS_MINIMOS;

/**
 * Contenedor de tabla.
 *
 * La tabla ocupa el ancho disponible y deja que el texto fluya a varias
 * líneas: así, añadir una columna reparte el espacio en vez de empujar el
 * total hacia la derecha. Lo único que no se parte son las cifras, que con un
 * salto de línea dejarían de poder compararse de un vistazo.
 */
export function Tabla({
  children,
  className,
  anchoMinimo = "auto",
  apilarEnMovil = false,
  etiqueta,
}: {
  children: ReactNode;
  className?: string;
  /** Suelo por debajo del cual se desplaza. `md` y `lg` son para tablas anchas. */
  anchoMinimo?: AnchoMinimoTabla;
  /**
   * En el teléfono, cada fila se muestra como una tarjeta con pares
   * «columna: valor» en lugar de una tabla que obliga a desplazar de lado.
   * Requiere que cada `<Celda>` lleve su `etiqueta`; la celda sin etiqueta
   * hace de título de la tarjeta.
   */
  apilarEnMovil?: boolean;
  /** Nombre de la tabla para lectores de pantalla. */
  etiqueta?: string;
}) {
  const [recarga, setRecarga] = useState<EstadoRecargaTabla>(RECARGA_INACTIVA);

  return (
    <ContextoTabla.Provider value={setRecarga}>
      <TableContainer
        className={["custom-scrollbar", className].filter(Boolean).join(" ")}
        sx={[
          {
            position: "relative",
            // Las filas de estado (error, aviso) se miden contra el ancho
            // visible del marco, no contra el de una tabla más ancha.
            containerType: "inline-size",
            borderRadius: "8px",
            border: 1,
            borderColor: "divider",
            bgcolor: "background.paper",
            "& tbody > tr": { transition: "opacity 150ms" },
          },
          recarga.atenuada && { "& tbody > tr:not([data-estado])": { opacity: 0.5 } },
          apilarEnMovil && ((tema: Theme) => ({ [tema.breakpoints.down("sm")]: estiloApilado(tema) })),
        ]}
      >
        {recarga.barra && <BarraRecarga />}
        <MuiTable
          aria-label={etiqueta}
          aria-busy={recarga.ocupada || undefined}
          sx={{ minWidth: { xs: apilarEnMovil ? 0 : ANCHOS_MINIMOS[anchoMinimo], sm: ANCHOS_MINIMOS[anchoMinimo] } }}
        >
          {children}
        </MuiTable>
      </TableContainer>
    </ContextoTabla.Provider>
  );
}

/**
 * Barra de 2 px pegada al borde superior mientras se recarga lo que ya se ve.
 *
 * Con «reducir movimiento» queda quieta y completa: sigue diciendo «se está
 * actualizando» sin nada que se desplace.
 */
export function BarraRecarga() {
  return (
    <LinearProgress
      aria-hidden
      sx={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 2,
        height: 2,
        bgcolor: "transparent",
        "@media (prefers-reduced-motion: reduce)": {
          "& .MuiLinearProgress-bar": { animation: "none", transform: "none", left: 0, right: 0, opacity: 0.6 },
          "& .MuiLinearProgress-bar2": { display: "none" },
        },
      }}
    />
  );
}

/** Reglas de la vista en tarjetas: solo CSS, la tabla sigue siendo una tabla. */
function estiloApilado(tema: Theme) {
  return {
    border: 0,
    borderRadius: 0,
    bgcolor: "transparent",
    overflow: "visible",
    "& table, & tbody": { display: "block" },
    // La cabecera se oculta a la vista pero no al lector de pantalla.
    "& thead": {
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clip: "rect(0 0 0 0)",
      whiteSpace: "nowrap",
    },
    // Columna flexible: la celda título sube a la cabeza de la tarjeta aunque
    // en la tabla no sea la primera columna.
    "& tbody > tr": {
      display: "flex",
      flexDirection: "column",
      mb: 1.25,
      px: 1.75,
      py: 1,
      border: 1,
      borderColor: "divider",
      borderRadius: "8px",
      bgcolor: "background.paper",
    },
    "& tbody > tr > td": {
      display: "flex",
      // MUI invierte la fila en las celdas alineadas a la derecha; en la
      // tarjeta la etiqueta va siempre a la izquierda y el valor a la derecha.
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 2,
      px: 0,
      py: 0.75,
      border: 0,
      textAlign: "right",
      minHeight: 32,
    },
    // Una línea fina entre los pares etiqueta-valor; la primera, bajo el título.
    "& tbody > tr > td[data-etiqueta]": { borderTop: 1, borderColor: tema.superficie.bordeSuave },
    "& tbody > tr:not(:has(> td:not([data-etiqueta]))) > td[data-etiqueta]:first-of-type": { borderTop: 0 },
    "& tbody > tr > td[data-etiqueta]::before": {
      content: "attr(data-etiqueta)",
      flexShrink: 0,
      textAlign: "left",
      fontSize: 13,
      fontWeight: 500,
      color: tema.palette.text.secondary,
    },
    // La celda sin etiqueta es el título de la tarjeta.
    "& tbody > tr > td:not([data-etiqueta])": {
      order: -1,
      display: "block",
      textAlign: "left",
      fontWeight: 600,
      pb: 1,
    },
    // Esqueleto en tarjetas: etiqueta corta a la izquierda y valor a la derecha.
    "& tbody > tr[data-estado] > td::before": { display: "none" },
    "& [data-esqueleto-etiqueta]": { display: "flex" },
    "& td[data-etiqueta] [data-esqueleto-valor] > *": { justifyContent: "flex-end" },
    // Las filas de estado (error, vacío, aviso) no son tarjetas.
    "& tbody > tr:has(> td[colspan])": { display: "block", border: 0, bgcolor: "transparent", p: 0 },
    "& tbody > tr > td[colspan]": { display: "block", fontWeight: 400, p: 0, borderTop: 0 },
  } as const;
}

export function Cabecera({ children }: { children: ReactNode }) {
  return (
    <TableHead
      sx={(tema) => ({
        bgcolor: tema.superficie.lateral,
        "& th": { whiteSpace: "nowrap" },
      })}
    >
      {children}
    </TableHead>
  );
}

export function Cuerpo({ children }: { children: ReactNode }) {
  return <TableBody>{children}</TableBody>;
}

export function Fila({
  children,
  className,
  sx,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  sx?: SxProps<Theme>;
  onClick?: () => void;
}) {
  return (
    <TableRow
      onClick={onClick}
      className={className}
      sx={[
        {
          transition: "background-color 120ms",
          "&:last-of-type > td": { borderBottom: 0 },
          "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
        },
        onClick ? { cursor: "pointer" } : {},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </TableRow>
  );
}

export function Celda({
  children,
  cabecera = false,
  alineacion = "izquierda",
  className,
  sx,
  colSpan,
  etiqueta,
}: {
  children?: ReactNode;
  cabecera?: boolean;
  /** Nombre de la columna, mostrado junto al valor en la vista de tarjetas. */
  etiqueta?: string;
  alineacion?: "izquierda" | "derecha" | "centro";
  className?: string;
  sx?: SxProps<Theme>;
  colSpan?: number;
}) {
  const alineaciones = {
    izquierda: "left",
    derecha: "right",
    centro: "center",
  } as const;

  return (
    <TableCell
      component={cabecera ? "th" : "td"}
      scope={cabecera ? "col" : undefined}
      colSpan={colSpan}
      data-etiqueta={cabecera ? undefined : etiqueta}
      align={alineaciones[alineacion]}
      className={className}
      sx={[
        {
          py: cabecera ? 1 : 1.125,
          px: 1.5,
          wordBreak: "break-word",
          lineHeight: 1.45,
          ...(cabecera
            ? { fontSize: 12.5, fontWeight: 600, color: "text.secondary" }
            : { fontSize: 14, color: "text.primary" }),
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </TableCell>
  );
}

/**
 * Celda con cifras alineadas por dígito, para columnas de dinero.
 * No se parte en dos líneas, porque una cantidad rota deja de leerse como una.
 */
export function CeldaNumero({
  children,
  className,
  sx,
  destacado = false,
  etiqueta,
}: {
  children: ReactNode;
  className?: string;
  sx?: SxProps<Theme>;
  destacado?: boolean;
  etiqueta?: string;
}) {
  return (
    <Celda
      alineacion="derecha"
      className={className}
      sx={sx}
      etiqueta={etiqueta}
      // La celda base ya define tipografía; esta sobreescribe con tabular-nums.
    >
      <Typography
        component="span"
        sx={{
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          fontSize: "inherit",
          fontWeight: destacado ? 600 : 400,
          color: destacado ? "text.primary" : "inherit",
        }}
      >
        {children}
      </Typography>
    </Celda>
  );
}

/**
 * Segunda línea de una celda, en gris pequeño.
 *
 * Es lo que permite quitar columnas sin perder el dato: el número de factura o
 * el lote de origen acompañan al nombre en lugar de reclamar 90 px propios.
 */
export function Subtexto({ children }: { children: ReactNode }) {
  return (
    <Typography
      component="span"
      sx={{ mt: 0.25, display: "block", fontSize: 12.5, fontWeight: 400, lineHeight: 1.4, color: "text.secondary" }}
    >
      {children}
    </Typography>
  );
}
