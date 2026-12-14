import {
  CLAVE_ACEITE,
  formatearCantidad,
  formatearCantidades,
  unidadDe,
  formatearFecha,
  formatearMonto,
  formatearPorcentaje,
  MOVIMIENTOS_PROVEEDOR_VACIOS,
  RESUMEN_COMPRAS_VACIO,
  type CantidadEnUnidad,
  type ClaveCategoria,
  type ClaveModulo,
  type CompraDetalle,
  type EstadoPago,
  type ID,
} from "@invlafe/core";
import {
  useAnularCompra,
  useCompras,
  useMovimientosProveedor,
  useProveedores,
  useResumenCompras,
} from "@invlafe/query";
import { Box, IconButton, Typography } from "@mui/material";
import {
  Banknote,
  ChevronDown,
  ChevronRight,
  FileWarning,
  Package,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { BarraFiltros, useFiltros } from "../../../shared/componentes/BarraFiltros";
import { InsigniaPago } from "../../../shared/componentes/Estados";
import { MenuExportar } from "../../../shared/componentes/MenuExportar";
import {
  ModalVistaPreviaPdf,
  usePrevisualizarPdf,
} from "../../../shared/componentes/ModalVistaPreviaPdf";
import {
  Alerta,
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
  FilaEstadoTabla,
  Fila,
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
  type CeldaReporte,
  type ReporteExportable,
} from "../../../shared/utiles/reportes";
import { ModalAbonoProveedor } from "./ModalAbonoProveedor";
import { ModalNuevaCompra } from "./ModalNuevaCompra";

export interface PropsPantallaCompras {
  modulo: ClaveModulo;
  titulo: string;
  /** Título del Excel y del PDF, si debe ser distinto del de la pantalla. */
  tituloReporte?: string;
  descripcion: string;
  /** Restringe el módulo a las facturas con productos de esa categoría del sistema; sin valor muestra todas. */
  categoria?: ClaveCategoria;
  /** Producto preseleccionado al crear una compra desde un módulo restringido. */
  productoFijo?: ID | null;
  nombreProducto?: string;
}

const OPCIONES_ESTADO: { valor: EstadoPago | ""; etiqueta: string }[] = [
  { valor: "pendiente", etiqueta: "Sin abonar" },
  { valor: "parcial", etiqueta: "Abonado parcialmente" },
  { valor: "pagado", etiqueta: "Saldado" },
];

/** Columnas de la tabla, con la alineación de cada una para el esqueleto. */
const COLUMNAS: ColumnaEsqueleto[] = [
  { ancho: "16px" },
  {},
  {},
  {},
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { alineacion: "derecha" },
  { ancho: "56px" },
  { alineacion: "derecha", ancho: "96px" },
];

/** Resumen de productos para la fila plegada: «Diésel, Regular +1». */
function resumirProductos(compra: CompraDetalle): string {
  const nombres = compra.lineas.map((linea) => linea.producto?.nombre ?? "—");
  if (nombres.length === 0) return "—";
  if (nombres.length <= 2) return nombres.join(", ");
  return `${nombres.slice(0, 2).join(", ")} +${nombres.length - 2}`;
}

/**
 * Pantalla de compras al proveedor y sus abonos.
 *
 * "Pago a proveedor" y "Control de aceite" son la misma pantalla con distinto
 * filtro de producto y distinto módulo de permisos, así que comparten este
 * componente en vez de duplicar la tabla y los dos modales.
 *
 * La unidad de la tabla es la factura, no el producto: una compra trae varios
 * y se despliega para verlos. Filtrar por producto no recorta la factura,
 * decide qué facturas se listan, así que en "Control de aceite" sigues viendo
 * qué más venía en el mismo camión.
 */
export function PantallaCompras({
  modulo,
  titulo,
  tituloReporte = titulo,
  descripcion,
  categoria,
  productoFijo,
  nombreProducto,
}: PropsPantallaCompras) {
  const { filtros, cambiar, reiniciar } = useFiltros();
  const [proveedorId, setProveedorId] = useState("");
  const [estadoPago, setEstadoPago] = useState<EstadoPago | "">("");
  const [compraEnAbono, setCompraEnAbono] = useState<CompraDetalle | null>(null);
  const [compraAAnular, setCompraAAnular] = useState<CompraDetalle | null>(null);
  const [desplegadas, setDesplegadas] = useState<ReadonlySet<ID>>(new Set());

  const permisos = usePuede(modulo);
  const modalCompra = useModal();
  const proveedores = useProveedores();
  const previsualizar = usePrevisualizarPdf();
  const anular = useAccion(useAnularCompra(), { exito: "Compra anulada" });
  const cerrarAnular = () => {
    setCompraAAnular(null);
    anular.reiniciar();
  };

  // Mismos filtros para la lista, las tarjetas y el reporte (el estado de pago,
  // solo para la lista). Todo lo filtra y lo calcula el backend; la pantalla
  // solo muestra.
  const filtroCompras = {
    desde: filtros.desde,
    hasta: filtros.hasta,
    busqueda: filtros.busqueda,
    ...(proveedorId ? { proveedorId } : {}),
    ...(categoria ? { categoria } : {}),
  };

  // La búsqueda, el proveedor y el estado acotan; las fechas siempre están.
  const hayFiltros = Boolean(filtros.busqueda.trim() || proveedorId || estadoPago);
  function limpiarFiltros() {
    reiniciar();
    setProveedorId("");
    setEstadoPago("");
  }

  const consulta = useCompras({ ...filtroCompras, ...(estadoPago ? { estadoPago } : {}) });
  // `consulta.data` es referencialmente estable en TanStack Query; el `?? []`
  // suelto crearía un array nuevo por render.
  const compras = useMemo(() => consulta.data ?? [], [consulta.data]);

  // Totales de TODAS las compras del periodo con el proveedor, el producto y la
  // búsqueda, no solo de las que caben en la lista. El estado de pago no
  // entra: solo filtra la lista (con «Pendiente», «Total pagado» saldría en 0%).
  const resumen = useResumenCompras(filtroCompras);
  const totales = resumen.data ?? RESUMEN_COMPRAS_VACIO;
  // Sin resumen todavía, las cifras serían «LPS 0.00»: un dato falso, no una
  // carga. Se reserva su sitio y el esqueleto aparece si tarda.
  const resumenPendiente = resumen.isPending;
  const verEsqueletoResumen = useRetardo(resumenPendiente);

  // El reporte es un ledger (apertura + abonos) y no la lista de facturas de
  // arriba, así que se pide aparte con los mismos filtros visibles en pantalla.
  const movimientos = useMovimientosProveedor(filtroCompras);
  const reporte = movimientos.data ?? MOVIMIENTOS_PROVEEDOR_VACIOS;
  const filasReporte = reporte.filas;

  function construirReporte(): ReporteExportable {
    const totalesReporte = reporte.totales;

    return {
      titulo: tituloReporte,
      desde: filtros.desde,
      hasta: filtros.hasta,
      slug: categoria === CLAVE_ACEITE ? "control-aceite" : "pago-proveedor",
      columnas: [
        { encabezado: "Fecha", tipo: "fecha" },
        { encabezado: "Proveedor", tipo: "texto" },
        { encabezado: "# Factura", tipo: "texto" },
        { encabezado: "Cantidad", tipo: "cantidad" },
        { encabezado: "Valor factura", tipo: "moneda" },
        { encabezado: "Depósito", tipo: "moneda" },
        { encabezado: "Saldo", tipo: "moneda" },
      ],
      filas: filasReporte.map((f) => [
        fechaISOaDate(f.fecha),
        f.proveedor?.nombre ?? "—",
        f.numeroFactura ?? "—",
        celdaCantidades(f.cantidades),
        f.cargo,
        f.abono,
        f.saldo,
      ]),
      totales: ["Totales", "", "", null, totalesReporte.cargos, totalesReporte.abonos, null],
    };
  }

  // La compra abierta en el modal se relee del listado para que el saldo se
  // actualice solo cuando se registra un abono.
  const compraActiva = compraEnAbono
    ? (compras.find((compra) => compra.id === compraEnAbono.id) ?? compraEnAbono)
    : null;

  function alternarDespliegue(id: ID) {
    setDesplegadas((actuales) => {
      const siguiente = new Set(actuales);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  return (
    <>
      <EncabezadoPagina
        titulo={titulo}
        descripcion={descripcion}
        acciones={
          <Box sx={{ display: "flex", gap: 1 }}>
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
            {permisos.crear && (
              <Boton
                onClick={modalCompra.abrir}
                iconoInicio={<Plus size={16} aria-hidden />}
              >
                Nueva compra
              </Boton>
            )}
          </Box>
        }
      />

      <Box
        sx={{
          mb: 3,
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" },
        }}
        aria-busy={resumenPendiente}
      >
        {resumenPendiente ? (
          <Box sx={{ display: "contents", "& > *": { visibility: verEsqueletoResumen ? "visible" : "hidden" } }}>
            <EsqueletoMetricas cantidad={4} />
          </Box>
        ) : (
          <>
            <TarjetaMetrica
              icono={<Receipt size={20} aria-hidden />}
              etiqueta="Total facturado"
              valor={formatearMonto(totales.facturado)}
              nota={`${totales.compras} compra(s) en el periodo`}
            />
            <TarjetaMetrica
              icono={<Banknote size={20} aria-hidden />}
              etiqueta="Total pagado"
              valor={formatearMonto(totales.pagado)}
              nota={`${formatearPorcentaje(totales.porcentajePagado)} de lo facturado`}
              tono="exito"
            />
            <TarjetaMetrica
              icono={<Wallet size={20} aria-hidden />}
              etiqueta="Saldo pendiente"
              valor={formatearMonto(totales.saldo)}
              nota={`${totales.proveedoresConSaldo} proveedor(es) con saldo`}
              tono={totales.saldo > 0 ? "error" : "exito"}
            />
            <TarjetaMetrica
              icono={<FileWarning size={20} aria-hidden />}
              etiqueta="Facturas por saldar"
              valor={String(totales.porSaldar)}
              tono={totales.porSaldar > 0 ? "advertencia" : "exito"}
              nota={`De ${totales.compras} compra(s) en el periodo`}
            />
          </>
        )}
      </Box>

      <BarraFiltros
        filtros={filtros}
        alCambiar={cambiar}
        alReiniciar={limpiarFiltros}
        marcadorBusqueda="Factura, proveedor o producto…"
      >
        <div>
          <Etiqueta htmlFor="filtro-proveedor">Proveedor</Etiqueta>
          <Selector
            id="filtro-proveedor"
            marcador="Todos"
            marcadorSeleccionable
            value={proveedorId}
            opciones={(proveedores.data ?? []).map((proveedor) => ({
              valor: proveedor.id,
              etiqueta: proveedor.nombre,
            }))}
            onChange={(evento) => setProveedorId(evento.target.value)}
          />
        </div>

        <div>
          <Etiqueta htmlFor="filtro-estado">Estado de pago</Etiqueta>
          <Selector
            id="filtro-estado"
            marcador="Todos"
            marcadorSeleccionable
            value={estadoPago}
            opciones={OPCIONES_ESTADO.map((opcion) => ({
              valor: opcion.valor,
              etiqueta: opcion.etiqueta,
            }))}
            onChange={(evento) =>
              setEstadoPago(evento.target.value as EstadoPago | "")
            }
          />
        </div>
      </BarraFiltros>

      <Tabla anchoMinimo="lg">
        <Cabecera>
          <Fila>
            <Celda cabecera>
              {/* La columna del botón de desplegar: sin texto visible, pero con nombre para los lectores. */}
              <Box
                component="span"
                sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}
              >
                Ver productos
              </Box>
            </Celda>
            <Celda cabecera>Fecha</Celda>
            <Celda cabecera>Proveedor</Celda>
            <Celda cabecera>Productos</Celda>
            <Celda cabecera alineacion="derecha">Comprado</Celda>
            <Celda cabecera alineacion="derecha">Disponible</Celda>
            <Celda cabecera alineacion="derecha">Valor</Celda>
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
            datos={compras}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo="Ninguna compra coincide con los filtros"
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<Package size={24} aria-hidden />}
                    titulo="No hay compras en este periodo"
                    descripcion="Ajusta las fechas o registra una nueva compra al proveedor."
                    accion={
                      permisos.crear && (
                        <Boton
                          onClick={modalCompra.abrir}
                          iconoInicio={<Plus size={16} aria-hidden />}
                        >
                          Nueva compra
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((compra) => {
                const desplegada = desplegadas.has(compra.id);

                return (
                  <Fragment key={compra.id}>
                    <Fila>
                      <Celda sx={{ width: 40 }}>
                        <IconButton
                          size="small"
                          onClick={() => alternarDespliegue(compra.id)}
                          aria-expanded={desplegada}
                          aria-label={
                            desplegada
                              ? "Ocultar los productos de la factura"
                              : "Ver los productos de la factura"
                          }
                          sx={{ color: "text.disabled", "&:hover": { color: "text.primary" } }}
                        >
                          {desplegada ? (
                            <ChevronDown size={16} />
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </IconButton>
                      </Celda>
                      <Celda sx={{ whiteSpace: "nowrap" }}>
                        {formatearFecha(compra.fecha)}
                      </Celda>
                      <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                        {compra.proveedor?.nombre ?? "—"}
                        <Subtexto>
                          {compra.numeroFactura
                            ? `Factura ${compra.numeroFactura}`
                            : "Sin nº de factura"}
                        </Subtexto>
                      </Celda>
                      <Celda>{resumirProductos(compra)}</Celda>
                      <CeldaNumero>
                        {comprado(compra)}
                      </CeldaNumero>
                      <CeldaNumero
                        sx={compra.porUnidad.every((u) => u.disponible <= 0) ? { color: "text.disabled" } : undefined}
                      >
                        {disponible(compra)}
                      </CeldaNumero>
                      <CeldaNumero>{formatearMonto(compra.valorFactura)}</CeldaNumero>
                      {/*
                        Lo pagado no tiene columna propia: es el valor menos el
                        saldo, y el desglose completo está en el modal de abonos.
                      */}
                      <CeldaNumero destacado>
                        {formatearMonto(compra.saldoPendiente)}
                      </CeldaNumero>
                      <Celda>
                        <InsigniaPago estado={compra.estadoPago} />
                      </Celda>
                      <Celda alineacion="derecha">
                        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                          <Boton
                            variante="contorno"
                            tamano="sm"
                            onClick={() => setCompraEnAbono(compra)}
                            iconoInicio={<Wallet size={16} aria-hidden />}
                          >
                            Abonos
                          </Boton>
                          {permisos.eliminar && (
                            <Boton
                              variante="fantasma"
                              tamano="sm"
                              aria-label={`Anular compra del ${formatearFecha(compra.fecha)}`}
                              onClick={() => {
                                anular.reiniciar();
                                setCompraAAnular(compra);
                              }}
                              iconoInicio={
                                <Box component="span" sx={{ display: "flex", color: "error.500" }}>
                                  <Trash2 size={16} aria-hidden />
                                </Box>
                              }
                            >
                              Anular
                            </Boton>
                          )}
                        </Box>
                      </Celda>
                    </Fila>

                    {desplegada && (
                      <Fila
                        sx={{
                          bgcolor: (tema) =>
                            tema.palette.mode === "light" ? "grey.50" : "rgba(255,255,255,0.02)",
                        }}
                      >
                        <Celda colSpan={COLUMNAS.length} sx={{ px: 2, py: 1.5 }}>
                          <DetalleLineas compra={compra} />
                        </Celda>
                      </Fila>
                    )}
                  </Fragment>
                );
              })
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalNuevaCompra
        abierto={modalCompra.abierto}
        alCerrar={modalCompra.cerrar}
        productoFijo={productoFijo ?? null}
        tituloProducto={nombreProducto}
      />

      <ModalAbonoProveedor
        compra={compraActiva}
        alCerrar={() => setCompraEnAbono(null)}
        puedeAbonar={permisos.crear}
      />

      <ModalConfirmacion
        abierto={Boolean(compraAAnular)}
        alCerrar={cerrarAnular}
        titulo="Anular compra"
        tituloError="No se pudo anular la compra"
        textoConfirmar="Anular compra"
        guardando={anular.guardando}
        error={anular.error}
        alConfirmar={() => {
          if (compraAAnular) anular.ejecutar(compraAAnular.id, { alExito: cerrarAnular });
        }}
      >
        {compraAAnular && compraAAnular.totalPagado > 0 && (
          <Alerta tipo="advertencia" sx={{ mb: 2 }} titulo="Esta factura ya tiene abonos">
            Se registraron {formatearMonto(compraAAnular.totalPagado)} en abonos al
            proveedor por esta factura. Al anular la compra, esos abonos también
            se eliminan y no queda registro de ese pago: cuádralo con el
            proveedor por fuera de la app antes de continuar.
          </Alerta>
        )}

        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará la factura y sus líneas de inventario. Solo es posible si
          ninguna de sus líneas tiene ventas despachadas.
        </Typography>
      </ModalConfirmacion>

      <ModalVistaPreviaPdf solicitud={previsualizar.solicitud} alCerrar={previsualizar.cerrar} />
    </>
  );
}

/** Comprado de la factura por unidad, sin sumar galones con cajas: «300 gal · 20 cajas». */
function comprado(compra: CompraDetalle): string {
  return formatearCantidades(compra.porUnidad.map((u) => ({ unidad: u.unidad, cantidad: u.comprado })));
}

function disponible(compra: CompraDetalle): string {
  return formatearCantidades(compra.porUnidad.map((u) => ({ unidad: u.unidad, cantidad: u.disponible })));
}

/**
 * Celda «Cantidad» del reporte: número con su unidad si la factura es de una
 * sola; si mezcla unidades, el texto por unidad (no hay un número que sumar).
 */
function celdaCantidades(cantidades: readonly CantidadEnUnidad[]): CeldaReporte {
  if (cantidades.length === 0) return null;
  if (cantidades.length === 1) return { valor: cantidades[0]!.cantidad, unidad: cantidades[0]!.unidad };
  return formatearCantidades(cantidades);
}

/** Las líneas de la factura, dentro de la fila desplegada. */
function DetalleLineas({ compra }: { compra: CompraDetalle }) {
  if (compra.lineas.length === 0) {
    return (
      <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
        Esta factura no tiene productos registrados.
      </Typography>
    );
  }

  return (
    <Box>
      <Tabla>
        <Cabecera>
          <Fila>
            <Celda cabecera>Producto</Celda>
            <Celda cabecera alineacion="derecha">Comprado</Celda>
            <Celda cabecera alineacion="derecha">Despachado</Celda>
            <Celda cabecera alineacion="derecha">Disponible</Celda>
            <Celda cabecera alineacion="derecha">Precio</Celda>
            <Celda cabecera alineacion="derecha">Valor</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          {compra.lineas.map((linea) => (
            <Fila key={linea.id}>
              <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                {linea.producto?.nombre ?? "—"}
              </Celda>
              <CeldaNumero>{formatearCantidad(linea.cantidadComprada, unidadDe(linea.producto?.unidad))}</CeldaNumero>
              <CeldaNumero>{formatearCantidad(linea.cantidadDespachada, unidadDe(linea.producto?.unidad))}</CeldaNumero>
              <CeldaNumero
                sx={linea.cantidadDisponible <= 0 ? { color: "text.disabled" } : undefined}
              >
                {formatearCantidad(linea.cantidadDisponible, unidadDe(linea.producto?.unidad))}
              </CeldaNumero>
              <CeldaNumero>{formatearMonto(linea.precioUnitario)}</CeldaNumero>
              <CeldaNumero>{formatearMonto(linea.valorLinea)}</CeldaNumero>
            </Fila>
          ))}
          <Fila
            sx={{
              bgcolor: (tema) =>
                tema.palette.mode === "light" ? "grey.50" : "rgba(255,255,255,0.02)",
            }}
          >
            <Celda
              sx={{
                fontSize: 12,
                fontWeight: 500,
                textTransform: "uppercase",
                letterSpacing: 0.4,
                color: "text.secondary",
                borderTop: 1,
                borderColor: "divider",
              }}
            >
              Suma de las líneas
            </Celda>
            <Celda alineacion="derecha" sx={{ borderTop: 1, borderColor: "divider" }}>
              <Typography
                component="span"
                sx={{ fontVariantNumeric: "tabular-nums", fontSize: 14, color: "text.secondary" }}
              >
                {comprado(compra)}
              </Typography>
            </Celda>
            <Celda colSpan={3} sx={{ borderTop: 1, borderColor: "divider" }} />
            <Celda alineacion="derecha" sx={{ borderTop: 1, borderColor: "divider" }}>
              <Typography
                component="span"
                sx={{
                  fontVariantNumeric: "tabular-nums",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "text.primary",
                }}
              >
                {formatearMonto(compra.totalLineas)}
              </Typography>
            </Celda>
          </Fila>
        </Cuerpo>
      </Tabla>

      {compra.difiereDeFactura && (
        <Typography sx={{ mt: 2, fontSize: 12, color: "text.secondary" }}>
          La factura se emitió por {formatearMonto(compra.valorFactura)}, que
          difiere de la suma de las líneas. El saldo al proveedor se calcula
          sobre el importe de la factura.
        </Typography>
      )}
    </Box>
  );
}
