import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { ErrorHttp, ErrorValidacion } from "../../compartido/errores.js";
import { pareceCorreo } from "../../compartido/validacion.js";
import { leerEntorno } from "../../config/entorno.js";
import { correoDisponible, enviarCorreo } from "../../infraestructura/correo.js";
import { consultar } from "../../infraestructura/db/pool.js";
import { cifrarContrasena } from "./autenticacion.js";
import {
  buscarUsuarioPorCorreo,
  buscarUsuarioPorId,
  buscarUsuarioPorNombreUsuario,
  obtenerHashContrasena,
  type UsuarioSistema,
} from "./servicio.js";

/**
 * Recuperación de contraseña por correo.
 *
 * El enlace del correo lleva un token firmado, sin nada guardado en la base:
 *
 * - **Caduca** a los `MINUTOS_VALIDEZ` minutos.
 * - **Sirve una sola vez.** Lleva una huella de la contraseña actual. Al
 *   cambiarla, la huella deja de coincidir y el enlace ya no vale, igual que
 *   cualquier otro enlace pedido antes.
 * - **No sirve como sesión** ni al revés: se firma con una clave derivada de
 *   `JWT_SECRETO` solo para esto y con su propia audiencia.
 */
const MINUTOS_VALIDEZ = 30;
const AUDIENCIA = "restablecer-contrasena";

/** Tiempo mínimo entre dos correos a la misma cuenta, para no saturar su bandeja. */
const ESPERA_ENTRE_CORREOS_MS = 2 * 60 * 1000;
const ultimosEnvios = new Map<string, number>();

const ENLACE_INVALIDO =
  "El enlace no es válido o ya expiró. Pide uno nuevo desde «¿Olvidaste tu contraseña?».";

function claveDeFirma(): Buffer {
  return createHmac("sha256", leerEntorno().jwtSecreto).update(AUDIENCIA).digest();
}

function huella(hash: string): string {
  return createHash("sha256")
    .update(hash)
    .digest("base64url")
    .slice(0, 22);
}

function iguales(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

function urlBase(): string {
  const entorno = leerEntorno();
  return (
    entorno.urlPublica ??
    // Solo en desarrollo: el primer origen de CORS suele ser el de Vite.
    entorno.origenesPermitidos[0] ??
    `http://localhost:${entorno.puerto}`
  );
}

/** Escapa el texto antes de meterlo en el HTML del correo. */
function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function armarCorreo(usuario: UsuarioSistema, enlace: string) {
  const nombre = usuario.nombre.split(" ")[0] || usuario.nombre;
  const asunto = "Restablece tu contraseña de SIC Inversiones La Fe";

  const texto = [
    `Hola, ${nombre}:`,
    "",
    "Alguien pidió restablecer la contraseña de tu cuenta en SIC Inversiones La Fe.",
    "Para elegir una nueva, abre este enlace:",
    "",
    enlace,
    "",
    `El enlace vence en ${MINUTOS_VALIDEZ} minutos y sirve una sola vez.`,
    "Si no lo pediste tú, ignora este correo: tu contraseña no cambia.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px;background:#f4f6f7;font-family:Arial,Helvetica,sans-serif;color:#1d2427">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde3e5;border-radius:8px">
    <tr><td style="padding:24px 28px;border-bottom:3px solid #0e5a6b">
      <strong style="font-size:16px;color:#0e5a6b">SIC · Inversiones La Fe</strong>
    </td></tr>
    <tr><td style="padding:28px">
      <p style="margin:0 0 16px;font-size:15px">Hola, ${escaparHtml(nombre)}:</p>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5">Alguien pidió restablecer la contraseña de tu cuenta. Para elegir una nueva, usa este botón:</p>
      <p style="margin:0 0 24px"><a href="${escaparHtml(enlace)}" style="display:inline-block;padding:12px 20px;background:#0e5a6b;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;font-size:15px">Elegir nueva contraseña</a></p>
      <p style="margin:0 0 8px;font-size:13px;color:#56656b;line-height:1.5">El enlace vence en ${MINUTOS_VALIDEZ} minutos y sirve una sola vez.</p>
      <p style="margin:0;font-size:13px;color:#56656b;line-height:1.5">Si no lo pediste tú, ignora este correo: tu contraseña no cambia.</p>
    </td></tr>
  </table>
</body>
</html>`;

  return { asunto, texto, html };
}

async function emitirEnlace(usuario: UsuarioSistema, hash: string): Promise<string> {
  const token = jwt.sign({ h: huella(hash) }, claveDeFirma(), {
    algorithm: "HS256",
    subject: usuario.id,
    audience: AUDIENCIA,
    expiresIn: `${MINUTOS_VALIDEZ}m`,
  });
  // En la consulta (?) y no en el fragmento (#): Cloudflare Access, si pide
  // identificarse antes, devuelve a la dirección sin el fragmento, que nunca
  // llega al servidor. La pantalla lo quita de la barra al abrirse, y la app
  // no carga nada de terceros, así que no viaja en la cabecera Referer.
  return `${urlBase()}/restablecer-contrasena?token=${encodeURIComponent(token)}`;
}

/**
 * Pide el correo de recuperación.
 *
 * Responde lo mismo exista o no la cuenta, y el envío ocurre después de
 * responder: ni el mensaje ni el tiempo de respuesta delatan qué usuarios
 * existen.
 */
export async function solicitarRecuperacion(identificador: string): Promise<void> {
  if (!correoDisponible()) {
    throw new ErrorHttp(
      503,
      "INFRAESTRUCTURA",
      "La recuperación por correo todavía no está configurada. Pide al administrador que te asigne una contraseña nueva.",
    );
  }

  void (async () => {
    try {
      const usuario = pareceCorreo(identificador)
        ? await buscarUsuarioPorCorreo(identificador)
        : await buscarUsuarioPorNombreUsuario(identificador);
      if (!usuario || !usuario.activo) return;
      // Sin contraseña asignada, la cuenta todavía no puede entrar: la habilita
      // el administrador, no un enlace pedido por correo.
      const hash = await obtenerHashContrasena(usuario.id);
      if (!hash) return;

      const ahora = Date.now();
      const anterior = ultimosEnvios.get(usuario.id);
      if (anterior && ahora - anterior < ESPERA_ENTRE_CORREOS_MS) return;
      ultimosEnvios.set(usuario.id, ahora);
      if (ultimosEnvios.size > 1000) {
        for (const [id, momento] of ultimosEnvios) {
          if (ahora - momento >= ESPERA_ENTRE_CORREOS_MS) ultimosEnvios.delete(id);
        }
      }

      const enlace = await emitirEnlace(usuario, hash);
      await enviarCorreo({ para: usuario.correo, ...armarCorreo(usuario, enlace) });
    } catch (error) {
      console.error("[recuperación] No se pudo enviar el correo:", error);
    }
  })();
}

/** Comprueba el token del enlace y devuelve el usuario y su contraseña cifrada actual. */
async function verificarEnlace(
  token: string,
): Promise<{ usuario: UsuarioSistema; hash: string }> {
  let carga: jwt.JwtPayload;
  try {
    const verificada = jwt.verify(token, claveDeFirma(), {
      algorithms: ["HS256"],
      audience: AUDIENCIA,
    });
    if (typeof verificada === "string" || !verificada.sub) throw new Error();
    carga = verificada;
  } catch {
    throw new ErrorValidacion(ENLACE_INVALIDO);
  }

  const usuario = await buscarUsuarioPorId(carga.sub as string);
  if (!usuario || !usuario.activo) throw new ErrorValidacion(ENLACE_INVALIDO);

  const hash = await obtenerHashContrasena(usuario.id);
  if (!hash || typeof carga.h !== "string" || !iguales(carga.h, huella(hash))) {
    throw new ErrorValidacion(ENLACE_INVALIDO);
  }
  return { usuario, hash };
}

/** Comprueba el enlace sin cambiar nada, para avisar antes de que escriba la clave. */
export async function comprobarEnlace(token: string): Promise<{ nombre: string }> {
  const { usuario } = await verificarEnlace(token);
  return { nombre: usuario.nombre };
}

/** Pone la contraseña nueva. Al cambiarla, este enlace y los anteriores dejan de valer. */
export async function restablecerContrasena(token: string, contrasena: string): Promise<void> {
  const { usuario, hash: anterior } = await verificarEnlace(token);
  const nuevo = await cifrarContrasena(contrasena);

  // La condición sobre la contraseña anterior hace que, si llegan dos envíos
  // con el mismo enlace a la vez, solo el primero la cambie.
  const filas = await consultar<{ id: number }>(
    `update usuarios set contrasena_hash = $1, debe_cambiar_contrasena = 0
     output inserted.id
     where id = $2 and contrasena_hash = $3`,
    [nuevo, usuario.id, anterior],
    "guardar tu contraseña nueva",
  );
  if (filas.length === 0) throw new ErrorValidacion(ENLACE_INVALIDO);
  ultimosEnvios.delete(usuario.id);
}
