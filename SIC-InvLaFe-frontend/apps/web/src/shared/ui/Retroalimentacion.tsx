import { esErrorApp } from "@invlafe/core";
import {
  Alert as MuiAlert,
  AlertTitle,
  Box,
  CircularProgress,
  Stack,
  Typography,
  alpha,
  type SxProps,
  type Theme,
} from "@mui/material";
import { FilterX, Inbox, RotateCw, SearchX, TriangleAlert } from "lucide-react";
import { useEffect, useEffectEvent, useRef, type ReactNode, type Ref } from "react";
import { useAvisos } from "./Avisos";
import { MensajeError } from "./MensajeError";
import { Boton } from "./Boton";
import { RECARGA_INACTIVA, useAvisarTabla } from "./contextoTabla";
import { EsqueletoLista, EsqueletoTabla, type ColumnaEsqueleto } from "./Esqueletos";
import { BarraRecarga } from "./Tabla";
import { useRetardo } from "./useRetardo";

type TipoAlerta = "exito" | "error" | "advertencia" | "info";

const TIPO_A_MUI: Record<TipoAlerta, "success" | "error" | "warning" | "info"> = {
  exito: "success",
  error: "error",
  advertencia: "warning",
  info: "info",
};

export function Alerta({
  tipo = "info",
  titulo,
  children,
  className,
  sx,
  ref,
  rol,
}: {
  tipo?: TipoAlerta;
  titulo?: string;
  children?: ReactNode;
  className?: string;
  sx?: SxProps<Theme>;
  /** Para llevarle el foco cuando aparece un error. */
  ref?: Ref<HTMLDivElement>;
  /** `alert` para que se lea en cuanto aparece; por defecto, el de MUI. */
  rol?: "alert" | "status";
}) {
  return (
    <MuiAlert
      ref={ref}
      role={rol}
      tabIndex={ref ? -1 : undefined}
      severity={TIPO_A_MUI[tipo]}
      className={className}
      sx={[{ border: 1, borderColor: (tema) => alpha(tema.palette[TIPO_A_MUI[tipo]].main, 0.25) }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {titulo && <AlertTitle sx={{ fontWeight: 600 }}>{titulo}</AlertTitle>}
      {children}
    </MuiAlert>
  );
}

export function Cargador({
  etiqueta = "Cargando…",
  className,
}: {
  etiqueta?: string;
  className?: string;
}) {
  // Una carga rápida no enseña nada: el indicador ocupa su sitio desde el
  // principio, pero solo se ve si la espera pasa de 300 ms.
  const visible = useRetardo(true);

  return (
    <Stack
      role="status"
      className={className}
      sx={{
        alignItems: "center",
        justifyContent: "center",
        gap: 1.5,
        py: 6,
        color: "text.secondary",
        visibility: visible ? "visible" : "hidden",
      }}
    >
      <CircularProgress size={22} thickness={4.5} />
      <Typography sx={{ fontSize: 14 }}>{etiqueta}</Typography>
    </Stack>
  );
}

export function EstadoVacio({
  titulo,
  descripcion,
  icono,
  accion,
}: {
  titulo: string;
  descripcion?: string;
  icono?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <Stack sx={{ alignItems: "center", justifyContent: "center", textAlign: "center", px: 3, py: { xs: 5, sm: 7 } }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 44,
          height: 44,
          borderRadius: "10px",
          border: 1,
          borderColor: "divider",
          bgcolor: (tema) => (tema.palette.mode === "light" ? "grey.50" : alpha("#fff", 0.04)),
          color: "text.secondary",
        }}
      >
        {icono ?? <Inbox size={22} aria-hidden />}
      </Box>
      <Typography sx={{ mt: 2, fontSize: 15, fontWeight: 600 }}>{titulo}</Typography>
      {descripcion && (
        <Typography sx={{ mt: 0.75, maxWidth: 400, fontSize: 14, lineHeight: 1.55, color: "text.secondary", textWrap: "pretty" }}>
          {descripcion}
        </Typography>
      )}
      {accion && <Box sx={{ mt: 2.5 }}>{accion}</Box>}
    </Stack>
  );
}

/** Lo que `EstadoConsulta` necesita de un `useQuery` (cualquiera lo cumple). */
export interface ConsultaObservable {
  /** Solo se mira si hay algo; las filas a pintar llegan por `datos`. */
  data: unknown;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  error: unknown;
  refetch: () => unknown;
}

/**
 * Error de carga con «Reintentar».
 *
 * Reintentar vuelve a pedir lo mismo: los filtros y lo escrito en la página
 * viven fuera de la consulta, así que nada se pierde.
 */
export function ErrorConReintento({
  error,
  alReintentar,
  reintentando,
  titulo = "No se pudieron cargar los datos",
}: {
  error: unknown;
  alReintentar: () => void;
  reintentando: boolean;
  titulo?: string;
}) {
  return (
    <Box sx={{ p: { xs: 0, sm: 2.5 }, py: { xs: 1, sm: 2.5 } }}>
      <Alerta tipo="error" titulo={titulo} rol="alert">
        <Stack sx={{ gap: 1.5, alignItems: "flex-start" }}>
          <span><MensajeError error={error} /></span>
          <Boton
            variante="contorno"
            tamano="sm"
            cargando={reintentando}
            onClick={alReintentar}
            iconoInicio={<RotateCw size={15} aria-hidden />}
          >
            Reintentar
          </Boton>
        </Stack>
      </Alerta>
    </Box>
  );
}

/**
 * Aviso discreto cuando falla una recarga pero hay datos de antes.
 *
 * No se vacía la pantalla por un fallo al actualizar: se avisa de que lo que
 * se ve puede estar desfasado y se ofrece reintentar.
 */
function AvisoRecargaFallida({
  error,
  alReintentar,
  reintentando,
}: {
  error: unknown;
  alReintentar: () => void;
  reintentando: boolean;
}) {
  return (
    <Stack
      role="status"
      direction="row"
      sx={(tema) => ({
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 1.5,
        rowGap: 0.5,
        px: 1.5,
        py: 0.75,
        fontSize: 13.5,
        lineHeight: 1.45,
        color: "text.secondary",
        bgcolor: tema.palette.mode === "light" ? tema.palette.warning[25] : alpha(tema.palette.warning.main, 0.08),
        borderBottom: `1px solid ${alpha(tema.palette.warning.main, 0.25)}`,
      })}
    >
      <Box component="span" aria-hidden sx={{ display: "flex", color: "warning.main" }}>
        <TriangleAlert size={15} />
      </Box>
      <Box component="span" sx={{ flex: 1, minWidth: "min(16rem, 100%)" }}>
        No se pudo actualizar; se muestran los datos anteriores.
        {/* Un fallo de conexión ya queda dicho; otro motivo (permisos, un
            filtro inválido) sí aporta. */}
        {esErrorApp(error) && error.codigo !== "INFRAESTRUCTURA" && (
          <>
            {" "}
            <MensajeError error={error} />
          </>
        )}
      </Box>
      <Boton variante="fantasma" tamano="sm" cargando={reintentando} onClick={alReintentar}>
        Reintentar
      </Boton>
    </Stack>
  );
}

/** Vacío por filtros: el problema no es que no haya datos, sino que nada coincide. */
export function VacioSinCoincidencias({
  titulo,
  descripcion = "Prueba con otras fechas o quita algún filtro.",
  alLimpiar,
  icono,
}: {
  /** «Ninguna venta coincide con los filtros». */
  titulo: string;
  descripcion?: string;
  alLimpiar: () => void;
  icono?: ReactNode;
}) {
  return (
    <EstadoVacio
      icono={icono ?? <SearchX size={22} aria-hidden />}
      titulo={titulo}
      descripcion={descripcion}
      accion={
        <Boton variante="contorno" onClick={alLimpiar} iconoInicio={<FilterX size={16} aria-hidden />}>
          Limpiar filtros
        </Boton>
      }
    />
  );
}

/**
 * Fila de una tabla para un mensaje que ocupa toda su anchura: vacío, error.
 *
 * En una tabla que se desplaza de lado, el mensaje ocupa lo que se ve del
 * marco y se queda quieto: si midiera lo que la tabla, en el teléfono quedaría
 * cortado fuera de la pantalla. Úsala en el `vacio` de `EstadoConsulta`.
 */
export function FilaEstadoTabla({ children }: { children: ReactNode }) {
  return (
    <tr data-estado="">
      {/* Un colSpan generoso cubre cualquier tabla sin tener que contarle
          las columnas desde fuera. */}
      <td colSpan={100} style={{ padding: 0 }}>
        <Box sx={{ position: "sticky", left: 0, width: "100cqi", maxWidth: "100%" }}>{children}</Box>
      </td>
    </tr>
  );
}

/**
 * Todos los estados de una consulta en un solo sitio.
 *
 * - **Cargando** la primera vez: el esqueleto ocupa su sitio desde el primer
 *   momento pero solo se ve si la espera pasa de 300 ms, y entonces dura al
 *   menos 400 ms (sin parpadeos en respuestas rápidas, sin saltos de diseño).
 * - **Error** sin datos: el motivo y «Reintentar».
 * - **Vacío**: lo que pase la página en `vacio`.
 * - **Recargando** con datos a la vista (otro filtro, una invalidación): las
 *   filas se quedan, atenuadas si son de los filtros anteriores, con una barra
 *   fina arriba y `aria-busy`.
 * - **Recarga fallida** con datos: aviso discreto con «Reintentar».
 * - Al terminar una carga, el número de resultados se anuncia al lector de
 *   pantalla.
 */
export function EstadoConsulta<T>({
  consulta,
  datos,
  vacio,
  enTabla = false,
  columnas = 4,
  esqueleto,
  anuncio = (cantidad) => (cantidad === 1 ? "1 resultado" : `${cantidad} resultados`),
  children,
}: {
  consulta: ConsultaObservable;
  /** Las filas a pintar: `consulta.data` o lo que la página derive de ella. */
  datos: T[] | undefined;
  vacio: ReactNode;
  /**
   * `true` cuando se usa dentro de un `<Cuerpo>`.
   *
   * Un `<div>` suelto dentro de un `<tbody>` es HTML inválido: el navegador lo
   * saca fuera de la tabla y el mensaje aparece flotando por encima del marco
   * en vez de dentro. Con esto, cada estado se envuelve en una fila.
   */
  enTabla?: boolean;
  /** Columnas del esqueleto de tabla: cuántas, o con su alineación. */
  columnas?: number | ColumnaEsqueleto[];
  /** Fuera de una tabla: esqueleto con la forma de la pantalla (por defecto, una lista). */
  esqueleto?: ReactNode;
  /** Texto que se anuncia al cargar, p. ej. `(n) => \`${n} ventas\``. */
  anuncio?: (cantidad: number) => string;
  children: (datos: T[]) => ReactNode;
}) {
  const { data, isPending, isError, isFetching, isPlaceholderData, error, refetch } = consulta;
  // De la consulta, no de `datos`: una página que pasa `data ?? []` no debe
  // confundir «falló la primera carga» con «no hay resultados».
  const hayDatos = !isPending && data !== undefined && datos !== undefined;

  const mostrarEsqueleto = useRetardo(isPending && !isError);
  const recargaVisible = useRetardo(hayDatos && isFetching);
  const avisarTabla = useAvisarTabla();
  const { anunciar } = useAvisos();
  const reintentar = () => void refetch();

  // La tabla pinta la barra y atenúa las filas; aquí solo se le cuenta.
  const ocupada = isFetching;
  const barra = recargaVisible && hayDatos;
  const atenuada = recargaVisible && isPlaceholderData;
  useEffect(() => {
    if (!enTabla || !avisarTabla) return;
    avisarTabla({ ocupada, barra, atenuada });
  }, [enTabla, avisarTabla, ocupada, barra, atenuada]);
  useEffect(() => {
    if (!enTabla || !avisarTabla) return;
    return () => avisarTabla(RECARGA_INACTIVA);
  }, [enTabla, avisarTabla]);

  // Se anuncia al terminar una carga que el usuario esperaba (la primera, o
  // un cambio de filtros), no en cada actualización silenciosa.
  const cantidad = datos?.length ?? 0;
  const esperando = isPending || isPlaceholderData;
  const anterior = useRef(esperando);
  const anunciarCantidad = useEffectEvent(() => anunciar(anuncio(cantidad)));
  useEffect(() => {
    if (anterior.current && !esperando && !isError) anunciarCantidad();
    anterior.current = esperando;
  }, [esperando, isError]);

  const envolver = (contenido: ReactNode) =>
    enTabla ? <FilaEstadoTabla>{contenido}</FilaEstadoTabla> : contenido;

  // El esqueleto sigue mientras dure su mínimo, aunque los datos ya estén.
  // Antes de los 300 ms ya ocupa su sitio, pero invisible: si la espera se
  // alarga, aparece sin mover nada.
  if ((isPending && !isError) || mostrarEsqueleto) {
    if (enTabla) return <EsqueletoTabla columnas={columnas} visible={mostrarEsqueleto} />;
    return (
      <Box aria-busy sx={{ visibility: mostrarEsqueleto ? "visible" : "hidden" }}>
        {esqueleto ?? (
          <Box
            component="ul"
            sx={{ m: 0, p: 0, overflow: "hidden", borderRadius: "8px", border: 1, borderColor: "divider", bgcolor: "background.paper" }}
          >
            <EsqueletoLista />
          </Box>
        )}
      </Box>
    );
  }

  if (!hayDatos) {
    return envolver(<ErrorConReintento error={error} alReintentar={reintentar} reintentando={isFetching} />);
  }

  const avisoFallo = isError ? (
    <AvisoRecargaFallida error={error} alReintentar={reintentar} reintentando={isFetching} />
  ) : null;

  const contenido = cantidad === 0 ? vacio : children(datos ?? []);

  if (enTabla) {
    return (
      <>
        {avisoFallo && envolver(avisoFallo)}
        {contenido}
      </>
    );
  }

  return (
    <Box aria-busy={ocupada || undefined} sx={{ position: "relative" }}>
      {barra && <BarraRecarga />}
      {avisoFallo && (
        <Box sx={{ mb: 1.5, overflow: "hidden", borderRadius: "8px", border: 1, borderColor: "divider" }}>{avisoFallo}</Box>
      )}
      <Box sx={{ transition: "opacity 150ms", opacity: atenuada ? 0.5 : 1 }}>{contenido}</Box>
    </Box>
  );
}
