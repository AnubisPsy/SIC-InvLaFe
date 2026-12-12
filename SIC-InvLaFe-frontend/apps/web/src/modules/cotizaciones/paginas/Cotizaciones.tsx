import {
  ESTADOS_COTIZACION_LISTA,
  MODULOS,
  estaConvertida,
  formatearCantidad,
  formatearFecha,
  formatearMonto,
  formatearPorcentaje,
  puedeConvertirseEnVenta,
  unidadDe,
  type CotizacionDetalle,
  type EstadoCotizacion,
  type FiltroCotizaciones,
} from "@invlafe/core";
import {
  useAnularConversion,
  useClientes,
  useCotizaciones,
  useEliminarCotizacion,
  useProductos,
  useResumenCotizaciones,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import {
  ArrowRightLeft,
  CheckCircle2,
  FileDown,
  FileText,
  Hourglass,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  Undo2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { BarraFiltros, useFiltros } from "../../../shared/componentes/BarraFiltros";
import {
  ETIQUETAS_ESTADO_COTIZACION,
  InsigniaCotizacion,
} from "../../../shared/componentes/Estados";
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
  useModal,
  usePuede,
  useRetardo,
  type ColumnaEsqueleto,
} from "../../../shared/ui";
import { ModalConvertir } from "../componentes/ModalConvertir";
import { ModalCotizacion } from "../componentes/ModalCotizacion";
import { nombreArchivoCotizacion } from "../utiles/nombreCotizacion";

/** Forma del esqueleto de la tabla: la alineación y el ancho de cada columna. */
const COLUMNAS: ColumnaEsqueleto[] = [
  {},
  {},
  {},
  { alineacion: "derecha" },
  { ancho: "112px" },
  { alineacion: "derecha", ancho: "180px" },
];

const contar = (n: number, [uno, varios]: readonly [string, string]) => `${n} ${n === 1 ? uno : varios}`;
const COTIZACION = ["cotización", "cotizaciones"] as const;

export function Cotizaciones() {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [clienteId, setClienteId] = useState("");
  const [productoId, setProductoId] = useState("");
  const [estado, setEstado] = useState<EstadoCotizacion | "">("");

  const [enEdicion, setEnEdicion] = useState<CotizacionDetalle | null>(null);
  const [enConversion, setEnConversion] = useState<CotizacionDetalle | null>(null);
  const [aEliminar, setAEliminar] = useState<CotizacionDetalle | null>(null);
  const [aDesconvertir, setADesconvertir] = useState<CotizacionDetalle | null>(null);

  const permisos = usePuede(MODULOS.COTIZACIONES);
  const modalFormulario = useModal();
  const clientes = useClientes();
  const productos = useProductos();
  const eliminar = useAccion(useEliminarCotizacion(), { exito: "Cotización eliminada" });
  const anularConversion = useAccion(useAnularConversion(), {
    exito: "Conversión anulada; la cotización volvió a pendiente",
  });

  function cerrarEliminar() {
    setAEliminar(null);
    eliminar.reiniciar();
  }

  function cerrarAnularConversion() {
    setADesconvertir(null);
    anularConversion.reiniciar();
  }
  const previsualizar = usePrevisualizarPdf();

  // Periodo, cliente, producto y búsqueda: lo que acota. Las tarjetas usan
  // solo esto; el estado filtra únicamente la lista (las tarjetas ya separan
  // pendientes, aceptadas y rechazadas).
  const filtroTarjetas: FiltroCotizaciones = useMemo(
    () => ({
      desde: filtros.desde,
      hasta: filtros.hasta,
      busqueda: filtros.busqueda,
      ...(clienteId ? { clienteId } : {}),
      ...(productoId ? { productoId } : {}),
    }),
    [filtros.desde, filtros.hasta, filtros.busqueda, clienteId, productoId],
  );
  const consulta = useCotizaciones(estado ? { ...filtroTarjetas, estado } : filtroTarjetas);
  const consultaResumen = useResumenCotizaciones(filtroTarjetas);
  const resumen = consultaResumen.data;
  // Sin resumen todavía, las cifras serían «LPS 0.00»: un dato falso, no una
  // carga. Se reserva su sitio y el esqueleto aparece si tarda.
  const resumenPendiente = consultaResumen.isPending;
  const verEsqueletoResumen = useRetardo(resumenPendiente);

  const hayFiltros = Boolean(filtros.busqueda.trim() || clienteId || productoId || estado);
  function limpiarFiltros() {
    reiniciar();
    setClienteId("");
    setProductoId("");
    setEstado("");
  }

  function abrirNueva() {
    setEnEdicion(null);
    modalFormulario.abrir();
  }

  function abrirEdicion(cotizacion: CotizacionDetalle) {
    setEnEdicion(cotizacion);
    modalFormulario.abrir();
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Cotizaciones"
        descripcion="Ofertas a clientes, con una línea por producto. Al aceptarse se convierten en una venta por línea, enlazada a la cotización."
        acciones={
          permisos.crear && (
            <Boton
              onClick={abrirNueva}
              iconoInicio={<Plus size={16} aria-hidden />}
            >
              Nueva cotización
            </Boton>
          )
        }
      />

      <Box
        sx={{ mb: 3, display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" } }}
        aria-busy={resumenPendiente}
      >
        {resumenPendiente || !resumen ? (
          <Box sx={{ display: "contents", "& > *": { visibility: verEsqueletoResumen ? "visible" : "hidden" } }}>
            <EsqueletoMetricas cantidad={4} />
          </Box>
        ) : (
          <>
            <TarjetaMetrica
              icono={<FileText size={20} aria-hidden />}
              etiqueta="Cotizado en el periodo"
              valor={formatearMonto(resumen.cotizadas.monto)}
              nota={
                resumen.rechazadas.cantidad > 0
                  ? `${contar(resumen.cotizadas.cantidad, COTIZACION)} · ${contar(resumen.rechazadas.cantidad, ["rechazada", "rechazadas"])}`
                  : contar(resumen.cotizadas.cantidad, COTIZACION)
              }
            />
            <TarjetaMetrica
              icono={<Hourglass size={20} aria-hidden />}
              etiqueta="Esperan respuesta"
              valor={formatearMonto(resumen.pendientes.monto)}
              nota={contar(resumen.pendientes.cantidad, ["cotización pendiente", "cotizaciones pendientes"])}
            />
            <TarjetaMetrica
              icono={<CheckCircle2 size={20} aria-hidden />}
              etiqueta="Aceptadas"
              valor={formatearMonto(resumen.aceptadas.monto)}
              nota={
                resumen.cotizadas.monto > 0
                  ? `${formatearPorcentaje(resumen.porcentajeAceptado)} de lo cotizado`
                  : contar(resumen.aceptadas.cantidad, COTIZACION)
              }
              tono={resumen.aceptadas.cantidad > 0 ? "exito" : "neutro"}
            />
            <TarjetaMetrica
              icono={<ReceiptText size={20} aria-hidden />}
              etiqueta="Aceptadas por facturar"
              valor={formatearMonto(resumen.porFacturar.monto)}
              secundario={
                resumen.facturadas.cantidad > 0
                  ? `Facturado: ${formatearMonto(resumen.facturadas.monto)}`
                  : undefined
              }
              nota={
                resumen.porFacturar.cantidad > 0
                  ? `${contar(resumen.porFacturar.cantidad, COTIZACION)} sin convertir en venta`
                  : resumen.facturadas.cantidad > 0
                    ? "Todas las aceptadas ya son ventas"
                    : "Nada pendiente de facturar"
              }
              tono={resumen.porFacturar.cantidad > 0 ? "advertencia" : "neutro"}
            />
          </>
        )}
      </Box>

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={limpiarFiltros}
        marcadorBusqueda="Cliente, producto o nota…"
      >
        <Box>
          <Etiqueta htmlFor="cot-cliente">Cliente</Etiqueta>
          <Selector
            id="cot-cliente"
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

        <Box>
          <Etiqueta htmlFor="cot-producto">Producto</Etiqueta>
          <Selector
            id="cot-producto"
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

        <Box>
          <Etiqueta htmlFor="cot-estado">Estado</Etiqueta>
          <Selector
            id="cot-estado"
            marcador="Todos"
            marcadorSeleccionable
            value={estado}
            opciones={ESTADOS_COTIZACION_LISTA.map((valor) => ({
              valor,
              etiqueta: ETIQUETAS_ESTADO_COTIZACION[valor].etiqueta,
            }))}
            onChange={(evento) =>
              setEstado(evento.target.value as EstadoCotizacion | "")
            }
          />
        </Box>
      </BarraFiltros>

      {/* En el teléfono, cada cotización es una tarjeta con el cliente de título. */}
      <Tabla anchoMinimo="md" apilarEnMovil etiqueta="Cotizaciones del periodo">
        <Cabecera>
          <Fila>
            <Celda cabecera>Fecha</Celda>
            <Celda cabecera>Cliente</Celda>
            <Celda cabecera>Productos</Celda>
            <Celda cabecera alineacion="derecha">Total</Celda>
            <Celda cabecera>Estado</Celda>
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={COLUMNAS}
            anuncio={(n) => contar(n, COTIZACION)}
            datos={consulta.data}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo="Ninguna cotización coincide con los filtros"
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<FileText size={24} aria-hidden />}
                    titulo="No hay cotizaciones en el periodo"
                    descripcion={
                      permisos.crear
                        ? "Crea una para enviarla al cliente en PDF y convertirla en venta cuando la acepte."
                        : "Ajusta el rango de fechas para ver otras cotizaciones."
                    }
                    accion={
                      permisos.crear && (
                        <Boton onClick={abrirNueva} iconoInicio={<Plus size={16} aria-hidden />}>
                          Nueva cotización
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((cotizacion) => {
                const convertida = estaConvertida(cotizacion);
                const cliente = cotizacion.cliente?.nombre ?? "Cliente";
                const fecha = formatearFecha(cotizacion.fecha);

                return (
                  <Fila key={cotizacion.id}>
                    <Celda etiqueta="Fecha" sx={{ whiteSpace: "nowrap" }}>
                      {fecha}
                    </Celda>
                    <Celda sx={{ fontWeight: 500, color: "text.primary", maxWidth: 240 }}>
                      {cotizacion.cliente?.nombre ?? "—"}
                      {cotizacion.nota && (
                        <Subtexto>
                          <Box
                            component="span"
                            title={cotizacion.nota}
                            sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                          >
                            {cotizacion.nota}
                          </Box>
                        </Subtexto>
                      )}
                    </Celda>
                    <Celda etiqueta="Productos" sx={{ maxWidth: 384 }}>
                      {cotizacion.lineas.length === 0 ? (
                        <Typography component="span" sx={{ fontSize: "inherit", color: "text.disabled" }}>
                          Sin productos
                        </Typography>
                      ) : (
                        <Box
                          component="ul"
                          sx={{ display: "flex", flexDirection: "column", gap: 0.25, listStyle: "none", pl: 0, m: 0 }}
                        >
                          {cotizacion.lineas.map((linea) => (
                            <Box component="li" key={linea.id}>
                              {linea.producto?.nombre ?? "—"}{" "}
                              <Typography
                                component="span"
                                sx={{ fontSize: "inherit", color: "text.secondary", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
                              >
                                × {formatearCantidad(linea.cantidad, unidadDe(linea.producto?.unidad))}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Celda>
                    <CeldaNumero etiqueta="Total" destacado>
                      {formatearMonto(cotizacion.total)}
                    </CeldaNumero>
                    <Celda etiqueta="Estado">
                      {/* En la tarjeta del celular, insignia y nota juntas a la derecha. */}
                      <Stack sx={{ alignItems: { xs: "flex-end", sm: "flex-start" }, whiteSpace: "nowrap" }}>
                        <InsigniaCotizacion estado={cotizacion.estado} />
                        {convertida && <Subtexto>Convertida en venta</Subtexto>}
                      </Stack>
                    </Celda>
                    {/* Etiqueta vacía: en la tarjeta, los botones van solos, a la derecha. */}
                    <Celda etiqueta="" alineacion="derecha">
                      <Stack direction="row" sx={{ justifyContent: "flex-end", alignItems: "center", gap: 0.5, whiteSpace: "nowrap" }}>
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Exportar a PDF la cotización de ${cliente} del ${fecha}`}
                          title="Exportar a PDF"
                          onClick={() =>
                            previsualizar.abrir({
                              titulo: `Cotización — ${cliente}`,
                              nombreArchivo: nombreArchivoCotizacion(cotizacion),
                              construir: async () => {
                                const { construirDocumentoCotizacion } = await import(
                                  "../utiles/exportarCotizacionPdf"
                                );
                                return construirDocumentoCotizacion(cotizacion);
                              },
                            })
                          }
                          iconoInicio={<FileDown size={16} aria-hidden />}
                        />

                        {permisos.editar && !convertida && (
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            aria-label={`Editar la cotización de ${cliente} del ${fecha}`}
                            title="Editar"
                            onClick={() => abrirEdicion(cotizacion)}
                            iconoInicio={<Pencil size={16} aria-hidden />}
                          />
                        )}

                        {permisos.crear && puedeConvertirseEnVenta(cotizacion) && (
                          <Boton
                            variante="contorno"
                            tamano="sm"
                            aria-label={`Convertir en venta la cotización de ${cliente} del ${fecha}`}
                            onClick={() => setEnConversion(cotizacion)}
                            iconoInicio={<ArrowRightLeft size={16} aria-hidden />}
                          >
                            Convertir
                          </Boton>
                        )}

                        {permisos.eliminar && convertida && (
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            aria-label={`Anular conversión de la cotización de ${cliente} del ${fecha}`}
                            onClick={() => setADesconvertir(cotizacion)}
                            iconoInicio={<Undo2 size={16} aria-hidden />}
                          >
                            Anular conversión
                          </Boton>
                        )}

                        {permisos.eliminar && !convertida && (
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            aria-label={`Eliminar la cotización de ${cliente} del ${fecha}`}
                            title="Eliminar"
                            onClick={() => setAEliminar(cotizacion)}
                            iconoInicio={
                              <Box component="span" sx={{ display: "flex", color: "error.main" }}>
                                <Trash2 size={16} aria-hidden />
                              </Box>
                            }
                          />
                        )}
                      </Stack>
                    </Celda>
                  </Fila>
                );
              })
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalCotizacion
        abierto={modalFormulario.abierto}
        cotizacion={enEdicion}
        alCerrar={() => {
          modalFormulario.cerrar();
          setEnEdicion(null);
        }}
      />

      <ModalConvertir
        cotizacion={enConversion}
        alCerrar={() => setEnConversion(null)}
      />

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />

      <ModalConfirmacion
        abierto={Boolean(aEliminar)}
        alCerrar={cerrarEliminar}
        titulo="Eliminar cotización"
        tituloError="No se pudo eliminar la cotización"
        textoConfirmar="Eliminar"
        guardando={eliminar.guardando}
        error={eliminar.error}
        alConfirmar={() => {
          if (aEliminar) eliminar.ejecutar(aEliminar.id, { alExito: cerrarEliminar });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará la cotización de{" "}
          <strong>{aEliminar?.cliente?.nombre ?? "el cliente"}</strong> del{" "}
          {aEliminar ? formatearFecha(aEliminar.fecha) : ""}. Esta acción no se
          puede deshacer.
        </Typography>
      </ModalConfirmacion>

      <ModalConfirmacion
        abierto={Boolean(aDesconvertir)}
        alCerrar={cerrarAnularConversion}
        titulo="Anular conversión"
        tituloError="No se pudo anular la conversión"
        textoConfirmar="Anular conversión"
        guardando={anularConversion.guardando}
        error={anularConversion.error}
        alConfirmar={() => {
          if (aDesconvertir) {
            anularConversion.ejecutar(aDesconvertir.id, { alExito: cerrarAnularConversion });
          }
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se anularán las ventas de la cotización de{" "}
          <strong>{aDesconvertir?.cliente?.nombre ?? "el cliente"}</strong> del{" "}
          {aDesconvertir ? formatearFecha(aDesconvertir.fecha) : ""}, las cantidades
          volverán a sus lotes y la cotización quedará pendiente para corregirla.
          Solo es posible si esas ventas todavía no tienen abonos del cliente.
        </Typography>
      </ModalConfirmacion>
    </>
  );
}
