import type { Request, Response } from "express";
import { ErrorAutenticacion } from "../../compartido/errores.js";
import { cambiarContrasenaPropia, iniciarSesion } from "./autenticacion.js";
import {
  validarCredenciales,
  validarNuevaContrasena,
  validarSolicitudRecuperacion,
  validarTokenRecuperacion,
} from "./esquema.js";
import {
  comprobarEnlace,
  restablecerContrasena,
  solicitarRecuperacion,
} from "./recuperacion.js";

/**
 * `POST /api/acceso/iniciar-sesion`
 *
 * Devuelve los tokens de Supabase para que el navegador instale la sesión con
 * `setSession`. No devuelve el usuario, el rol ni los permisos: eso lo resuelve
 * el frontend leyendo Supabase con la sesión ya puesta, igual que en cualquier
 * otra carga de la aplicación.
 */
export async function postIniciarSesion(req: Request, res: Response): Promise<void> {
  const credenciales = validarCredenciales(req.body);
  const sesion = await iniciarSesion(credenciales);
  res.status(200).json({ sesion });
}

/**
 * `POST /api/acceso/cambiar-contrasena`
 *
 * Cambia la contraseña de quien llama y levanta su cambio obligatorio, si lo
 * tenía. Devuelve un token de sesión nuevo y cierra las demás sesiones.
 *
 * Exige sesión, pero **no** exige permiso sobre ningún módulo: es una acción
 * sobre uno mismo, y precisamente quien la necesita es quien todavía no puede
 * usar el sistema.
 */
export async function postCambiarContrasena(
  req: Request,
  res: Response,
): Promise<void> {
  const solicitante = req.solicitante;
  if (!solicitante) throw new ErrorAutenticacion("No se pudo verificar tu sesión.");

  const sesion = await cambiarContrasenaPropia(solicitante, validarNuevaContrasena(req.body));
  // Token nuevo: el anterior quedó invalidado junto con las demás sesiones.
  res.status(200).json({ sesion });
}

/**
 * `GET /api/acceso/sesion`
 *
 * Confirma que el token sigue siendo válido y devuelve a quién pertenece. El
 * frontend lo usa al recargar la página para recuperar la sesión.
 */
export function getSesion(req: Request, res: Response): void {
  const solicitante = req.solicitante;
  if (!solicitante) throw new ErrorAutenticacion("No se pudo verificar tu sesión.");

  res.status(200).json({
    sesion: { authUserId: solicitante.usuario.id, correo: solicitante.correo },
  });
}

/**
 * `POST /api/acceso/recuperar-contrasena`
 *
 * Envía el enlace de recuperación al correo de la cuenta. Siempre responde 202
 * con el mismo cuerpo, exista o no: ver `solicitarRecuperacion`.
 */
export async function postRecuperarContrasena(req: Request, res: Response): Promise<void> {
  await solicitarRecuperacion(validarSolicitudRecuperacion(req.body));
  res.status(202).end();
}

/**
 * `POST /api/acceso/comprobar-enlace`
 *
 * Dice si el enlace del correo todavía sirve, antes de que la persona escriba
 * la contraseña nueva. Devuelve solo el nombre, para saludarla.
 */
export async function postComprobarEnlace(req: Request, res: Response): Promise<void> {
  const datos = await comprobarEnlace(validarTokenRecuperacion(req.body));
  res.status(200).json(datos);
}

/**
 * `POST /api/acceso/restablecer-contrasena`
 *
 * Pone la contraseña nueva con el token del enlace. No inicia sesión: la
 * persona entra después con su contraseña nueva.
 */
export async function postRestablecerContrasena(req: Request, res: Response): Promise<void> {
  const token = validarTokenRecuperacion(req.body);
  const contrasena = validarNuevaContrasena(req.body);
  await restablecerContrasena(token, contrasena);
  res.status(204).end();
}
