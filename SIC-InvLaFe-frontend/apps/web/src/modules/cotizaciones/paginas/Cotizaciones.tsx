import {
  ESTADOS_COTIZACION_LISTA,
  MODULOS,
  estaConvertida,
  formatearCantidad,
  formatearFecha,
  unidadDe,
  formatearMonto,
  puedeConvertirseEnVenta,
  type CotizacionDetalle,
  type EstadoCotizacion,
} from "@invlafe/core";
import {
  useAnularConversion,
  useClientes,
  useCotizaciones,
  useEliminarCotizacion,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { ArrowRightLeft, FileDown, FileText, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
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
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  FilaEstadoTabla,
  Insignia,
  ModalConfirmacion,
  Selector,
  Tabla,
  useAccion,
  useModal,
  usePuede,
} from "../../../shared/ui";
import { ModalConvertir } from "../componentes/ModalConvertir";
import { ModalCotizacion } from "../componentes/ModalCotizacion";
import { nombreArchivoCotizacion } from "../utiles/nombreCotizacion";

export function Cotizaciones() {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [clienteId, setClienteId] = useState("");
  const [estado, setEstado] = useState<EstadoCotizacion | "">("");

  const [enEdicion, setEnEdicion] = useState<CotizacionDetalle | null>(null);
  const [enConversion, setEnConversion] = useState<CotizacionDetalle | null>(null);
  const [aEliminar, setAEliminar] = useState<CotizacionDetalle | null>(null);
  const [aDesconvertir, setADesconvertir] = useState<CotizacionDetalle | null>(null);

  const permisos = usePuede(MODULOS.COTIZACIONES);
  const modalFormulario = useModal();
  const clientes = useClientes();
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

  const consulta = useCotizaciones({
    desde: filtros.desde,
    hasta: filtros.hasta,
    busqueda: filtros.busqueda,
    ...(clienteId ? { clienteId } : {}),
    ...(estado ? { estado } : {}),
  });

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

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={() => {
          reiniciar();
          setClienteId("");
          setEstado("");
        }}
        marcadorBusqueda="Cliente, producto o nota…"
      >
        <Box>
          <Etiqueta htmlFor="cot-cliente">Cliente</Etiqueta>
          <Selector
            id="cot-cliente"
            marcador="Todos"
            value={clienteId}
            opciones={(clientes.data ?? []).map((cliente) => ({
              valor: cliente.id,
              etiqueta: cliente.nombre,
            }))}
            onChange={(evento) => setClienteId(evento.target.value)}
          />
        </Box>

        <Box>
          <Etiqueta htmlFor="cot-estado">Estado</Etiqueta>
          <Selector
            id="cot-estado"
            marcador="Todos"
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

      <Tabla anchoMinimo="md">
        <Cabecera>
          <Fila>
            <Celda cabecera>Fecha</Celda>
            <Celda cabecera>Cliente</Celda>
            <Celda cabecera>Productos</Celda>
            <Celda cabecera alineacion="derecha">Total</Celda>
            <Celda cabecera>Estado</Celda>
            <Celda cabecera>Venta</Celda>
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={7}
            anuncio={(n) => (n === 1 ? "1 cotización" : `${n} cotizaciones`)}
            datos={consulta.data}
            vacio={
              <FilaEstadoTabla>
                <EstadoVacio
                  icono={<FileText size={24} aria-hidden />}
                  titulo="No hay cotizaciones"
                  descripcion="Ajusta los filtros o crea la primera cotización del periodo."
                  accion={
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
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((cotizacion) => {
                const convertida = estaConvertida(cotizacion);

                return (
                  <Fila key={cotizacion.id}>
                    <Celda sx={{ whiteSpace: "nowrap" }}>
                      {formatearFecha(cotizacion.fecha)}
                    </Celda>
                    <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                      {cotizacion.cliente?.nombre ?? "—"}
                    </Celda>
                    <Celda sx={{ maxWidth: 384 }}>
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
                            <Box component="li" key={linea.id} sx={{ whiteSpace: "nowrap" }}>
                              {linea.producto?.nombre ?? "—"}{" "}
                              <Typography
                                component="span"
                                sx={{ fontSize: "inherit", color: "text.disabled", fontVariantNumeric: "tabular-nums" }}
                              >
                                × {formatearCantidad(linea.cantidad, unidadDe(linea.producto?.unidad))}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Celda>
                    <CeldaNumero destacado>
                      {formatearMonto(cotizacion.total)}
                    </CeldaNumero>
                    <Celda>
                      <InsigniaCotizacion estado={cotizacion.estado} />
                    </Celda>
                    <Celda>
                      {convertida ? (
                        <Insignia color="primario">Facturada</Insignia>
                      ) : (
                        <Typography component="span" sx={{ fontSize: "inherit", color: "text.disabled" }}>
                          —
                        </Typography>
                      )}
                    </Celda>
                    <Celda alineacion="derecha">
                      <Stack direction="row" sx={{ justifyContent: "flex-end", gap: 0.5 }}>
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label="Exportar cotización a PDF"
                          title="Exportar a PDF"
                          onClick={() =>
                            previsualizar.abrir({
                              titulo: `Cotización — ${cotizacion.cliente?.nombre ?? "Cliente"}`,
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
                            aria-label="Editar cotización"
                            onClick={() => abrirEdicion(cotizacion)}
                            iconoInicio={<Pencil size={16} aria-hidden />}
                          >
                            Editar
                          </Boton>
                        )}

                        {permisos.crear && puedeConvertirseEnVenta(cotizacion) && (
                          <Boton
                            variante="contorno"
                            tamano="sm"
                            onClick={() => setEnConversion(cotizacion)}
                            iconoInicio={
                              <ArrowRightLeft size={16} aria-hidden />
                            }
                          >
                            Convertir
                          </Boton>
                        )}

                        {permisos.eliminar && convertida && (
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            aria-label="Anular conversión"
                            title="Anular conversión"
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
                            aria-label="Eliminar cotización"
                            title="Eliminar"
                            onClick={() => setAEliminar(cotizacion)}
                            iconoInicio={
                              <Box component="span" sx={{ display: "flex", color: "error.500" }}>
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
