import type { NextFunction, Request, Response } from "express";
import { ErrorAutenticacion } from "../compartido/errores.js";
import { huellaContrasena, huellasIguales, verificarToken } from "../compartido/tokens.js";
import { buscarUsuarioParaSesion } from "../modulos/acceso/servicio.js";

/**
 * Valida el token de sesión que viaja en `Authorization: Bearer <jwt>`.
 *
 * La firma se verifica aquí mismo, sin llamadas externas. Después se carga el
 * usuario desde la base en cada petición: así, si un administrador lo
 * desactiva o lo elimina, deja de pasar de inmediato aunque su token siga
 * vigente. Lo mismo si su contraseña cambió después de emitir el token (ver
 * `compartido/tokens.ts`).
 */
export async function exigirAutenticacion(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const cabecera = req.header("authorization") ?? "";
  const [esquema, token] = cabecera.split(" ");

  if (esquema?.toLowerCase() !== "bearer" || !token?.trim()) {
    throw new ErrorAutenticacion("Falta el token de sesión. Vuelve a iniciar sesión.");
  }

  const { usuarioId, huella } = verificarToken(token.trim());
  const encontrado = await buscarUsuarioParaSesion(usuarioId);

  if (!encontrado) {
    throw new ErrorAutenticacion("Tu usuario ya no existe. Contacta al administrador.");
  }
  const { usuario, hashContrasena } = encontrado;

  // Primero lo desactivado: es lo que la persona necesita saber.
  if (!usuario.activo) {
    throw new ErrorAutenticacion("Tu usuario está desactivado. Contacta al administrador.");
  }

  if (!huellasIguales(huella, huellaContrasena(hashContrasena))) {
    throw new ErrorAutenticacion(
      "Tu contraseña cambió, así que esta sesión se cerró. Vuelve a iniciar sesión.",
    );
  }

  req.solicitante = {
    authUserId: usuario.id,
    correo: usuario.correo.toLowerCase(),
    usuario,
  };
  next();
}
