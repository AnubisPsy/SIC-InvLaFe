import { Router } from "express";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { permisosDelRol } from "../acceso/servicio.js";
import { obtenerPendientes } from "./servicio.js";

/**
 * `GET /api/pendientes`: no exige un módulo concreto porque combina varios.
 * Cada sección decide por su cuenta con los permisos del rol; un rol sin
 * ninguno recibe todas en `null`.
 */
export const rutasPendientes: Router = Router();
rutasPendientes.use(exigirAutenticacion);

rutasPendientes.get("/", async (req, res) => {
  const puede = await permisosDelRol(req.solicitante?.usuario.rolId ?? null);
  res.status(200).json(await obtenerPendientes(puede));
});
