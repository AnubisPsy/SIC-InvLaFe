import { createHash, randomBytes } from "node:crypto";
import { ErrorHttp, ErrorValidacion } from "../../compartido/errores.js";
import { pareceCorreo } from "../../compartido/validacion.js";
import { leerEntorno } from "../../config/entorno.js";
import { correoDisponible, enviarCorreo } from "../../infraestructura/correo.js";
import { consultar, transaccion } from "../../infraestructura/db/pool.js";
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
 * - **Token aleatorio de 256 bits**, que solo viaja en el enlace del correo.
 *   En la base (`restablecimientos_contrasena`) se guarda su hash SHA-256:
 *   con una copia de la base no se puede armar un enlace válido.
 * - **Vence** a los `MINUTOS_VALIDEZ` minutos y **sirve una sola vez**: al
 *   usarlo se marca `usado_en`, igual que los anteriores cuando sale uno nuevo.
 * - **No revela qué cuentas existen**: la respuesta es la misma y el correo se
 *   envía después de responder.
 * - **Límites**: por IP en la ruta (`rutas.ts`) y por cuenta aquí, contando en
 *   la base: sobreviven a un reinicio.
 * - Al cambiar la contraseña, **las sesiones abiertas se cierran** (ver
 *   `compartido/tokens.ts`).
 */
const MINUTOS_VALIDEZ = 30;
/** Correos de recuperación por cuenta en una hora. */
const MAXIMO_POR_HORA = 3;
/** Segundos mínimos entre dos correos a la misma cuenta. */
const ESPERA_ENTRE_CORREOS_S = 120;

const ENLACE_INVALIDO =
  "El enlace no es válido o ya expiró. Pide uno nuevo desde «¿Olvidaste tu contraseña?».";

/** 32 bytes en base64url: siempre 43 caracteres de este alfabeto. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

function hashDeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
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

/**
 * Si la cuenta no llegó a su límite, crea el token, guarda su hash y devuelve
 * el token con el id de su fila; si llegó, `null`.
 *
 * El conteo y la inserción van en la misma transacción, con `UPDLOCK,
 * HOLDLOCK` sobre las filas de la cuenta: dos pedidos simultáneos se ordenan y
 * el segundo ya cuenta el del primero, así que el límite no se salta enviando
 * muchos a la vez.
 */
async function reservarEnlace(usuarioId: string): Promise<{ token: string; id: number } | null> {
  return transaccion(async (tx) => {
    const [uso] = await consultar<{ en_la_hora: number; ultimo_hace_s: number | null }>(
      `select count(*) as en_la_hora,
              datediff(second, max(creado_en), sysdatetimeoffset()) as ultimo_hace_s
         from restablecimientos_contrasena with (updlock, holdlock)
        where usuario_id = $1 and creado_en > dateadd(hour, -1, sysdatetimeoffset())`,
      [usuarioId],
      "revisar los envíos recientes",
      tx,
    );
    if (
      uso &&
      (uso.en_la_hora >= MAXIMO_POR_HORA ||
        (uso.ultimo_hace_s !== null && uso.ultimo_hace_s < ESPERA_ENTRE_CORREOS_S))
    ) {
      return null;
    }

    const token = randomBytes(32).toString("base64url");
    const [fila] = await consultar<{ id: number }>(
      `insert into restablecimientos_contrasena (usuario_id, token_hash, expira_en)
       output inserted.id
       values ($1, $2, dateadd(minute, ${MINUTOS_VALIDEZ}, sysdatetimeoffset()))`,
      [usuarioId, hashDeToken(token)],
      "guardar el enlace de recuperación",
      tx,
    );
    if (!fila) throw new Error("No se pudo guardar el enlace de recuperación.");
    return { token, id: fila.id };
  }, "preparar el enlace de recuperación");
}

/**
 * En la consulta (?) y no en el fragmento (#): Cloudflare Access, si pide
 * identificarse antes, devuelve a la dirección sin el fragmento, que nunca
 * llega al servidor. La pantalla lo quita de la barra al abrirse, y la app no
 * carga nada de terceros, así que no viaja en la cabecera Referer.
 */
function enlaceDe(token: string): string {
  return `${urlBase()}/restablecer-contrasena?token=${token}`;
}

/**
 * Pide el correo de recuperación.
 *
 * Responde lo mismo exista o no la cuenta, y el trabajo ocurre después de
 * responder: ni el mensaje ni el tiempo de respuesta delatan qué cuentas
 * existen o cuáles llegaron a su límite.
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
      if (!(await obtenerHashContrasena(usuario.id))) return;

      const reserva = await reservarEnlace(usuario.id);
      if (!reserva) {
        console.info(`[recuperación] Límite por cuenta alcanzado (usuario ${usuario.id}).`);
        return;
      }

      let idResend: string | null;
      try {
        idResend = await enviarCorreo({
          para: usuario.correo,
          ...armarCorreo(usuario, enlaceDe(reserva.token)),
        });
      } catch (error) {
        // El correo no salió: se borra el enlace nuevo, así no cuenta para el
        // límite y el anterior, si lo había, sigue sirviendo.
        await consultar(
          "delete from restablecimientos_contrasena where id = $1",
          [reserva.id],
          "descartar el enlace no enviado",
        ).catch(() => undefined);
        throw error;
      }

      // Solo ahora, con el correo nuevo enviado, dejan de valer los anteriores.
      await consultar(
        `update restablecimientos_contrasena set usado_en = sysdatetimeoffset()
          where usuario_id = $1 and usado_en is null and id <> $2`,
        [usuario.id, reserva.id],
        "anular los enlaces anteriores",
      );
      console.info(
        `[recuperación] Correo enviado (usuario ${usuario.id}${idResend ? `, Resend ${idResend}` : ""}).`,
      );

      // Limpieza de paso: lo de más de una semana ya no sirve ni para los límites.
      await consultar(
        "delete from restablecimientos_contrasena where creado_en < dateadd(day, -7, sysdatetimeoffset())",
        [],
        "limpiar enlaces viejos",
      );
    } catch (error) {
      console.error(
        "[recuperación] No se pudo enviar el correo:",
        error instanceof Error ? error.message : error,
      );
    }
  })();
}

/** Usuario al que pertenece un enlace vigente y sin usar, o error de enlace inválido. */
async function verificarEnlace(token: string): Promise<UsuarioSistema> {
  if (!FORMATO_TOKEN.test(token)) throw new ErrorValidacion(ENLACE_INVALIDO);

  const [fila] = await consultar<{ usuario_id: number }>(
    `select usuario_id from restablecimientos_contrasena
      where token_hash = $1 and usado_en is null and expira_en > sysdatetimeoffset()`,
    [hashDeToken(token)],
    "comprobar el enlace",
  );
  const usuario = fila ? await buscarUsuarioPorId(String(fila.usuario_id)) : null;
  if (!usuario || !usuario.activo) throw new ErrorValidacion(ENLACE_INVALIDO);
  return usuario;
}

/** Comprueba el enlace sin cambiar nada, para avisar antes de que escriba la clave. */
export async function comprobarEnlace(token: string): Promise<{ nombre: string }> {
  const usuario = await verificarEnlace(token);
  return { nombre: usuario.nombre };
}

/**
 * Pone la contraseña nueva. Todo en una transacción: el enlace se marca como
 * usado en la misma operación que lo valida, así que dos envíos simultáneos
 * con el mismo enlace no pueden usarlo los dos.
 */
export async function restablecerContrasena(token: string, contrasena: string): Promise<void> {
  if (!FORMATO_TOKEN.test(token)) throw new ErrorValidacion(ENLACE_INVALIDO);
  const nuevo = await cifrarContrasena(contrasena);

  await transaccion(async (tx) => {
    const [usado] = await consultar<{ usuario_id: number }>(
      `update restablecimientos_contrasena set usado_en = sysdatetimeoffset()
       output inserted.usuario_id
        where token_hash = $1 and usado_en is null and expira_en > sysdatetimeoffset()`,
      [hashDeToken(token)],
      "usar el enlace",
      tx,
    );
    if (!usado) throw new ErrorValidacion(ENLACE_INVALIDO);

    const actualizados = await consultar<{ id: number }>(
      `update usuarios set contrasena_hash = $1, debe_cambiar_contrasena = 0
       output inserted.id
        where id = $2 and activo = 1`,
      [nuevo, usado.usuario_id],
      "guardar tu contraseña nueva",
      tx,
    );
    if (actualizados.length === 0) throw new ErrorValidacion(ENLACE_INVALIDO);

    // Cualquier otro enlace pendiente de la cuenta deja de servir.
    await consultar(
      `update restablecimientos_contrasena set usado_en = sysdatetimeoffset()
        where usuario_id = $1 and usado_en is null`,
      [usado.usuario_id],
      "anular los demás enlaces",
      tx,
    );
  }, "guardar tu contraseña nueva");
}
