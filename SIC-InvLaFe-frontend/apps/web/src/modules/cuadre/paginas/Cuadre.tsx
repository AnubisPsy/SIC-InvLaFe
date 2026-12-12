import {
  SEPARADOR_UNIDADES,
  formatearCantidad,
  formatearFecha,
  formatearMonto,
  formatearPorcentaje,
  textoOtrasUnidades,
  unidadDe,
  type CuadreLote,
  type FiltroCuadre,
  type MovimientosCuadre,
  type Unidad,
} from "@invlafe/core";
import { useCore, useCuadre, useProductos, useProveedores, useVentasDeLote } from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { ChevronDown, Scale, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { BarraFiltros, useFiltros } from "../../../shared/componentes/BarraFiltros";
import { MenuExportar } from "../../../shared/componentes/MenuExportar";
import {
  ModalVistaPreviaPdf,
  usePrevisualizarPdf,
} from "../../../shared/componentes/ModalVistaPreviaPdf";
import {
  Alerta,
  Cabecera,
  Celda,
  CeldaNumero,
  Cuerpo,
  EncabezadoPagina,
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  Insignia,
  Selector,
  Tabla,
} from "../../../shared/ui";
import {
  fechaISOaDate,
  nombreArchivoReporte,
  type ReporteExportable,
} from "../../../shared/utiles/reportes";

const contarLotes = (n: number) => (n === 1 ? "1 lote" : `${n} lotes`);

const SLUG_REPORTE = "cuadre-galones";

/**
 * El reporte «Cuadre de galones cargados»: una fila por compra o venta, con
 * la existencia corrida de cada producto. Lo arma el backend con todos los
 * lotes del filtro; las columnas salen de los productos con movimiento (cada
 * una con su unidad), no de nombres fijos.
 */
function construirReporte(
  { productos, filas }: MovimientosCuadre,
  periodo: { desde: string; hasta: string },
): ReporteExportable {
  return {
    titulo: "Cuadre de galones cargados",
    desde: periodo.desde,
    hasta: periodo.hasta,
    slug: SLUG_REPORTE,
    columnas: [
      { encabezado: "Fecha", tipo: "fecha" },
      { encabezado: "Detalle", tipo: "texto" },
      { encabezado: "Cliente / Proveedor", tipo: "texto" },
      { encabezado: "# Factura", tipo: "texto" },
      ...productos.map((producto) => ({ encabezado: producto.nombre, tipo: "cantidad" as const, unidad: producto.unidad })),
      ...productos.map((producto) => ({ encabezado: `Inv. ${producto.nombre}`, tipo: "cantidad" as const, unidad: producto.unidad })),
    ],
    filas: filas.map((fila) => [
      fechaISOaDate(fila.fecha),
      fila.tipo === "compra" ? "Compra" : "Venta",
      fila.contraparte ?? "—",
      fila.numeroFactura ?? "—",
      ...productos.map((producto) => (fila.productoId === producto.id ? fila.cantidad : null)),
      ...productos.map((producto) => fila.existencias[producto.id] ?? 0),
    ]),
  };
}

/**
 * Trazabilidad del inventario: cada lote (entrada) con sus ventas (salidas).
 *
 * No hay tabla de inventario detrás; todo se compone de `lotes_compra` y
 * `ventas`. La columna «diferencia» delata los lotes cuya existencia no
 * coincide con lo despachado, que es exactamente lo que un cuadre busca.
 */
export function Cuadre() {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [proveedorId, setProveedorId] = useState("");
  const [productoId, setProductoId] = useState("");
  const [expandido, setExpandido] = useState<string | null>(null);

  const proveedores = useProveedores();
  const productos = useProductos();
  const previsualizar = usePrevisualizarPdf();

  const core = useCore();
  const filtroCuadre: FiltroCuadre = useMemo(
    () => ({
      desde: filtros.desde,
      hasta: filtros.hasta,
      busqueda: filtros.busqueda,
      ...(proveedorId ? { proveedorId } : {}),
      ...(productoId ? { productoId } : {}),
    }),
    [filtros.desde, filtros.hasta, filtros.busqueda, proveedorId, productoId],
  );
  const consulta = useCuadre(filtroCuadre);
  /** El reporte se pide al exportar: lo arma el backend con todo el filtro. */
  const pedirReporte = async () =>
    construirReporte(await core.inventario.movimientosCuadre(filtroCuadre), filtros);

  const { resumen } = consulta;
  // Lo que no se mide en galones (el aceite, en cajas), aparte y solo si hay en el filtro.
  const otrasUnidades = (cifra: "comprado" | "vendido" | "disponible") =>
    textoOtrasUnidades(
      resumen.otros.map((otro) => ({ producto: otro.producto, unidad: otro.unidad, cantidad: otro[cifra] })),
    );
  // Igual, con los lotes de cada producto: el conteo de la tarjeta es solo de galones.
  const otrasUnidadesConLotes = (cifra: "comprado" | "disponible", lotes: "lotes" | "lotesConExistencia") =>
    resumen.otros.length === 0
      ? undefined
      : resumen.otros
          .map((otro) => {
            const texto = `${otro.producto}: ${formatearCantidad(otro[cifra], otro.unidad)}`;
            return otro[lotes] > 0 ? `${texto} en ${contarLotes(otro[lotes])}` : texto;
          })
          .join(SEPARADOR_UNIDADES);
  // Si hay otras unidades, el conteo dice que es de galones para no leerse como el total.
  const deGalones = resumen.otros.length > 0 ? " de galones" : "";
  // `consulta.data` es referencialmente estable en TanStack Query; el `?? []`
  // suelto crearía un array nuevo por render y anularía el `useMemo` de abajo.
  const cuadres = useMemo(() => consulta.data ?? [], [consulta.data]);

  return (
    <>
      <EncabezadoPagina
        titulo="Cuadre de galones"
        descripcion="Entradas por lote y salidas por venta. La diferencia debe ser cero: si no lo es, el lote se movió fuera del registro de ventas."
        acciones={
          <MenuExportar
            deshabilitado={cuadres.length === 0}
            alElegirPdf={() => {
              // Título y nombre de archivo no dependen de las filas: se conocen antes de pedirlas.
              const datos = { titulo: "Cuadre de galones cargados", desde: filtros.desde, hasta: filtros.hasta, slug: SLUG_REPORTE };
              previsualizar.abrir({
                titulo: datos.titulo,
                nombreArchivo: nombreArchivoReporte(datos),
                // jspdf solo se descarga cuando alguien exporta.
                construir: async () => {
                  const [reporte, { construirDocumentoPdf }] = await Promise.all([
                    pedirReporte(),
                    import("../../../shared/utiles/exportarPdf"),
                  ]);
                  return construirDocumentoPdf(reporte);
                },
              });
            }}
            alElegirExcel={async () => {
              const [reporte, { exportarReporteExcel }] = await Promise.all([
                pedirReporte(),
                import("../../../shared/utiles/exportarExcel"),
              ]);
              await exportarReporteExcel(reporte);
            }}
          />
        }
      />

      <Box
        sx={{
          mb: 3,
          display: "grid",
          gap: "1px",
          overflow: "hidden",
          borderRadius: 4,
          border: 1,
          borderColor: "divider",
          bgcolor: "divider",
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" },
        }}
      >
        {/* Galones (solo productos en galones); lo demás, aparte y solo si hay en el filtro. */}
        <Totalizador
          etiqueta="Total comprado"
          valor={formatearCantidad(resumen.totalComprado, "gal")}
          secundario={otrasUnidadesConLotes("comprado", "lotes")}
          nota={`${contarLotes(resumen.lotes)}${deGalones}`}
        />
        <Totalizador
          etiqueta="Total despachado"
          valor={formatearCantidad(resumen.totalVendido, "gal")}
          secundario={otrasUnidades("vendido")}
          nota={
            resumen.totalComprado > 0
              ? `${formatearPorcentaje(resumen.porcentajeDespachado)} de lo comprado`
              : undefined
          }
        />
        <Totalizador
          etiqueta="Existencia actual"
          valor={formatearCantidad(resumen.totalDisponible, "gal")}
          secundario={otrasUnidadesConLotes("disponible", "lotesConExistencia")}
          nota={
            resumen.lotesConExistencia > 0
              ? `En ${contarLotes(resumen.lotesConExistencia)}${deGalones}`
              : `Ningún lote${deGalones} con existencia`
          }
        />
        <Totalizador
          etiqueta="Lotes descuadrados"
          valor={String(resumen.lotesDescuadrados)}
          nota={`De ${contarLotes(resumen.lotesTotal)} en el periodo`}
          alerta={resumen.lotesDescuadrados > 0}
        />
      </Box>

      {resumen.lotesDescuadrados > 0 && (
        <Alerta tipo="advertencia" sx={{ mb: 3 }} titulo="Hay lotes que no cuadran">
          En {contarLotes(resumen.lotesDescuadrados)}, la existencia disponible no
          coincide con lo comprado menos lo vendido. Revisa si se editaron
          cantidades a mano en la base de datos.
        </Alerta>
      )}

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={() => {
          reiniciar();
          setProveedorId("");
          setProductoId("");
        }}
        marcadorBusqueda="Factura, proveedor o producto…"
      >
        <Box>
          <Etiqueta htmlFor="cuadre-proveedor">Proveedor</Etiqueta>
          <Selector
            id="cuadre-proveedor"
            marcador="Todos"
            marcadorSeleccionable
            value={proveedorId}
            opciones={(proveedores.data ?? []).map((proveedor) => ({
              valor: proveedor.id,
              etiqueta: proveedor.nombre,
            }))}
            onChange={(evento) => setProveedorId(evento.target.value)}
          />
        </Box>

        <Box>
          <Etiqueta htmlFor="cuadre-producto">Producto</Etiqueta>
          <Selector
            id="cuadre-producto"
            marcador="Todos"
            marcadorSeleccionable
            value={productoId}
            opciones={(productos.data ?? []).map((producto) => ({
              valor: producto.id,
              etiqueta: producto.nombre,
            }))}
            onChange={(evento) => setProductoId(evento.target.value)}
          />
        </Box>
      </BarraFiltros>

      <EstadoConsulta
        consulta={consulta}
        anuncio={contarLotes}
        datos={cuadres}
        vacio={
          <Box sx={{ borderRadius: 4, border: 1, borderColor: "divider", bgcolor: "background.paper" }}>
            <EstadoVacio
              icono={<Scale size={24} aria-hidden />}
              titulo="No hay lotes en este periodo"
              descripcion="Ajusta el rango de fechas para ver el movimiento de inventario."
            />
          </Box>
        }
      >
        {(items) => (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {items.map((cuadre) => (
              <FichaCuadre
                key={cuadre.lote.id}
                cuadre={cuadre}
                abierto={expandido === cuadre.lote.id}
                alAlternar={() =>
                  setExpandido((actual) =>
                    actual === cuadre.lote.id ? null : cuadre.lote.id,
                  )
                }
              />
            ))}
          </Box>
        )}
      </EstadoConsulta>

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />
    </>
  );
}

function FichaCuadre({
  cuadre,
  abierto,
  alAlternar,
}: {
  cuadre: CuadreLote;
  abierto: boolean;
  alAlternar: () => void;
}) {
  const { lote } = cuadre;
  // El porcentaje lo calcula el backend; la barra solo lo acota a su ancho.
  const consumido = Math.min(100, Math.max(0, cuadre.porcentajeDespachado));
  const unidad = unidadDe(lote.producto?.unidad);

  return (
    <Box
      component="section"
      sx={{
        overflow: "hidden",
        borderRadius: 4,
        border: 1,
        borderColor: cuadre.cuadra ? "divider" : "error.300",
        bgcolor: "background.paper",
      }}
    >
      <Box
        component="button"
        type="button"
        onClick={alAlternar}
        aria-expanded={abierto}
        sx={{
          display: "flex",
          width: "100%",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
          px: 2.5,
          py: 2,
          textAlign: "left",
          bgcolor: "transparent",
          border: 0,
          cursor: "pointer",
          font: "inherit",
          color: "inherit",
          transition: "background-color 150ms",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <Box
          component="span"
          sx={{
            display: "inline-flex",
            flexShrink: 0,
            color: "text.disabled",
            transition: "transform 150ms",
            transform: abierto ? "rotate(180deg)" : "none",
          }}
        >
          <ChevronDown size={20} aria-hidden />
        </Box>

        <Box sx={{ minWidth: 192, flex: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 500, color: "text.primary" }}>
            {lote.producto?.nombre ?? "Producto"} ·{" "}
            {lote.proveedor?.nombre ?? "Proveedor"}
          </Typography>
          <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
            {formatearFecha(lote.fecha)}
            {lote.numeroFactura ? ` · Factura ${lote.numeroFactura}` : ""}
          </Typography>
        </Box>

        <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", columnGap: 3, rowGap: 1 }}>
          <Cifra etiqueta="Comprado" valor={formatearCantidad(lote.cantidadComprada, unidad)} />
          <Cifra etiqueta="Vendido" valor={formatearCantidad(cuadre.totalVendido, unidad)} />
          <Cifra etiqueta="Disponible" valor={formatearCantidad(cuadre.disponible, unidad)} />
          {cuadre.cuadra ? (
            <Insignia color="exito">Cuadra</Insignia>
          ) : (
            <Insignia color="error" icono={<TriangleAlert size={14} />}>
              Dif. {formatearCantidad(cuadre.diferencia, unidad)}
            </Insignia>
          )}
        </Stack>
      </Box>

      <Box sx={{ px: 2.5, pb: 2 }}>
        <Box
          sx={{
            height: 6,
            width: "100%",
            overflow: "hidden",
            borderRadius: 999,
            bgcolor: (tema) => (tema.palette.mode === "light" ? "grey.100" : "grey.800"),
          }}
          role="img"
          aria-label={`${formatearPorcentaje(cuadre.porcentajeDespachado)} del lote despachado`}
        >
          <Box
            sx={{
              height: "100%",
              borderRadius: 999,
              bgcolor: "primary.500",
              transition: "width 200ms",
              width: `${consumido}%`,
            }}
          />
        </Box>
      </Box>

      {abierto && <SalidasDeLote cuadre={cuadre} unidad={unidad} />}
    </Box>
  );
}

/** Las ventas de un lote: se piden al abrirlo, no todas de entrada. */
function SalidasDeLote({ cuadre, unidad }: { cuadre: CuadreLote; unidad: Unidad }) {
  const consulta = useVentasDeLote(cuadre.lote.id);

  return (
    <Box sx={{ borderTop: 1, borderColor: "divider", bgcolor: "action.hover", p: { xs: 2, sm: 2.5 } }}>
      <Typography component="h3" sx={{ mb: 1.5, fontSize: 14, fontWeight: 500, color: "text.secondary" }}>
        Salidas de este lote{consulta.data ? ` (${consulta.data.length})` : ""}
      </Typography>

      <EstadoConsulta
        consulta={consulta}
        datos={consulta.data}
        anuncio={(n) => (n === 1 ? "1 salida" : `${n} salidas`)}
        vacio={
          <Typography
            sx={{
              borderRadius: 3,
              border: 1,
              borderStyle: "dashed",
              borderColor: "divider",
              px: 2,
              py: 3,
              textAlign: "center",
              fontSize: 14,
              color: "text.secondary",
            }}
          >
            Este lote todavía no tiene ventas asociadas.
          </Typography>
        }
      >
        {(ventas) => (
          <Tabla>
            <Cabecera>
              <Fila>
                <Celda cabecera>Fecha</Celda>
                <Celda cabecera>Cliente</Celda>
                <Celda cabecera>Factura</Celda>
                <Celda cabecera alineacion="derecha">Cantidad</Celda>
                <Celda cabecera alineacion="derecha">Precio</Celda>
                <Celda cabecera alineacion="derecha">Total</Celda>
                <Celda cabecera alineacion="derecha">Saldo</Celda>
              </Fila>
            </Cabecera>
            <Cuerpo>
              {ventas.map((venta) => (
                <Fila key={venta.id}>
                  <Celda sx={{ whiteSpace: "nowrap" }}>{formatearFecha(venta.fecha)}</Celda>
                  <Celda>{venta.cliente?.nombre ?? "—"}</Celda>
                  <Celda>{venta.numeroFactura ?? "—"}</Celda>
                  <CeldaNumero>{formatearCantidad(venta.cantidad, unidad)}</CeldaNumero>
                  <CeldaNumero>{formatearMonto(venta.precioUnitario)}</CeldaNumero>
                  <CeldaNumero destacado>{formatearMonto(venta.valorTotal)}</CeldaNumero>
                  <CeldaNumero>{formatearMonto(venta.saldoPendiente)}</CeldaNumero>
                </Fila>
              ))}
              {/* Totales del backend (todas las ventas del lote), no de sumar estas filas. */}
              <Fila sx={{ bgcolor: "action.hover" }}>
                <Celda colSpan={3} sx={{ fontWeight: 500 }}>
                  Totales
                </Celda>
                <CeldaNumero destacado>{formatearCantidad(cuadre.totalVendido, unidad)}</CeldaNumero>
                <Celda />
                <CeldaNumero destacado>{formatearMonto(cuadre.totalFacturado)}</CeldaNumero>
                <Celda />
              </Fila>
            </Cuerpo>
          </Tabla>
        )}
      </EstadoConsulta>
    </Box>
  );
}

/**
 * Cifra de resumen sin ícono ni tarjeta propia: el color se reserva para
 * cuando el número exige atención, no para decorar cada cifra por igual.
 */
function Totalizador({
  etiqueta,
  valor,
  secundario,
  nota,
  alerta = false,
}: {
  etiqueta: string;
  valor: string;
  /** Cifra aparte bajo el valor, p. ej. «Aceite: 10 cajas». */
  secundario?: string;
  nota?: string;
  alerta?: boolean;
}) {
  return (
    <Box sx={{ bgcolor: "background.paper", p: 2.5 }}>
      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{etiqueta}</Typography>
      <Typography
        sx={{
          mt: 0.5,
          fontSize: 22,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          color: alerta ? "error.main" : "text.primary",
        }}
      >
        {valor}
      </Typography>
      {secundario && (
        <Typography sx={{ fontSize: 13, fontWeight: 500, fontVariantNumeric: "tabular-nums", color: "text.secondary" }}>
          {secundario}
        </Typography>
      )}
      {nota && (
        <Typography sx={{ mt: 0.25, fontSize: 12, color: "text.secondary" }}>{nota}</Typography>
      )}
    </Box>
  );
}

function Cifra({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <Box sx={{ textAlign: "right" }}>
      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{etiqueta}</Typography>
      <Typography sx={{ fontSize: 14, fontWeight: 500, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>
        {valor}
      </Typography>
    </Box>
  );
}
