import { Router } from "express";
import { parametroDeRuta } from "../../compartido/http.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirAlgunPermiso, exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS } from "../acceso/modulos.js";
import { LECTORES_PRODUCTOS } from "../catalogos/rutas.js";
import {
  crearCategoria,
  eliminarCategoria,
  listarCategorias,
  renombrarCategoria,
  validarNombreCategoria,
} from "./servicio.js";

/**
 * Categorías de producto.
 *
 * - GET    /       → { registros: [...] }   ver en alguna pantalla que lee productos (Control de aceite usa el nombre de Aceite)
 * - POST   /       → { registro: {...} }    crear en Productos
 * - PATCH  /:id    → { registro: {...} }    editar en Productos (solo el nombre)
 * - DELETE /:id    → 204                    eliminar en Productos; no las del sistema ni las que se usan
 */
export const rutasCategorias: Router = Router();
rutasCategorias.use(exigirAutenticacion);

rutasCategorias.get("/", exigirAlgunPermiso(LECTORES_PRODUCTOS, "ver"), async (_req, res) => {
  res.status(200).json({ registros: await listarCategorias() });
});

rutasCategorias.post("/", exigirPermiso(MODULOS.PRODUCTOS, "crear"), async (req, res) => {
  res.status(201).json({ registro: await crearCategoria(validarNombreCategoria(req.body)) });
});

rutasCategorias.patch("/:id", exigirPermiso(MODULOS.PRODUCTOS, "editar"), async (req, res) => {
  const registro = await renombrarCategoria(parametroDeRuta(req, "id"), validarNombreCategoria(req.body));
  res.status(200).json({ registro });
});

rutasCategorias.delete("/:id", exigirPermiso(MODULOS.PRODUCTOS, "eliminar"), async (req, res) => {
  await eliminarCategoria(parametroDeRuta(req, "id"));
  res.status(204).end();
});
