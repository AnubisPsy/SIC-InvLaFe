import { Router, type Request } from "express";
import { filtroBooleano, filtroFecha, filtroLimite, filtroTexto } from "../../compartido/consultas.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import { consultarCuadre, movimientosCuadre, resumirCuadre, type FiltroCuadre } from "./cuadre.js";

const LIMITE_POR_DEFECTO = 500;

export const rutasCuadre: Router = Router();
rutasCuadre.use(exigirAutenticacion);

const verCuadre = exigirPermiso(MODULOS.CUADRE_GALONES, "ver");

/** Filtros de la lista, del resumen y del reporte (el resumen y el reporte ignoran `soloDescuadrados` y el tope). */
function filtroCuadre(req: Request): FiltroCuadre {
  return {
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    proveedorId: filtroTexto(req, "proveedorId"),
    productoId: filtroTexto(req, "productoId"),
    busqueda: filtroTexto(req, "busqueda"),
    soloDescuadrados: filtroBooleano(req, "soloDescuadrados"),
    limite: filtroLimite(req, LIMITE_POR_DEFECTO),
  };
}

/** `GET /api/cuadre`: cada lote con sus cifras de cuadre y el resumen de todo el filtro. */
rutasCuadre.get("/", verCuadre, async (req, res) => {
  const filtro = filtroCuadre(req);
  const [lotes, resumen] = await Promise.all([consultarCuadre(filtro), resumirCuadre(filtro)]);
  res.status(200).json({ lotes, resumen });
});

/** `GET /api/cuadre/movimientos`: el reporte exportable, con una columna por producto con movimiento. */
rutasCuadre.get("/movimientos", verCuadre, async (req, res) => {
  res.status(200).json(await movimientosCuadre(filtroCuadre(req)));
});
