import { Router, type Request } from "express";
import { ErrorValidacion } from "../../compartido/errores.js";
import {
  campoNumero,
  campoTextoOpcional,
  cuerpoObjeto,
  filtroBooleano,
  filtroFecha,
  filtroLimite,
  filtroLista,
  filtroTexto,
} from "../../compartido/consultas.js";
import { parametroDeRuta } from "../../compartido/http.js";
import { esObjetoPlano } from "../../compartido/validacion.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirAlgunoDe, exigirAlgunPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import {
  crearCompra,
  crearPagoProveedor,
  descontarExistencia,
  devolverExistencia,
  eliminarCompra,
  eliminarPagoProveedor,
  listarCompras,
  listarLotes,
  movimientosProveedor,
  resumirCompras,
  listarPagosDeCompra,
  obtenerCompra,
  obtenerLote,
  type EstadoPago,
  type FiltroCompras,
  type NuevaLinea,
} from "./servicio.js";

/** Mismo tope por defecto que `LIMITE_LOTES_POR_DEFECTO` del frontend. */
const LIMITE_POR_DEFECTO = 500;

/** El id de las compras es un número (bigint), no un UUID. */
function idCompra(texto: string): number {
  const id = Number(texto);
  if (!Number.isInteger(id) || id < 1) throw new ErrorValidacion("El id de la compra no es válido.");
  return id;
}

const idCompraDeRuta = (req: Request) => idCompra(parametroDeRuta(req, "id"));

/** Compras y abonos a proveedor: las pantallas de Pago a proveedor y Control de aceite. */
const verCompras = exigirAlgunPermiso([MODULOS.PAGO_PROVEEDOR, MODULOS.CONTROL_ACEITE], "ver");

/**
 * Lotes: además de las pantallas de compras, los leen Cuadre de galones, Control de
 * carga (elegir el lote al vender) y Cotizaciones (elegir el lote al convertir).
 */
/** Registrar compras y abonos a proveedor. */
const crearCompras = exigirAlgunPermiso([MODULOS.PAGO_PROVEEDOR, MODULOS.CONTROL_ACEITE], "crear");

/** Anular compras y borrar abonos a proveedor. */
const eliminarCompras = exigirAlgunPermiso(
  [MODULOS.PAGO_PROVEEDOR, MODULOS.CONTROL_ACEITE],
  "eliminar",
);

/**
 * Descontar existencia: es el primer paso de registrar una venta, que hacen
 * Control de carga y Cotizaciones al convertir.
 */
const descontarDeLote = exigirAlgunoDe([
  [MODULOS.CONTROL_CARGA, "crear"],
  [MODULOS.COTIZACIONES, "crear"],
]);

/**
 * Devolver existencia: al anular una venta (eliminar en Control de carga) y
 * al deshacer una venta que falló a medias (crear en Control de carga o en
 * Cotizaciones).
 *
 * Descontar y devolver sueltos son una debilidad: dejan mover inventario sin
 * venta. Desaparecen de la API cuando vender, anular y convertir pasen a ser
 * una sola operación del servidor (PR de Ventas y Cotizaciones).
 */
const devolverALote = exigirAlgunoDe([
  [MODULOS.CONTROL_CARGA, "crear"],
  [MODULOS.CONTROL_CARGA, "eliminar"],
  [MODULOS.COTIZACIONES, "crear"],
]);

const verLotes = exigirAlgunPermiso(
  [
    MODULOS.PAGO_PROVEEDOR,
    MODULOS.CONTROL_ACEITE,
    MODULOS.CUADRE_GALONES,
    MODULOS.CONTROL_CARGA,
    MODULOS.COTIZACIONES,
  ],
  "ver",
);

const ESTADOS_PAGO: readonly EstadoPago[] = ["pendiente", "parcial", "pagado"];

/** Filtros del listado, del resumen y de los movimientos: los mismos tres. */
function filtroCompras(req: Request): FiltroCompras {
  const estado = filtroTexto(req, "estadoPago");
  if (estado !== undefined && !ESTADOS_PAGO.includes(estado as EstadoPago)) {
    throw new ErrorValidacion("El filtro «estadoPago» debe ser pendiente, parcial o pagado.");
  }
  return {
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    proveedorId: filtroTexto(req, "proveedorId"),
    productoId: filtroTexto(req, "productoId"),
    productoIds: filtroLista(req, "productoIds"),
    estadoPago: estado as EstadoPago | undefined,
    busqueda: filtroTexto(req, "busqueda"),
  };
}

/** Número tal como vino; si no es número, NaN y lo rechaza la validación. */
const numeroCrudo = (valor: unknown): number => (typeof valor === "number" ? valor : Number.NaN);

// --- /api/compras ----------------------------------------------------------------

export const rutasCompras: Router = Router();
rutasCompras.use(exigirAutenticacion);

rutasCompras.get("/", verCompras, async (req, res) => {
  const filas = await listarCompras({
    ...filtroCompras(req),
    limite: filtroLimite(req, LIMITE_POR_DEFECTO),
  });
  res.status(200).json({ filas });
});

/** Totales de todas las compras del filtro, sin el tope del listado. */
rutasCompras.get("/resumen", verCompras, async (req, res) => {
  res.status(200).json({ resumen: await resumirCompras(filtroCompras(req)) });
});

/** Reporte de pago a proveedor: aperturas y abonos con su saldo, más los totales. */
rutasCompras.get("/movimientos", verCompras, async (req, res) => {
  const { estadoPago: _, ...filtro } = filtroCompras(req);
  res.status(200).json(await movimientosProveedor(filtro));
});

rutasCompras.get("/:id", verCompras, async (req, res) => {
  res.status(200).json({ fila: await obtenerCompra(idCompraDeRuta(req)) });
});

rutasCompras.post("/", crearCompras, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  if (!Array.isArray(datos.lineas)) {
    throw new ErrorValidacion("Envía los productos de la compra en «lineas».");
  }

  // Los valores se pasan tal como vienen: `crearCompra` valida todo junto y
  // devuelve cada error en su campo (`lineas.<índice>.<campo>`).
  const lineas: NuevaLinea[] = datos.lineas.map((linea) => {
    if (!esObjetoPlano(linea)) throw new ErrorValidacion("Cada línea debe ser un objeto.");
    return {
      productoId: typeof linea.productoId === "string" ? linea.productoId.trim() : "",
      cantidadComprada: numeroCrudo(linea.cantidadComprada),
      precioUnitario: numeroCrudo(linea.precioUnitario),
    };
  });

  const fila = await crearCompra({
    proveedorId: typeof datos.proveedorId === "string" ? datos.proveedorId.trim() : "",
    fecha: typeof datos.fecha === "string" ? datos.fecha.trim() : "",
    numeroFactura: campoTextoOpcional(datos, "numeroFactura"),
    valorFactura: numeroCrudo(datos.valorFactura),
    lineas,
  });
  res.status(201).json({ fila });
});

rutasCompras.delete("/:id", eliminarCompras, async (req, res) => {
  await eliminarCompra(idCompraDeRuta(req));
  res.status(204).end();
});

rutasCompras.get("/:id/pagos", verCompras, async (req, res) => {
  res.status(200).json({ filas: await listarPagosDeCompra(idCompraDeRuta(req)) });
});

// --- /api/lotes ------------------------------------------------------------------

export const rutasLotes: Router = Router();
rutasLotes.use(exigirAutenticacion);

rutasLotes.get("/", verLotes, async (req, res) => {
  const filas = await listarLotes({
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    proveedorId: filtroTexto(req, "proveedorId"),
    productoId: filtroTexto(req, "productoId"),
    productoIds: filtroLista(req, "productoIds"),
    soloDisponibles: filtroBooleano(req, "soloDisponibles"),
    limite: filtroLimite(req, LIMITE_POR_DEFECTO),
  });
  res.status(200).json({ filas });
});

rutasLotes.get("/:id", verLotes, async (req, res) => {
  res.status(200).json({ fila: await obtenerLote(parametroDeRuta(req, "id")) });
});

rutasLotes.post("/:id/descontar", descontarDeLote, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  const aplicado = await descontarExistencia(
    parametroDeRuta(req, "id"),
    campoNumero(datos, "cantidad", { estricto: true }),
    campoNumero(datos, "disponibleEsperada"),
  );
  res.status(200).json({ aplicado });
});

rutasLotes.post("/:id/devolver", devolverALote, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  await devolverExistencia(
    parametroDeRuta(req, "id"),
    campoNumero(datos, "cantidad", { estricto: true }),
  );
  res.status(204).end();
});

// --- /api/pagos-proveedor --------------------------------------------------------

export const rutasPagosProveedor: Router = Router();
rutasPagosProveedor.use(exigirAutenticacion);

rutasPagosProveedor.post("/", crearCompras, async (req, res) => {
  const datos = cuerpoObjeto(req.body);
  const fila = await crearPagoProveedor({
    compraId: idCompra(String(datos.compraId ?? "")),
    fecha: typeof datos.fecha === "string" ? datos.fecha.trim() : "",
    monto: numeroCrudo(datos.monto),
  });
  res.status(201).json({ fila });
});

rutasPagosProveedor.delete("/:id", eliminarCompras, async (req, res) => {
  await eliminarPagoProveedor(parametroDeRuta(req, "id"));
  res.status(204).end();
});
