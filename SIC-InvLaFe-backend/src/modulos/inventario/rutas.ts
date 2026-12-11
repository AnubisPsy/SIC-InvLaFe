import { Router } from "express";
import { filtroFecha, filtroLimite, filtroTexto } from "../../compartido/consultas.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import { consultarCuadre, resumirCuadre, type FiltroCuadre } from "./cuadre.js";

const LIMITE_POR_DEFECTO = 500;

export const rutasCuadre: Router = Router();
rutasCuadre.use(exigirAutenticacion);

/** `GET /api/cuadre`: cada lote con sus cifras de cuadre y el resumen del mismo conjunto. */
rutasCuadre.get("/", exigirPermiso(MODULOS.CUADRE_GALONES, "ver"), async (req, res) => {
  const filtro: FiltroCuadre = {
    desde: filtroFecha(req, "desde"),
    hasta: filtroFecha(req, "hasta"),
    proveedorId: filtroTexto(req, "proveedorId"),
    productoId: filtroTexto(req, "productoId"),
    busqueda: filtroTexto(req, "busqueda"),
    limite: filtroLimite(req, LIMITE_POR_DEFECTO),
  };
  const [lotes, resumen] = await Promise.all([consultarCuadre(filtro), resumirCuadre(filtro)]);
  res.status(200).json({ lotes, resumen });
});
