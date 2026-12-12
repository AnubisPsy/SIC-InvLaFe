import { Router, type Request } from "express";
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
import { exigirAlgunPermiso, exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import {
  crearPagoCliente,
  crearVenta,
  eliminarPagoCliente,
  eliminarVenta,
  deudaPorCliente,
  listarPagosDeVenta,
  listarVentas,
  listarVentasPorLotes,
  movimientosCliente,
  obtenerVenta,
  reportePorFactura,
  resumirVentas,
  type FiltroVentas,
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

/** Filtros del listado, del resumen y del reporte por factura: los mismos. */
function filtroVentas(req: Request): FiltroVentas {
  return {
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    clienteId: filtroTexto(req, "clienteId"),
    loteCompraId: filtroTexto(req, "loteCompraId"),
    productoId: filtroTexto(req, "productoId"),
    soloConSaldo: filtroBooleano(req, "soloConSaldo"),
    busqueda: filtroTexto(req, "busqueda"),
  };
}

// --- /api/ventas -----------------------------------------------------------------

/** Ventas y abonos de clientes: las pantallas de Control de carga y Cobro a clientes. */
const verVentas = exigirAlgunPermiso([MODULOS.CONTROL_CARGA, MODULOS.COBRO_CLIENTES], "ver");

/** Ventas de ciertos lotes: además las lee Cuadre de galones para cuadrar cada lote. */
const verVentasDeLotes = exigirAlgunPermiso(
  [MODULOS.CONTROL_CARGA, MODULOS.COBRO_CLIENTES, MODULOS.CUADRE_GALONES],
  "ver",
);

/**
 * Registrar y anular una venta suelta: solo Control de carga. Cotizaciones
 * crea y anula sus ventas con sus propias operaciones (convertir y anular
 * conversión), que no pasan por estas rutas.
 */
const puedeCrearVenta = exigirPermiso(MODULOS.CONTROL_CARGA, "crear");
const puedeAnularVenta = exigirPermiso(MODULOS.CONTROL_CARGA, "eliminar");

const puedeCrearAbonoCliente = exigirPermiso(MODULOS.COBRO_CLIENTES, "crear");
const puedeEliminarAbonoCliente = exigirPermiso(MODULOS.COBRO_CLIENTES, "eliminar");

export const rutasVentas: Router = Router();
rutasVentas.use(exigirAutenticacion);

rutasVentas.get("/", verVentas, async (req, res) => {
  const filas = await listarVentas({ ...filtroVentas(req), limite: filtroLimite(req, LIMITE_POR_DEFECTO) });
  res.status(200).json({ filas });
});

/** Totales de todas las ventas del filtro, sin el tope del listado. */
rutasVentas.get("/resumen", verVentas, async (req, res) => {
  res.status(200).json({ resumen: await resumirVentas(filtroVentas(req)) });
});

/** Reporte de Control de carga: una fila por factura, con todo el filtro. */
rutasVentas.get("/por-factura", verVentas, async (req, res) => {
  res.status(200).json(await reportePorFactura(filtroVentas(req)));
});

/** Deuda por cliente de Cobros: ventas con saldo del filtro, sumadas por cliente. */
rutasVentas.get("/deuda-por-cliente", verVentas, async (req, res) => {
  res.status(200).json({ clientes: await deudaPorCliente(filtroVentas(req)) });
});

/** Reporte de cobro a clientes: aperturas y abonos con su saldo, y los totales. */
rutasVentas.get("/movimientos", verVentas, async (req, res) => {
  const { soloConSaldo: _ignorado, ...filtro } = filtroVentas(req);
  res.status(200).json(await movimientosCliente(filtro));
});

/** Es POST porque la lista de lotes puede ser larga y no cabría en la URL. */
rutasVentas.post("/por-lotes", verVentasDeLotes, async (req, res) => {
  const ids = listaDeIds(cuerpoObjeto(req.body), "loteCompraIds") ?? [];
  res.status(200).json({ filas: await listarVentasPorLotes(ids) });
});

rutasVentas.get("/:id", verVentas, async (req, res) => {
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

rutasPagosCliente.post("/", puedeCrearAbonoCliente, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  const fila = await crearPagoCliente({
    ventaId: campoTexto(datos, "ventaId"),
    fecha: campoFecha(datos, "fecha"),
    monto: campoNumero(datos, "monto", { estricto: true, monto: true }),
  });
  res.status(201).json({ fila });
});

rutasPagosCliente.delete("/:id", puedeEliminarAbonoCliente, async (req, res) => {
  await eliminarPagoCliente(parametroDeRuta(req, "id"));
  res.status(204).end();
});
