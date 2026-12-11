import { Box, Skeleton, Stack, TableCell, TableRow } from "@mui/material";
import { ALTO_ELEMENTO_LISTA } from "./medidas";

/**
 * Esqueletos con la forma de lo que viene.
 *
 * Cada uno copia las medidas del componente real (tipografía, rellenos,
 * alturas mínimas) para que, cuando llegan los datos, nada salte de sitio.
 * Las líneas se miden en `em` con el mismo `fontSize`/`lineHeight` que el
 * texto que sustituyen: así la altura coincide sin fijar píxeles a mano.
 */

/** Anchos fijos y variados: un esqueleto con barras idénticas se lee como un patrón, no como texto. */
const ANCHOS = ["72%", "56%", "84%", "64%", "48%", "78%", "60%", "68%"];
const anchoDe = (fila: number, columna: number) => ANCHOS[(fila * 3 + columna * 5) % ANCHOS.length];
/** Etiquetas de las tarjetas: palabras cortas («Fecha», «Total»). */
const ANCHOS_ETIQUETA = ["64%", "48%", "80%", "56%"];

/** Una línea de texto de mentira, con la altura exacta de la línea real. */
function Linea({
  ancho,
  tamano,
  interlineado,
  alinear = "inicio",
}: {
  ancho: string | number;
  tamano: number | { xs: number; sm: number };
  interlineado: number;
  alinear?: "inicio" | "fin";
}) {
  return (
    <Box
      aria-hidden
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: alinear === "fin" ? "flex-end" : "flex-start",
        width: "100%",
        fontSize: tamano,
        height: `${interlineado}em`,
      }}
    >
      <Skeleton
        variant="rounded"
        animation="pulse"
        sx={{
          width: ancho,
          height: "0.7em",
          borderRadius: "4px",
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
    </Box>
  );
}

/** Texto solo para lectores de pantalla; el esqueleto en sí se oculta. */
function TextoOculto({ children }: { children: string }) {
  return (
    <Box
      component="span"
      sx={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        clip: "rect(0 0 0 0)",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </Box>
  );
}

export type ColumnaEsqueleto = { alineacion?: "izquierda" | "derecha"; ancho?: string };

/**
 * Filas de carga para el `<Cuerpo>` de una `Tabla`.
 *
 * Mismas celdas que `Celda` (relleno, tipografía), así que la tabla no cambia
 * de alto al llegar los datos. En el teléfono, con `apilarEnMovil`, las mismas
 * reglas de la tabla las convierten en tarjetas: la primera celda es el
 * título y el resto, pares etiqueta–valor.
 */
export function EsqueletoTabla({
  columnas,
  filas = 6,
  etiqueta = "Cargando…",
  visible = true,
}: {
  /** Número de columnas, o su alineación y ancho para imitar mejor las cifras. */
  columnas: number | ColumnaEsqueleto[];
  filas?: number;
  etiqueta?: string;
  /** `false` reserva el sitio sin mostrarse (los primeros 300 ms de espera). */
  visible?: boolean;
}) {
  const lista: ColumnaEsqueleto[] =
    typeof columnas === "number" ? Array.from({ length: columnas }, () => ({})) : columnas;

  return (
    <>
      {Array.from({ length: filas }, (_, fila) => (
        <TableRow key={fila} data-estado="" sx={{ visibility: visible ? "visible" : "hidden" }}>
          {lista.map((columna, indice) => (
            <TableCell
              key={indice}
              // La celda con etiqueta (aunque vacía) es un par en la vista de
              // tarjetas; la primera, sin ella, hace de título.
              data-etiqueta={indice === 0 ? undefined : ""}
              sx={{ py: 1.125, px: 1.5, fontSize: 14, lineHeight: 1.45 }}
            >
              {fila === 0 && indice === 0 && <TextoOculto>{etiqueta}</TextoOculto>}
              {/* La etiqueta del par solo aparece en la vista de tarjetas (la tabla la muestra). */}
              {indice > 0 && (
                <Box data-esqueleto-etiqueta="" sx={{ display: "none", width: "32%", flexShrink: 0 }}>
                  <Linea ancho={ANCHOS_ETIQUETA[(fila + indice) % ANCHOS_ETIQUETA.length]} tamano={13} interlineado={1.45} />
                </Box>
              )}
              <Box data-esqueleto-valor="" sx={{ flex: 1, minWidth: 0 }}>
                <Linea
                  ancho={columna.ancho ?? anchoDe(fila, indice)}
                  tamano={14}
                  interlineado={1.45}
                  alinear={columna.alineacion === "derecha" ? "fin" : "inicio"}
                />
              </Box>
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/**
 * Tarjetas de cifra con la forma de `TarjetaMetrica`.
 *
 * Devuelve solo las tarjetas, sin rejilla, para colocarse dentro de la misma
 * rejilla que usará la página cuando lleguen los datos.
 */
export function EsqueletoMetricas({ cantidad = 3, conNota = true }: { cantidad?: number; conNota?: boolean }) {
  return (
    <>
      {Array.from({ length: cantidad }, (_, indice) => (
        <Stack
          key={indice}
          aria-hidden
          sx={{
            minWidth: 0,
            gap: 0.5,
            borderRadius: "8px",
            border: 1,
            borderColor: "divider",
            bgcolor: "background.paper",
            px: { xs: 1.75, sm: 2 },
            py: { xs: 1.5, sm: 1.75 },
          }}
        >
          <Linea ancho="45%" tamano={13} interlineado={1.5} />
          <Linea ancho="62%" tamano={{ xs: 20, sm: 22 }} interlineado={1.25} />
          {conNota && <Linea ancho="38%" tamano={12.5} interlineado={1.4} />}
        </Stack>
      ))}
    </>
  );
}

/** Filas con la forma de `ElementoLista`, para dentro de un `ContenedorLista`. */
export function EsqueletoLista({ filas = 6, etiqueta = "Cargando…" }: { filas?: number; etiqueta?: string }) {
  return (
    <>
      {Array.from({ length: filas }, (_, fila) => (
        <Box
          component="li"
          key={fila}
          sx={(tema) => ({
            listStyle: "none",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 2,
            minHeight: ALTO_ELEMENTO_LISTA,
            px: 1.75,
            py: 1.25,
            borderBottom: `1px solid ${tema.superficie.bordeSuave}`,
          })}
        >
          {fila === 0 && <TextoOculto>{etiqueta}</TextoOculto>}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Linea ancho={anchoDe(fila, 0)} tamano={14} interlineado={1.4} />
            <Box sx={{ mt: 0.25 }}>
              <Linea ancho={anchoDe(fila, 1)} tamano={13} interlineado={1.4} />
            </Box>
          </Box>
          <Box sx={{ width: 88, flexShrink: 0 }}>
            <Linea ancho="100%" tamano={14} interlineado={1.4} alinear="fin" />
          </Box>
        </Box>
      ))}
    </>
  );
}

/** Pares etiqueta–valor de un panel de detalle. */
export function EsqueletoDetalle({ campos = 6, etiqueta = "Cargando…" }: { campos?: number; etiqueta?: string }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
        columnGap: 3,
        rowGap: 2,
      }}
    >
      <TextoOculto>{etiqueta}</TextoOculto>
      {Array.from({ length: campos }, (_, indice) => (
        <Box key={indice}>
          <Linea ancho="40%" tamano={12.5} interlineado={1.4} />
          <Box sx={{ mt: 0.5 }}>
            <Linea ancho={anchoDe(indice, 2)} tamano={14} interlineado={1.5} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
