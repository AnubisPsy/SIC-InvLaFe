import { randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import {
  ErrorHttp,
  ErrorValidacion,
  esErrorHttp,
  type CuerpoError,
} from "../compartido/errores.js";
import { verificarToken } from "../compartido/tokens.js";
import { leerEntorno } from "../config/entorno.js";

/**
 * Lo único que ve la persona cuando algo falla por nuestra parte. Sin nada
 * técnico: el detalle queda en el registro, con la referencia que se le da.
 */
export const MENSAJE_INESPERADO =
  "Algo salió mal. Inténtalo de nuevo en unos minutos. Si sigue pasando, avisa al administrador.";

/**
 * Una ruta que no existe es un fallo nuestro (un frontend que llama a algo
 * que ya no está), no algo que la persona pueda arreglar: se trata como error
 * inesperado y el método y la ruta quedan solo en el registro.
 */
export function rutaNoEncontrada(req: Request, _res: Response, next: NextFunction): void {
  next(new ErrorHttp(404, "INFRAESTRUCTURA", `Ruta inexistente: ${req.method} ${req.path}`));
}

/**
 * Quién hizo la petición, para el registro. Si la ruta no llegó a pasar por
 * `exigirAutenticacion` (una ruta inexistente), se lee del token firmado; un
 * token inválido no se registra.
 */
function usuarioDeLaPeticion(req: Request): string {
  if (req.solicitante) return String(req.solicitante.usuario.id);
  const [esquema, token] = (req.header("authorization") ?? "").split(" ");
  if (esquema?.toLowerCase() !== "bearer" || !token) return "-";
  try {
    return `${verificarToken(token.trim()).usuarioId} (sin verificar sesión)`;
  } catch {
    return "-";
  }
}

/** Seis caracteres en mayúscula («A7F3C2»): fácil de dictar y de buscar en journalctl. */
function nuevaReferencia(): string {
  return randomBytes(3).toString("hex").toUpperCase();
}

/** Los errores de `express.json`: cuerpo que no es JSON o que pasa del límite. */
function errorDelCuerpo(error: unknown): ErrorHttp | null {
  const tipo = (error as { type?: unknown } | null)?.type;
  if (tipo === "entity.parse.failed") {
    return new ErrorValidacion("No pudimos leer los datos enviados. Revísalos e inténtalo de nuevo.");
  }
  if (tipo === "entity.too.large") {
    return new ErrorHttp(413, "VALIDACION", "Los datos enviados son demasiado grandes.");
  }
  return null;
}

/**
 * Manejador central de errores: la única salida de error de la API. Todo lo
 * que se lance en una ruta termina aquí (Express 5 reenvía también los
 * rechazos de handlers async).
 *
 * Dos audiencias:
 * - La persona: un error de validación o de negocio (saldo insuficiente,
 *   sesión vencida, sin permiso) sale con su mensaje, que ya está redactado
 *   para ella. Cualquier otra cosa —un fallo de la base, una excepción, una
 *   ruta inexistente— sale con `MENSAJE_INESPERADO` y una referencia corta.
 *   Nunca un stack, SQL ni el texto de mssql, ni en desarrollo.
 * - El registro (journalctl): el error inesperado completo, con referencia,
 *   método, ruta, usuario, código, mensaje, stack y causa original.
 */
export function manejarErrores(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Si ya se empezó a escribir la respuesta, Express debe cerrar la conexión:
  // añadir cabeceras ahora provocaría un error distinto y más confuso.
  if (res.headersSent) {
    next(error);
    return;
  }

  const conocido = esErrorHttp(error) ? error : errorDelCuerpo(error);
  const esperado = conocido !== null && conocido.estado < 500 && conocido.codigo !== "INFRAESTRUCTURA";

  if (esperado) {
    // Los 4xx son de quien llama y no ensucian el registro salvo en desarrollo.
    if (!leerEntorno().esProduccion) {
      const detalle = typeof conocido.causaOriginal === "string" ? ` (${conocido.causaOriginal})` : "";
      console.warn(`[${req.method} ${req.path}] ${conocido.estado} ${conocido.codigo}: ${conocido.message}${detalle}`);
    }
    const cuerpo: CuerpoError = {
      error: {
        codigo: conocido.codigo,
        mensaje: conocido.message,
        ...(conocido.campos && Object.keys(conocido.campos).length > 0 ? { campos: conocido.campos } : {}),
      },
    };
    res.status(conocido.estado).json(cuerpo);
    return;
  }

  const referencia = nuevaReferencia();
  const estado = conocido?.estado ?? 500;
  const usuario = usuarioDeLaPeticion(req);
  const mensajeInterno = error instanceof Error ? error.message : String(error);
  // Una sola entrada por error, con la referencia al principio para que
  // `journalctl -u … | grep A7F3C2` la encuentre entera.
  console.error(
    `[error ${referencia}] ${req.method} ${req.path} usuario=${usuario} estado=${estado} ` +
      `codigo=${conocido?.codigo ?? "NO_CONTROLADO"}: ${mensajeInterno}\n` +
      `${error instanceof Error && error.stack ? error.stack : ""}`,
    ...(conocido?.causaOriginal !== undefined ? ["\ncausa:", conocido.causaOriginal] : []),
  );

  const cuerpo: CuerpoError = {
    error: { codigo: "INFRAESTRUCTURA", mensaje: MENSAJE_INESPERADO, referencia },
  };
  res.status(estado).json(cuerpo);
}
