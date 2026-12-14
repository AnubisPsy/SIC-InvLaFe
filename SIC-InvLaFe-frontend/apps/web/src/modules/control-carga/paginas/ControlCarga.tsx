import {
  MODULOS,
  formatearCantidad,
  textoOtrasUnidades,
  unidadDe,
  formatearFecha,
  formatearMonto,
  type FiltroVentas,
  type ReporteCarga,
} from "@invlafe/core";
import {
  useAnularVenta,
  useClientes,
  useCore,
  useResumenVentas,
  useVentas,
} from "@invlafe/query";
import { Box, Typography } from "@mui/material";
import { Coins, Fuel, Plus, Trash2, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { BarraFiltros, useFiltros } from "../../../shared/componentes/BarraFiltros";
import { InsigniaCobro } from "../../../shared/componentes/Estados";
import { MenuExportar } from "../../../shared/componentes/MenuExportar";
import {
  ModalVistaPreviaPdf,
  usePrevisualizarPdf,
} from "../../../shared/componentes/ModalVistaPreviaPdf";
import {
  Boton,
  Cabecera,
  Celda,
  CeldaNumero,
  Cuerpo,
  EncabezadoPagina,
  EsqueletoMetricas,
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  FilaEstadoTabla,
  ModalConfirmacion,
  Selector,
  Subtexto,
  Tabla,
  TarjetaMetrica,
  VacioSinCoincidencias,
  useAccion,
  usePuede,
  useModal,
  useRetardo,
  type ColumnaEsqueleto,
} from "../../../shared/ui";
import {
  fechaISOaDate,
  nombreArchivoReporte,
  type ReporteExportable,
} from "../../../shared/utiles/reportes";
import { ModalNuevaVenta } from "../../ventas/componentes/ModalNuevaVenta";

/** Identificador del reporte en el nombre del archivo exportado. */
const SLUG_REPORTE = "control-carga";

/** Forma del esqueleto de la tabla: la alineación y el ancho de cada columna. */
const COLUMNAS: ColumnaEsqueleto[] = [
  {},
  {},
  {},
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { ancho: "64px" },
];
const COLUMNA_ACCIONES: ColumnaEsqueleto = { alineacion: "derecha", ancho: "88px" };

export function ControlCarga() {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [clienteId, setClienteId] = useState("");
  const [ventaAAnular, setVentaAAnular] = useState<string | null>(null);

  const permisos = usePuede(MODULOS.CONTROL_CARGA);
  const modalVenta = useModal();
  const clientes = useClientes();
  const anular = useAccion(useAnularVenta(), { exito: "Venta anulada" });
  const previsualizar = usePrevisualizarPdf();

  // El error se borra al cerrar: al abrir otra venta no debe verse el de antes.
  const cerrarAnular = () => {
    setVentaAAnular(null);
    anular.reiniciar();
  };

  const core = useCore();
  const filtroVentas: FiltroVentas = useMemo(
    () => ({
      desde: filtros.desde,
      hasta: filtros.hasta,
      busqueda: filtros.busqueda,
      ...(clienteId ? { clienteId } : {}),
    }),
    [filtros.desde, filtros.hasta, filtros.busqueda, clienteId],
  );
  // La búsqueda y el cliente acotan; las fechas siempre están.
  const hayFiltros = Boolean(filtros.busqueda.trim() || clienteId);
  function limpiarFiltros() {
    reiniciar();
    setClienteId("");
  }

  const consulta = useVentas(filtroVentas);
  // Las tarjetas salen del backend, con todas las ventas del filtro (la lista tiene tope).
  const resumen = useResumenVentas(filtroVentas);
  // Sin resumen todavía, las cifras serían «0 gal / LPS 0.00»: un dato falso,
  // no una carga. Se reserva su sitio y el esqueleto aparece si tarda.
  const resumenPendiente = resumen.isPending;
  const verEsqueletoResumen = useRetardo(resumenPendiente);

  // `consulta.data` es referencialmente estable en TanStack Query; el `?? []`
  // suelto crearía un array nuevo por render.
  const ventas = useMemo(() => consulta.data ?? [], [consulta.data]);
  const totales = resumen.data;

  // Título, periodo y nombre de archivo: no dependen de las filas del reporte.
  const datosReporte = { titulo: "Control de carga", desde: filtros.desde, hasta: filtros.hasta, slug: SLUG_REPORTE };

  /**
   * El reporte (una fila por factura, como la hoja del negocio) lo arma el
   * backend con todas las ventas del filtro; se pide solo al exportar.
   */
  function construirReporte({ productos, categorias, filas, totales: totalesReporte }: ReporteCarga): ReporteExportable {
    return {
      ...datosReporte,
      columnas: [
        { encabezado: "Fecha", tipo: "fecha" },
        { encabezado: "Cliente", tipo: "texto" },
        { encabezado: "# Factura", tipo: "texto" },
        { encabezado: "Detalle (barriles)", tipo: "texto" },
        { encabezado: "Precio", tipo: "moneda" },
        // Una columna por producto despachado en el filtro, con su unidad: sin nombres fijos.
        ...productos.map((producto) => ({ encabezado: producto.nombre, tipo: "cantidad" as const, unidad: producto.unidad })),
        { encabezado: "Val. lubricante", tipo: "moneda" },
        { encabezado: "Val. combustible", tipo: "moneda" },
        // Una columna de valor por cada categoría nueva con ventas en el filtro.
        ...categorias.map((categoria) => ({ encabezado: `Val. ${categoria.nombre}`, tipo: "moneda" as const })),
        { encabezado: "Total", tipo: "moneda" },
        { encabezado: "Total abonado", tipo: "moneda" },
        { encabezado: "Saldo pendiente", tipo: "moneda" },
      ],
      filas: filas.map((f) => [
        fechaISOaDate(f.fecha),
        f.cliente?.nombre ?? "—",
        f.numeroFactura ?? "—",
        f.detalle ?? "—",
        f.precio,
        ...productos.map((producto) => f.cantidades[producto.id] || null),
        f.valorLubricante > 0 ? f.valorLubricante : null,
        f.valorCombustible > 0 ? f.valorCombustible : null,
        ...categorias.map((categoria) => f.valoresCategoria[categoria.id] || null),
        f.total,
        f.totalAbonado,
        f.saldo,
      ]),
      totales: [
        "Totales",
        "",
        "",
        "",
        null,
        ...productos.map(() => null),
        totalesReporte.lubricante,
        totalesReporte.combustible,
        ...categorias.map((categoria) => totalesReporte.porCategoria[categoria.id] ?? 0),
        totalesReporte.total,
        totalesReporte.totalAbonado,
        null,
      ],
    };
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Despachos"
        descripcion="Cada venta descuenta del lote seleccionado y deja el saldo pendiente a nombre del cliente."
        acciones={
          <Box sx={{ display: "flex", gap: 1 }}>
            <MenuExportar
              deshabilitado={!totales || totales.ventas === 0}
              alElegirPdf={() => {
                previsualizar.abrir({
                  titulo: datosReporte.titulo,
                  nombreArchivo: nombreArchivoReporte(datosReporte),
                  // jspdf solo se descarga cuando alguien exporta.
                  construir: async () => {
                    const [{ construirDocumentoPdf }, reporte] = await Promise.all([
                      import("../../../shared/utiles/exportarPdf"),
                      core.ventas.reporteCarga(filtroVentas),
                    ]);
                    return construirDocumentoPdf(construirReporte(reporte));
                  },
                });
              }}
              alElegirExcel={async () => {
                const [{ exportarReporteExcel }, reporte] = await Promise.all([
                  import("../../../shared/utiles/exportarExcel"),
                  core.ventas.reporteCarga(filtroVentas),
                ]);
                await exportarReporteExcel(construirReporte(reporte));
              }}
            />
            {permisos.crear && (
              <Boton
                onClick={modalVenta.abrir}
                iconoInicio={<Plus size={16} aria-hidden />}
              >
                Registrar carga
              </Boton>
            )}
          </Box>
        }
      />

      <Box
        sx={{ mb: 3, display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}
        aria-busy={resumenPendiente}
      >
        {resumenPendiente || !totales ? (
          <Box sx={{ display: "contents", "& > *": { visibility: verEsqueletoResumen ? "visible" : "hidden" } }}>
            <EsqueletoMetricas cantidad={3} />
          </Box>
        ) : (
          <>
            <TarjetaMetrica
              icono={<Fuel size={20} aria-hidden />}
              etiqueta="Galones despachados"
              valor={formatearCantidad(totales.galones, "gal")}
              // Lo que no se mide en galones (el aceite, en cajas) va aparte, y solo si hay en el filtro.
              secundario={textoOtrasUnidades(totales.otros)}
              nota={`${totales.ventas} venta(s) en el periodo`}
            />
            <TarjetaMetrica
              icono={<TrendingUp size={20} aria-hidden />}
              etiqueta="Total facturado"
              valor={formatearMonto(totales.facturado)}
              nota={`${totales.clientesAtendidos} cliente(s) atendido(s)`}
              tono="exito"
            />
            <TarjetaMetrica
              icono={<Coins size={20} aria-hidden />}
              etiqueta="Por cobrar"
              valor={formatearMonto(totales.porCobrar)}
              nota={`${totales.ventasConSaldo} venta(s) con saldo`}
              tono={totales.porCobrar > 0 ? "advertencia" : "exito"}
            />
          </>
        )}
      </Box>

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={limpiarFiltros}
        marcadorBusqueda="Cliente, factura o producto…"
      >
        <Box>
          <Etiqueta htmlFor="filtro-cliente">Cliente</Etiqueta>
          <Selector
            id="filtro-cliente"
            marcador="Todos"
            marcadorSeleccionable
            value={clienteId}
            opciones={(clientes.data ?? []).map((cliente) => ({
              valor: cliente.id,
              etiqueta: cliente.nombre,
            }))}
            onChange={(evento) => setClienteId(evento.target.value)}
          />
        </Box>
      </BarraFiltros>

      {/* En el teléfono, cada venta es una tarjeta con el cliente de título. */}
      <Tabla anchoMinimo="lg" apilarEnMovil etiqueta="Ventas del periodo">
        <Cabecera>
          <Fila>
            <Celda cabecera>Fecha</Celda>
            <Celda cabecera>Cliente</Celda>
            <Celda cabecera>Producto</Celda>
            <Celda cabecera alineacion="derecha">Cantidad</Celda>
            <Celda cabecera alineacion="derecha">Precio</Celda>
            <Celda cabecera alineacion="derecha">Total</Celda>
            <Celda cabecera alineacion="derecha">Saldo</Celda>
            <Celda cabecera>Cobro</Celda>
            {permisos.eliminar && <Celda cabecera alineacion="derecha">Acciones</Celda>}
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={permisos.eliminar ? [...COLUMNAS, COLUMNA_ACCIONES] : COLUMNAS}
            anuncio={(n) => (n === 1 ? "1 venta" : `${n} ventas`)}
            datos={ventas}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo="Ninguna venta coincide con los filtros"
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<Fuel size={24} aria-hidden />}
                    titulo="No hay cargas registradas"
                    descripcion="Ajusta el rango de fechas o registra la primera venta del periodo."
                    accion={
                      permisos.crear && (
                        <Boton
                          onClick={modalVenta.abrir}
                          iconoInicio={<Plus size={16} aria-hidden />}
                        >
                          Registrar carga
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((venta) => (
                <Fila key={venta.id}>
                  <Celda etiqueta="Fecha" sx={{ whiteSpace: "nowrap" }}>
                    {formatearFecha(venta.fecha)}
                  </Celda>
                  {/*
                    La factura de la venta y el lote de origen bajan a una
                    segunda línea de su celda: son datos de apoyo y no merecen
                    una columna que empuje la tabla fuera de la pantalla.
                  */}
                  <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                    {venta.cliente?.nombre ?? "—"}
                    <Subtexto>
                      {venta.numeroFactura
                        ? `Factura ${venta.numeroFactura}`
                        : "Sin nº de factura"}
                    </Subtexto>
                  </Celda>
                  <Celda etiqueta="Producto">
                    {/* Un solo bloque: en la tarjeta va entero a la derecha de su etiqueta. */}
                    <Box component="span" sx={{ display: "block" }}>
                      {venta.lote?.producto?.nombre ?? "—"}
                      {venta.lote && (
                        <Subtexto>
                          Lote {formatearFecha(venta.lote.fecha)}
                          {venta.lote.numeroFactura
                            ? ` · ${venta.lote.numeroFactura}`
                            : ""}
                        </Subtexto>
                      )}
                      {venta.detalle && <Subtexto>Barriles: {venta.detalle}</Subtexto>}
                    </Box>
                  </Celda>
                  <CeldaNumero etiqueta="Cantidad">{formatearCantidad(venta.cantidad, unidadDe(venta.lote?.producto?.unidad))}</CeldaNumero>
                  <CeldaNumero etiqueta="Precio">{formatearMonto(venta.precioUnitario)}</CeldaNumero>
                  <CeldaNumero etiqueta="Total" destacado>
                    {formatearMonto(venta.valorTotal)}
                  </CeldaNumero>
                  <CeldaNumero etiqueta="Saldo">{formatearMonto(venta.saldoPendiente)}</CeldaNumero>
                  <Celda etiqueta="Cobro">
                    <InsigniaCobro estado={venta.estadoCobro} />
                  </Celda>
                  {permisos.eliminar && (
                    // Etiqueta vacía: en la tarjeta, el botón va solo, a la derecha.
                    <Celda etiqueta="" alineacion="derecha">
                      <Boton
                        variante="fantasma"
                        tamano="sm"
                        aria-label={`Anular venta del ${formatearFecha(venta.fecha)}`}
                        onClick={() => setVentaAAnular(venta.id)}
                        iconoInicio={
                          <Box component="span" sx={{ display: "flex", color: "error.500" }}>
                            <Trash2 size={16} aria-hidden />
                          </Box>
                        }
                      >
                        Anular
                      </Boton>
                    </Celda>
                  )}
                </Fila>
              ))
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalNuevaVenta abierto={modalVenta.abierto} alCerrar={modalVenta.cerrar} />

      <ModalConfirmacion
        abierto={Boolean(ventaAAnular)}
        alCerrar={cerrarAnular}
        titulo="Anular venta"
        tituloError="No se pudo anular la venta"
        textoConfirmar="Anular venta"
        guardando={anular.guardando}
        error={anular.error}
        alConfirmar={() => {
          if (ventaAAnular) anular.ejecutar(ventaAAnular, { alExito: cerrarAnular });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará la venta y la cantidad volverá al lote de origen. Solo es
          posible si la venta todavía no tiene abonos del cliente.
        </Typography>
      </ModalConfirmacion>

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />
    </>
  );
}
