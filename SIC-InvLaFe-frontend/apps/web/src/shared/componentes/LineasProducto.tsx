import { CONFIG_REGIONAL, TEXTO_UNIDAD, formatearMonto, type Unidad } from "@invlafe/core";
import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import {
  Boton,
  Campo,
  CampoDecimal,
  Entrada,
  Etiqueta,
  Selector,
  type OpcionSelector,
} from "../ui";
import { ALTURA_CONTROL } from "../ui/medidas";

/** Lo que el formulario sabe de cada línea; los textos van tal cual se escriben. */
export interface LineaProductoVista {
  /** Identidad estable de la fila: los índices se corrompen al borrar en medio. */
  clave: string;
  productoId: string;
  cantidad: string;
  precioUnitario: string;
  /** Unidad del producto elegido (gal, cajas); sin producto, la cantidad va sin unidad. */
  unidad: Unidad | null;
  /** Cantidad × precio ya calculado por el formulario. */
  subtotal: number;
  errores: { producto?: string; cantidad?: string; precio?: string };
  /**
   * Producto bloqueado (Control de aceite): en vez del selector se muestra
   * este nombre en un campo deshabilitado.
   */
  productoFijado?: string;
}

export interface CambioLineaProducto {
  productoId?: string;
  cantidad?: string;
  precioUnitario?: string;
}

/**
 * Las líneas de producto de un formulario con varios productos: Nueva compra
 * y Nueva/Editar cotización. Cada línea es una tarjeta numerada («Producto 1»)
 * con su subtotal a la derecha, para que no se confundan entre sí.
 *
 * En escritorio la papelera ocupa una columna más de la rejilla, con una
 * etiqueta invisible encima: así queda en el mismo eje y a la misma altura
 * que los campos, pase lo que pase con los mensajes de debajo. En el celular
 * los campos se apilan y la papelera sube al encabezado de la tarjeta.
 *
 * Al añadir un producto, su selector recibe el foco y la tarjeta se desplaza
 * hasta quedar a la vista.
 */
export function LineasProducto({
  titulo,
  lineas,
  maximo,
  error,
  opcionesProducto,
  cargandoProductos,
  alCambiar,
  alAnadir,
  alQuitar,
}: {
  titulo: string;
  lineas: readonly LineaProductoVista[];
  maximo: number;
  /** Error del conjunto (p. ej. «Añade al menos un producto»). */
  error?: string;
  opcionesProducto: readonly OpcionSelector[];
  cargandoProductos: boolean;
  alCambiar: (clave: string, cambio: CambioLineaProducto) => void;
  alAnadir: () => void;
  alQuitar: (clave: string) => void;
}) {
  const idTitulo = useId();
  const tarjetas = useRef(new Map<string, HTMLElement>());
  // Cuántas líneas había al pulsar «Añadir producto»: cuando haya más, la
  // última es la nueva y recibe el foco.
  const pendienteDeFoco = useRef<number | null>(null);

  useEffect(() => {
    if (pendienteDeFoco.current === null || lineas.length <= pendienteDeFoco.current) return;
    const nueva = lineas[lineas.length - 1];
    pendienteDeFoco.current = null;
    if (!nueva) return;
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tarjetas.current.get(nueva.clave)?.scrollIntoView({
      block: "nearest",
      behavior: reducido ? "auto" : "smooth",
    });
    tarjetas.current.get(nueva.clave)?.querySelector("select")?.focus({ preventScroll: true });
  }, [lineas]);

  const unaSola = lineas.length === 1;

  return (
    <Box component="section" aria-labelledby={idTitulo}>
      <Stack direction="row" sx={{ mb: 1.5, alignItems: "baseline", justifyContent: "space-between" }}>
        <Typography id={idTitulo} component="h3" sx={{ fontSize: 14, fontWeight: 500, color: "text.secondary" }}>
          {titulo}
          <Typography component="span" aria-hidden sx={{ ml: 0.25, color: "error.main" }}>
            *
          </Typography>
        </Typography>
        <Typography component="span" sx={{ fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
          {lineas.length} de {maximo}
        </Typography>
      </Stack>

      {error && (
        <Typography role="alert" sx={{ mb: 1.5, fontSize: 12, color: "error.main" }}>
          {error}
        </Typography>
      )}

      <Stack sx={{ gap: 2 }}>
        {lineas.map((linea, indice) => {
          const numero = indice + 1;
          const etiquetaQuitar = `Quitar producto ${numero}`;
          const idEncabezado = `${idTitulo}-linea-${linea.clave}`;

          const papelera = (
            <Tooltip title={unaSola ? "Debe quedar al menos un producto" : etiquetaQuitar}>
              {/* El span deja mostrar el tooltip aunque el botón esté deshabilitado. */}
              <Box component="span" sx={{ display: "inline-flex" }}>
                <IconButton
                  aria-label={etiquetaQuitar}
                  disabled={unaSola}
                  onClick={() => alQuitar(linea.clave)}
                  sx={{
                    width: ALTURA_CONTROL,
                    height: ALTURA_CONTROL,
                    borderRadius: "6px",
                    color: "text.secondary",
                    "&:hover": { color: "error.main", bgcolor: "action.hover" },
                  }}
                >
                  <Trash2 size={18} aria-hidden />
                </IconButton>
              </Box>
            </Tooltip>
          );

          return (
            <Box
              key={linea.clave}
              ref={(nodo: HTMLElement | null) => {
                if (nodo) tarjetas.current.set(linea.clave, nodo);
                else tarjetas.current.delete(linea.clave);
              }}
              role="group"
              aria-labelledby={idEncabezado}
              sx={{
                // El acento a la izquierda lo pidió el negocio para distinguir
                // cada producto de un vistazo; el fondo es el de la página,
                // un tono distinto al del modal en claro y en oscuro.
                border: 1,
                borderColor: "divider",
                borderLeft: 3,
                borderLeftColor: "primary.main",
                borderRadius: "8px",
                bgcolor: "background.default",
                px: { xs: 1.5, sm: 2 },
                pt: { xs: 1, sm: 1.25 },
                pb: 2,
                scrollMarginBlock: 16,
              }}
            >
              <Stack
                direction="row"
                sx={{ mb: { xs: 1, sm: 1.25 }, alignItems: "center", gap: 1, minHeight: { xs: 44, sm: 28 } }}
              >
                <Typography id={idEncabezado} component="h4" sx={{ fontSize: 13, fontWeight: 600, color: "text.primary" }}>
                  Producto {numero}
                </Typography>
                <Typography
                  component="span"
                  aria-label={`Subtotal: ${formatearMonto(linea.subtotal)}`}
                  sx={{
                    ml: "auto",
                    fontSize: 14,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    color: linea.subtotal > 0 ? "text.primary" : "text.disabled",
                  }}
                >
                  {formatearMonto(linea.subtotal)}
                </Typography>
                <Box sx={{ display: { xs: "inline-flex", sm: "none" }, mr: -0.75 }}>{papelera}</Box>
              </Stack>

              <Box
                sx={{
                  display: "grid",
                  columnGap: 2,
                  rowGap: 2,
                  gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto" },
                  alignItems: "start",
                }}
              >
                <Campo etiqueta="Producto" error={linea.errores.producto}>
                  {(props) =>
                    linea.productoFijado ? (
                      <Entrada {...props} value={linea.productoFijado} disabled />
                    ) : (
                      <Selector
                        {...props}
                        opciones={opcionesProducto}
                        marcador={cargandoProductos ? "Cargando…" : "Selecciona"}
                        value={linea.productoId}
                        error={Boolean(linea.errores.producto)}
                        onChange={(evento) => alCambiar(linea.clave, { productoId: evento.target.value })}
                      />
                    )
                  }
                </Campo>

                <CampoDecimal
                  etiqueta="Cantidad"
                  error={linea.errores.cantidad}
                  unidad={linea.unidad ? TEXTO_UNIDAD[linea.unidad].plural : undefined}
                  valor={linea.cantidad}
                  alCambiar={(cantidad) => alCambiar(linea.clave, { cantidad })}
                />

                <CampoDecimal
                  etiqueta="Precio unitario"
                  moneda
                  error={linea.errores.precio}
                  unidad={CONFIG_REGIONAL.moneda}
                  valor={linea.precioUnitario}
                  alCambiar={(precioUnitario) => alCambiar(linea.clave, { precioUnitario })}
                />

                {/* Etiqueta invisible del mismo alto que las de los campos: la
                    papelera cae a la altura de los controles. */}
                <Box sx={{ display: { xs: "none", sm: "block" } }}>
                  <Box aria-hidden sx={{ visibility: "hidden" }}>
                    <Etiqueta>Quitar</Etiqueta>
                  </Box>
                  {papelera}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Stack>

      <Boton
        variante="contorno"
        tamano="sm"
        sx={{ mt: 2 }}
        disabled={lineas.length >= maximo}
        onClick={() => {
          pendienteDeFoco.current = lineas.length;
          alAnadir();
        }}
        iconoInicio={<Plus size={16} aria-hidden />}
      >
        Añadir producto
      </Boton>
    </Box>
  );
}
