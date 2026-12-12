import {
  MODULOS,
  MOVIMIENTOS_CLIENTE_VACIOS,
  formatearFecha,
  formatearMonto,
  formatearPorcentaje,
  type FiltroVentas,
  type VentaDetalle,
} from "@invlafe/core";
import {
  useClientes,
  useCobrosPorCliente,
  useMovimientosCliente,
  useResumenVentas,
  useVentas,
} from "@invlafe/query";
import { Box, Typography } from "@mui/material";
import { CheckCircle2, ChevronDown, ChevronUp, HandCoins, Users, Wallet } from "lucide-react";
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
  Casilla,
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
  Selector,
  Subtexto,
  Tabla,
  Tarjeta,
  TarjetaMetrica,
  VacioSinCoincidencias,
  usePuede,
  useRetardo,
  type ColumnaEsqueleto,
} from "../../../shared/ui";
import {
  fechaISOaDate,
  nombreArchivoReporte,
  type ReporteExportable,
} from "../../../shared/utiles/reportes";
import { ModalAbonoCliente } from "../componentes/ModalAbonoCliente";

/** Cuántos clientes se muestran antes de tener que pedir "ver todos". */
const LIMITE_DEUDA_VISIBLE = 6;

/** Forma del esqueleto de la tabla: la alineación y el ancho de cada columna. */
const COLUMNAS: ColumnaEsqueleto[] = [
  {},
  {},
  {},
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { ancho: "72px" },
  { alineacion: "derecha", ancho: "96px" },
];

export function Cobros() {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [clienteId, setClienteId] = useState("");
  const [incluirSaldadas, setIncluirSaldadas] = useState(false);
  const [ventaEnCobro, setVentaEnCobro] = useState<VentaDetalle | null>(null);
  const [verTodaLaDeuda, setVerTodaLaDeuda] = useState(false);

  const permisos = usePuede(MODULOS.COBRO_CLIENTES);
  const clientes = useClientes();
  const previsualizar = usePrevisualizarPdf();

  // Periodo, cliente y búsqueda: lo que acota. Las tarjetas y la deuda por
  // cliente usan solo esto; «Incluir ventas saldadas» afecta solo a la lista.
  const filtroTarjetas: FiltroVentas = useMemo(
    () => ({
      desde: filtros.desde,
      hasta: filtros.hasta,
      busqueda: filtros.busqueda,
      ...(clienteId ? { clienteId } : {}),
    }),
    [filtros.desde, filtros.hasta, filtros.busqueda, clienteId],
  );
  // Por defecto la pantalla es de deudas: las ventas ya cobradas solo
  // estorban en la lista salvo que se pidan explícitamente.
  const filtroLista: FiltroVentas = incluirSaldadas
    ? filtroTarjetas
    : { ...filtroTarjetas, soloConSaldo: true };
  const hayFiltros = Boolean(filtros.busqueda.trim() || clienteId);
  function limpiarFiltros() {
    reiniciar();
    setClienteId("");
    setIncluirSaldadas(false);
  }

  const consulta = useVentas(filtroLista);
  // Tarjetas y deuda por cliente: las calcula el backend sobre todas las
  // ventas del filtro, no sobre la lista visible (que tiene tope).
  const consultaResumen = useResumenVentas(filtroTarjetas);
  const consultaDeuda = useCobrosPorCliente(filtroTarjetas);
  // Sin resumen todavía, las cifras serían «LPS 0.00»: un dato falso, no una
  // carga. Se reserva su sitio y el esqueleto aparece si tarda.
  const resumenPendiente = consultaResumen.isPending;
  const verEsqueletoResumen = useRetardo(resumenPendiente);

  // `consulta.data` es referencialmente estable en TanStack Query; el `?? []`
  // suelto crearía un array nuevo por render.
  const ventas = useMemo(() => consulta.data ?? [], [consulta.data]);

  // Ya viene ordenado de mayor a menor saldo: el deudor más grande siempre
  // encabeza la lista, sin importar cuántos clientes con crédito haya.
  const resumen = useMemo(() => consultaDeuda.data ?? [], [consultaDeuda.data]);
  const resumenVisible = verTodaLaDeuda ? resumen : resumen.slice(0, LIMITE_DEUDA_VISIBLE);

  const totales = consultaResumen.data;

  const ventaActiva = ventaEnCobro
    ? (ventas.find((venta) => venta.id === ventaEnCobro.id) ?? ventaEnCobro)
    : null;

  // El reporte es el ledger completo (ventas + abonos), independiente de si
  // "Incluir ventas saldadas" está marcado en la tabla operativa.
  const movimientos = useMovimientosCliente(filtroTarjetas);
  const reporte = movimientos.data ?? MOVIMIENTOS_CLIENTE_VACIOS;
  const filasReporte = reporte.filas;

  function construirReporte(): ReporteExportable {
    const totalesReporte = reporte.totales;

    return {
      titulo: "Cobro a clientes",
      desde: filtros.desde,
      hasta: filtros.hasta,
      slug: "cobro-clientes",
      columnas: [
        { encabezado: "Fecha", tipo: "fecha" },
        { encabezado: "Cliente", tipo: "texto" },
        { encabezado: "# Factura", tipo: "texto" },
        // Cada venta es de un producto: la cantidad va con su unidad (gal, cajas).
        { encabezado: "Cantidad", tipo: "cantidad" },
        { encabezado: "Valor factura", tipo: "moneda" },
        { encabezado: "Abono", tipo: "moneda" },
        { encabezado: "Saldo", tipo: "moneda" },
      ],
      filas: filasReporte.map((f) => [
        fechaISOaDate(f.fecha),
        f.cliente?.nombre ?? "—",
        f.numeroFactura ?? "—",
        f.cantidad === null ? null : { valor: f.cantidad, unidad: f.unidad },
        f.cargo,
        f.abono,
        f.saldo,
      ]),
      totales: ["Totales", "", "", null, totalesReporte.cargos, totalesReporte.abonos, null],
    };
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Cobros"
        descripcion="Saldos pendientes por venta. Cada abono baja el saldo de la venta a la que se aplica."
        acciones={
          <MenuExportar
            deshabilitado={filasReporte.length === 0}
            alElegirPdf={() => {
              const reporte = construirReporte();
              previsualizar.abrir({
                titulo: reporte.titulo,
                nombreArchivo: nombreArchivoReporte(reporte),
                // jspdf solo se descarga cuando alguien exporta.
                construir: async () => {
                  const { construirDocumentoPdf } = await import("../../../shared/utiles/exportarPdf");
                  return construirDocumentoPdf(reporte);
                },
              });
            }}
            alElegirExcel={async () => {
              const { exportarReporteExcel } = await import("../../../shared/utiles/exportarExcel");
              await exportarReporteExcel(construirReporte());
            }}
          />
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
              icono={<Wallet size={20} aria-hidden />}
              etiqueta="Total por cobrar"
              valor={formatearMonto(totales.porCobrar)}
              nota={`${totales.ventasConSaldo} venta(s) con saldo`}
              tono={totales.porCobrar > 0 ? "error" : "exito"}
            />
            <TarjetaMetrica
              icono={<CheckCircle2 size={20} aria-hidden />}
              etiqueta="Cobrado en el periodo"
              valor={formatearMonto(totales.cobrado)}
              nota={`${formatearPorcentaje(totales.porcentajeCobrado)} de lo facturado`}
              tono="exito"
            />
            <TarjetaMetrica
              icono={<Users size={20} aria-hidden />}
              etiqueta="Clientes con deuda"
              valor={String(totales.clientesConSaldo)}
              nota={`${totales.ventas} venta(s) en el periodo`}
              tono={totales.clientesConSaldo > 0 ? "advertencia" : "exito"}
            />
          </>
        )}
      </Box>

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={limpiarFiltros}
        marcadorBusqueda="Cliente o factura…"
      >
        <div>
          <Etiqueta htmlFor="filtro-cliente-cobro">Cliente</Etiqueta>
          <Selector
            id="filtro-cliente-cobro"
            marcador="Todos"
            marcadorSeleccionable
            value={clienteId}
            opciones={(clientes.data ?? []).map((cliente) => ({
              valor: cliente.id,
              etiqueta: cliente.nombre,
            }))}
            onChange={(evento) => setClienteId(evento.target.value)}
          />
        </div>

        {/* A la altura de los controles de la fila, no de sus etiquetas. */}
        <Box sx={{ display: "flex", alignItems: "center", alignSelf: "end", minHeight: 40 }}>
          <Casilla
            checked={incluirSaldadas}
            onChange={setIncluirSaldadas}
            etiqueta="Incluir ventas saldadas"
          />
        </Box>
      </BarraFiltros>

      {resumen.length > 0 && (
        <Tarjeta
          titulo="Deuda por cliente"
          descripcion={
            resumen.length > LIMITE_DEUDA_VISIBLE && !verTodaLaDeuda
              ? `Los ${LIMITE_DEUDA_VISIBLE} clientes con mayor saldo, de ${resumen.length} en total.`
              : "Suma de los saldos pendientes de cada cliente, del mayor al menor."
          }
          sx={{ mb: 3 }}
          sinRelleno
        >
          {/*
            Separadores finos entre clientes: cada uno lleva su borde derecho e
            inferior y la cuadrícula se corre 1px para que los del borde
            exterior queden fuera. Una fila incompleta deja papel, no un bloque gris.
          */}
          <Box sx={{ overflow: "hidden" }}>
          <Box
            component="ul"
            sx={{
              display: "grid",
              m: 0,
              mr: "-1px",
              mb: "-1px",
              p: 0,
              listStyle: "none",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" },
            }}
          >
            {resumenVisible.map((item) => (
              <Box
                component="li"
                key={item.cliente.id}
                sx={{ p: 2, borderRight: 1, borderBottom: 1, borderColor: "divider", minWidth: 0 }}
              >
                <Typography
                  noWrap
                  sx={{ fontSize: 14, fontWeight: 500, color: "text.primary" }}
                >
                  {item.cliente.nombre}
                </Typography>
                <Typography
                  sx={{
                    mt: 0.5,
                    fontSize: 18,
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    color: "error.main",
                  }}
                >
                  {formatearMonto(item.saldoPendiente)}
                </Typography>
                <Typography sx={{ mt: 0.25, fontSize: 12, color: "text.secondary" }}>
                  {item.ventas} venta(s) · {formatearMonto(item.totalCobrado)} cobrado
                </Typography>
              </Box>
            ))}
          </Box>
          </Box>

          {resumen.length > LIMITE_DEUDA_VISIBLE && (
            <Box
              component="button"
              type="button"
              onClick={() => setVerTodaLaDeuda((actual) => !actual)}
              sx={{
                display: "flex",
                width: "100%",
                alignItems: "center",
                justifyContent: "center",
                gap: 0.5,
                borderTop: 1,
                borderColor: "divider",
                bgcolor: "transparent",
                py: 1.25,
                fontSize: 13,
                fontWeight: 500,
                fontFamily: "inherit",
                color: "text.secondary",
                cursor: "pointer",
                borderRadius: "0 0 16px 16px",
                "&:hover": { color: "text.primary", bgcolor: "action.hover" },
              }}
            >
              {verTodaLaDeuda ? (
                <>
                  Ver menos <ChevronUp size={16} aria-hidden />
                </>
              ) : (
                <>
                  Ver los {resumen.length} clientes <ChevronDown size={16} aria-hidden />
                </>
              )}
            </Box>
          )}
        </Tarjeta>
      )}

      {/* En el teléfono, cada venta es una tarjeta con el cliente de título. */}
      <Tabla
        anchoMinimo="md"
        apilarEnMovil
        etiqueta={incluirSaldadas ? "Ventas del periodo" : "Ventas con saldo"}
      >
        <Cabecera>
          <Fila>
            <Celda cabecera>Fecha</Celda>
            <Celda cabecera>Cliente</Celda>
            <Celda cabecera>Producto</Celda>
            <Celda cabecera alineacion="derecha">Total</Celda>
            <Celda cabecera alineacion="derecha">Cobrado</Celda>
            <Celda cabecera alineacion="derecha">Saldo</Celda>
            <Celda cabecera>Estado</Celda>
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={COLUMNAS}
            anuncio={(n) =>
              incluirSaldadas
                ? n === 1 ? "1 venta" : `${n} ventas`
                : n === 1 ? "1 venta con saldo" : `${n} ventas con saldo`
            }
            datos={ventas}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo={
                      incluirSaldadas
                        ? "Ninguna venta coincide con los filtros"
                        : "Ninguna venta con saldo coincide con los filtros"
                    }
                    alLimpiar={limpiarFiltros}
                  />
                ) : incluirSaldadas ? (
                  <EstadoVacio
                    icono={<HandCoins size={24} aria-hidden />}
                    titulo="No hay ventas en el periodo"
                    descripcion="Ajusta el rango de fechas para ver otras ventas."
                  />
                ) : (
                  <EstadoVacio
                    icono={<CheckCircle2 size={24} aria-hidden />}
                    titulo="No hay saldos pendientes"
                    descripcion="Todas las ventas del periodo están cobradas, o no hay ventas registradas."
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
                  <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                    {venta.cliente?.nombre ?? "—"}
                    <Subtexto>
                      {venta.numeroFactura
                        ? `Factura ${venta.numeroFactura}`
                        : "Sin nº de factura"}
                    </Subtexto>
                  </Celda>
                  <Celda etiqueta="Producto">{venta.lote?.producto?.nombre ?? "—"}</Celda>
                  <CeldaNumero etiqueta="Total">{formatearMonto(venta.valorTotal)}</CeldaNumero>
                  <CeldaNumero etiqueta="Cobrado">{formatearMonto(venta.totalCobrado)}</CeldaNumero>
                  <CeldaNumero etiqueta="Saldo" destacado>
                    {formatearMonto(venta.saldoPendiente)}
                  </CeldaNumero>
                  <Celda etiqueta="Estado">
                    <InsigniaCobro estado={venta.estadoCobro} />
                  </Celda>
                  {/* Etiqueta vacía: en la tarjeta, el botón va solo, a la derecha. */}
                  <Celda etiqueta="" alineacion="derecha">
                    <Boton
                      variante="contorno"
                      tamano="sm"
                      aria-label={`Cobrar venta de ${venta.cliente?.nombre ?? "cliente"} del ${formatearFecha(venta.fecha)}`}
                      onClick={() => setVentaEnCobro(venta)}
                      iconoInicio={<HandCoins size={16} aria-hidden />}
                    >
                      Cobrar
                    </Boton>
                  </Celda>
                </Fila>
              ))
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalAbonoCliente
        venta={ventaActiva}
        alCerrar={() => setVentaEnCobro(null)}
        puedeAbonar={permisos.crear}
        puedeEliminar={permisos.eliminar}
      />

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />
    </>
  );
}
