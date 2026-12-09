import { createHmac, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { leerEntorno } from "../config/entorno.js";
import { ErrorAutenticacion } from "./errores.js";

/**
 * Tokens de sesión (JWT).
 *
 * Un JWT es un texto firmado con `JWT_SECRETO`. Dentro lleva el id del usuario
 * (`sub`), la fecha de expiración y una huella de su contraseña (`h`). Como
 * solo este servidor conoce la clave, nadie puede fabricar ni modificar un
 * token sin que la firma deje de cuadrar.
 *
 * La huella hace que **cambiar la contraseña cierre las sesiones abiertas**:
 * el middleware la compara con la contraseña actual en cada petición, y un
 * token emitido con la anterior deja de valer. Vale para cualquier cambio:
 * por recuperación, propio o hecho por un administrador.
 */
export interface TokenEmitido {
  token: string;
  /** Momento en que el token deja de ser válido, en formato ISO. */
  expiraEn: string;
}

/** Lo que trae un token de sesión válido. */
export interface CargaSesion {
  usuarioId: string;
  huella: string;
}

const SESION_INVALIDA = "Tu sesión expiró o no es válida. Vuelve a iniciar sesión.";

/**
 * Huella de la contraseña cifrada. Es un HMAC con `JWT_SECRETO`, no un hash
 * simple: el contenido de un JWT se puede leer, y así la huella no sirve para
 * probar contraseñas sin conocer la clave del servidor.
 */
export function huellaContrasena(hash: string | null): string {
  return createHmac("sha256", leerEntorno().jwtSecreto)
    .update(`sesion:${hash ?? ""}`)
    .digest("base64url")
    .slice(0, 22);
}

export function huellasIguales(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Emite un token de sesión ligado a la contraseña cifrada actual del usuario. */
export function emitirToken(usuarioId: string, hashContrasena: string | null): TokenEmitido {
  const entorno = leerEntorno();

  const token = jwt.sign({ h: huellaContrasena(hashContrasena) }, entorno.jwtSecreto, {
    algorithm: "HS256",
    subject: usuarioId,
    expiresIn: entorno.jwtDuracion as jwt.SignOptions["expiresIn"],
  });

  const { exp } = jwt.decode(token) as { exp: number };
  return { token, expiraEn: new Date(exp * 1000).toISOString() };
}

/**
 * Verifica la firma y la vigencia del token, o lanza 401. La huella se
 * compara después, en el middleware, contra la contraseña actual.
 */
export function verificarToken(token: string): CargaSesion {
  try {
    const carga = jwt.verify(token, leerEntorno().jwtSecreto, {
      algorithms: ["HS256"],
    });
    if (typeof carga === "string" || !carga.sub) throw new Error("Token sin sujeto");
    // Los tokens anteriores a la huella no la traen: se rechazan y la persona
    // vuelve a entrar una vez.
    if (typeof carga.h !== "string") throw new Error("Token sin huella");
    return { usuarioId: carga.sub, huella: carga.h };
  } catch {
    throw new ErrorAutenticacion(SESION_INVALIDA);
  }
}
