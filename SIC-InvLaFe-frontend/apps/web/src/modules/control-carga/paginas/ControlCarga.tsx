import {
  MODULOS,
  formatearCantidad,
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
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  ModalConfirmacion,
  Selector,
  Subtexto,
  Tabla,
  TarjetaMetrica,
  useAccion,
  usePuede,
  useModal,
} from "../../../shared/ui";
import {
  fechaISOaDate,
  nombreArchivoReporte,
  type ReporteExportable,
} from "../../../shared/utiles/reportes";
import { ModalNuevaVenta } from "../../ventas/componentes/ModalNuevaVenta";

/** Identificador del reporte en el nombre del archivo exportado. */
const SLUG_REPORTE = "control-carga";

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
  const consulta = useVentas(filtroVentas);
  // Las tarjetas salen del backend, con todas las ventas del filtro (la lista tiene tope).
  const resumen = useResumenVentas(filtroVentas);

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
  function construirReporte({ filas, totales: totalesReporte }: ReporteCarga): ReporteExportable {
    return {
      ...datosReporte,
      columnas: [
        { encabezado: "Fecha", tipo: "fecha" },
        { encabezado: "Cliente", tipo: "texto" },
        { encabezado: "# Factura", tipo: "texto" },
        { encabezado: "Detalle (barriles)", tipo: "texto" },
        { encabezado: "Precio", tipo: "moneda" },
        { encabezado: "Regular", tipo: "cantidad" },
        { encabezado: "Diesel", tipo: "cantidad" },
        { encabezado: "Kero", tipo: "cantidad" },
        { encabezado: "Val. lubricante", tipo: "moneda" },
        { encabezado: "Val. combustible", tipo: "moneda" },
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
        f.regular > 0 ? f.regular : null,
        f.diesel > 0 ? f.diesel : null,
        f.kero > 0 ? f.kero : null,
        f.valorLubricante > 0 ? f.valorLubricante : null,
        f.valorCombustible > 0 ? f.valorCombustible : null,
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
        null,
        null,
        null,
        totalesReporte.lubricante,
        totalesReporte.combustible,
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

      <Box sx={{ mb: 3, display: "grid", gap: 2, gridTemplateColumns: { sm: "repeat(3, 1fr)" } }}>
        <TarjetaMetrica
          icono={<Fuel size={20} aria-hidden />}
          etiqueta="Galones despachados"
          valor={formatearCantidad(totales?.galones ?? 0)}
          nota={`${totales?.ventas ?? 0} venta(s) en el periodo`}
        />
        <TarjetaMetrica
          icono={<TrendingUp size={20} aria-hidden />}
          etiqueta="Total facturado"
          valor={formatearMonto(totales?.facturado ?? 0)}
          nota={`${totales?.clientesAtendidos ?? 0} cliente(s) atendido(s)`}
          tono="exito"
        />
        <TarjetaMetrica
          icono={<Coins size={20} aria-hidden />}
          etiqueta="Por cobrar"
          valor={formatearMonto(totales?.porCobrar ?? 0)}
          nota={`${totales?.ventasConSaldo ?? 0} venta(s) con saldo`}
          tono={(totales?.porCobrar ?? 0) > 0 ? "advertencia" : "exito"}
        />
      </Box>

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={() => {
          reiniciar();
          setClienteId("");
        }}
        marcadorBusqueda="Cliente, factura o producto…"
      >
        <Box>
          <Etiqueta htmlFor="filtro-cliente">Cliente</Etiqueta>
          <Selector
            id="filtro-cliente"
            marcador="Todos"
            value={clienteId}
            opciones={(clientes.data ?? []).map((cliente) => ({
              valor: cliente.id,
              etiqueta: cliente.nombre,
            }))}
            onChange={(evento) => setClienteId(evento.target.value)}
          />
        </Box>
      </BarraFiltros>

      <Tabla anchoMinimo="lg">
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
            columnas={permisos.eliminar ? 9 : 8}
            anuncio={(n) => (n === 1 ? "1 venta" : `${n} ventas`)}
            datos={ventas}
            vacio={
              <Fila>
                <Celda colSpan={permisos.eliminar ? 9 : 8}>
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
                </Celda>
              </Fila>
            }
          >
            {(items) =>
              items.map((venta) => (
                <Fila key={venta.id}>
                  <Celda sx={{ whiteSpace: "nowrap" }}>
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
                  <Celda>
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
                  </Celda>
                  <CeldaNumero>{formatearCantidad(venta.cantidad)}</CeldaNumero>
                  <CeldaNumero>{formatearMonto(venta.precioUnitario)}</CeldaNumero>
                  <CeldaNumero destacado>
                    {formatearMonto(venta.valorTotal)}
                  </CeldaNumero>
                  <CeldaNumero>{formatearMonto(venta.saldoPendiente)}</CeldaNumero>
                  <Celda>
                    <InsigniaCobro estado={venta.estadoCobro} />
                  </Celda>
                  {permisos.eliminar && (
                    <Celda alineacion="derecha">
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
          Se eliminará la venta y los galones volverán al lote de origen. Solo es
          posible si la venta todavía no tiene abonos del cliente.
        </Typography>
      </ModalConfirmacion>

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />
    </>
  );
}
