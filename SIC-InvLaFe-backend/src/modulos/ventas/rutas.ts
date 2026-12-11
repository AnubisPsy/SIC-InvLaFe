import { Router } from "express";
import { ErrorValidacion } from "../../compartido/errores.js";
import {
  campoFecha,
  campoNumero,
  campoTexto,
  campoTextoOpcional,
  cuerpoObjeto,
  filtroBooleano,
  filtroFecha,
  filtroLimite,
  filtroTexto,
} from "../../compartido/consultas.js";
import { parametroDeRuta } from "../../compartido/http.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirAlgunoDe, exigirAlgunPermiso, exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import {
  crearPagoCliente,
  crearVenta,
  eliminarPagoCliente,
  eliminarVenta,
  listarPagosDeVenta,
  listarPagosEnRango,
  listarVentas,
  listarVentasPorLotes,
  obtenerVenta,
} from "./servicio.js";

/** Mismo tope por defecto que `LIMITE_VENTAS_POR_DEFECTO` del frontend. */
const LIMITE_POR_DEFECTO = 500;

const textoCrudo = (valor: unknown): string => (typeof valor === "string" ? valor.trim() : "");
const numeroCrudo = (valor: unknown): number => (typeof valor === "number" ? valor : Number.NaN);

/** Lista de ids de texto en un cuerpo JSON, como `{ "loteCompraIds": [...] }`. */
function listaDeIds(datos: Record<string, unknown>, nombre: string): string[] | undefined {
  const valor = datos[nombre];
  if (valor === undefined || valor === null) return undefined;
  if (!Array.isArray(valor) || valor.some((id) => typeof id !== "string")) {
    throw new ErrorValidacion(`«${nombre}» debe ser una lista de ids.`);
  }
  return valor as string[];
}

// --- /api/ventas -----------------------------------------------------------------

/** Ventas y abonos de clientes: las pantallas de Control de carga y Cobro a clientes. */
const verVentas = exigirAlgunPermiso([MODULOS.CONTROL_CARGA, MODULOS.COBRO_CLIENTES], "ver");

/**
 * Una venta por id: además la lee Cotizaciones, porque si la conversión falla a
 * medias deshace la venta creada y para eso primero la consulta.
 */
const verVentaPorId = exigirAlgunPermiso(
  [MODULOS.CONTROL_CARGA, MODULOS.COBRO_CLIENTES, MODULOS.COTIZACIONES],
  "ver",
);

/** Ventas de ciertos lotes: además las lee Cuadre de galones para cuadrar cada lote. */
const verVentasDeLotes = exigirAlgunPermiso(
  [MODULOS.CONTROL_CARGA, MODULOS.COBRO_CLIENTES, MODULOS.CUADRE_GALONES],
  "ver",
);

/** Registrar una venta: Control de carga, y Cotizaciones al convertir. */
const puedeCrearVenta = exigirAlgunPermiso([MODULOS.CONTROL_CARGA, MODULOS.COTIZACIONES], "crear");

/**
 * Anular una venta: eliminar en Control de carga, o crear en Cotizaciones para
 * deshacer las ventas de una conversión que falló a medias.
 */
const puedeAnularVenta = exigirAlgunoDe([
  [MODULOS.CONTROL_CARGA, "eliminar"],
  [MODULOS.COTIZACIONES, "crear"],
]);

const puedeCrearAbonoCliente = exigirPermiso(MODULOS.COBRO_CLIENTES, "crear");
const puedeEliminarAbonoCliente = exigirPermiso(MODULOS.COBRO_CLIENTES, "eliminar");

export const rutasVentas: Router = Router();
rutasVentas.use(exigirAutenticacion);

rutasVentas.get("/", verVentas, async (req, res) => {
  const filas = await listarVentas({
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    clienteId: filtroTexto(req, "clienteId"),
    loteCompraId: filtroTexto(req, "loteCompraId"),
    soloConSaldo: filtroBooleano(req, "soloConSaldo"),
    limite: filtroLimite(req, LIMITE_POR_DEFECTO),
  });
  res.status(200).json({ filas });
});

/** Es POST porque la lista de lotes puede ser larga y no cabría en la URL. */
rutasVentas.post("/por-lotes", verVentasDeLotes, async (req, res) => {
  const ids = listaDeIds(cuerpoObjeto(req.body), "loteCompraIds") ?? [];
  res.status(200).json({ filas: await listarVentasPorLotes(ids) });
});

rutasVentas.get("/:id", verVentaPorId, async (req, res) => {
  res.status(200).json({ fila: await obtenerVenta(parametroDeRuta(req, "id")) });
});

rutasVentas.post("/", puedeCrearVenta, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  // Valores crudos: la validación (con sus mensajes por campo) es del servicio.
  // El valor total lo calcula el servidor; si el cuerpo lo trae, se ignora.
  const fila = await crearVenta({
    loteCompraId: textoCrudo(datos.loteCompraId),
    clienteId: textoCrudo(datos.clienteId),
    fecha: textoCrudo(datos.fecha),
    numeroFactura: campoTextoOpcional(datos, "numeroFactura"),
    cantidad: numeroCrudo(datos.cantidad),
    precioUnitario: numeroCrudo(datos.precioUnitario),
    detalle: campoTextoOpcional(datos, "detalle"),
  });
  res.status(201).json({ fila });
});

/** Anula la venta y devuelve su cantidad al lote, en una sola transacción. */
rutasVentas.delete("/:id", puedeAnularVenta, async (req, res) => {
  await eliminarVenta(parametroDeRuta(req, "id"));
  res.status(204).end();
});

rutasVentas.get("/:id/pagos", verVentas, async (req, res) => {
  res.status(200).json({ filas: await listarPagosDeVenta(parametroDeRuta(req, "id")) });
});

// --- /api/pagos-cliente ----------------------------------------------------------

export const rutasPagosCliente: Router = Router();
rutasPagosCliente.use(exigirAutenticacion);

/** Abonos de un periodo, para el reporte de cobros. */
rutasPagosCliente.post("/consulta-rango", verVentas, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  const fechaOpcional = (nombre: string) =>
    datos[nombre] === undefined || datos[nombre] === null ? undefined : campoFecha(datos, nombre);

  const filas = await listarPagosEnRango({
    desde: fechaOpcional("desde"),
    hasta: fechaOpcional("hasta"),
    ventaIds: listaDeIds(datos, "ventaIds"),
  });
  res.status(200).json({ filas });
});

rutasPagosCliente.post("/", puedeCrearAbonoCliente, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  const fila = await crearPagoCliente({
    ventaId: campoTexto(datos, "ventaId"),
    fecha: campoFecha(datos, "fecha"),
    monto: campoNumero(datos, "monto", { estricto: true }),
  });
  res.status(201).json({ fila });
});

rutasPagosCliente.delete("/:id", puedeEliminarAbonoCliente, async (req, res) => {
  await eliminarPagoCliente(parametroDeRuta(req, "id"));
  res.status(204).end();
});
