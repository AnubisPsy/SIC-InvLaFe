import { leerEntorno } from "../config/entorno.js";

/**
 * Envío de correos con Resend (https://resend.com), por su API REST.
 *
 * Se usa `fetch` directamente en lugar del SDK: es una sola petición, no
 * suma dependencias y el contrato es estable (`POST /emails`).
 */
export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  html: string;
}

const URL_RESEND = "https://api.resend.com/emails";

/** Sin esto, una API colgada retendría la petición indefinidamente. */
const LIMITE_MS = 10_000;

/** `true` si hay por dónde entregar correos: Resend o, en desarrollo, la consola. */
export function correoDisponible(): boolean {
  const entorno = leerEntorno();
  return entorno.correo !== null || entorno.correoEnConsola;
}

/**
 * Envía un correo y devuelve el id que le asignó Resend. Sin Resend y con
 * `CORREO_CONSOLA=true`, lo escribe en la consola para poder probar el flujo
 * completo en desarrollo.
 *
 * Los errores nunca incluyen la clave de la API: solo el estado HTTP y el
 * nombre y mensaje del error que devuelve Resend.
 */
export async function enviarCorreo(correo: Correo): Promise<string | null> {
  const entorno = leerEntorno();
  const config = entorno.correo;

  if (!config) {
    if (!entorno.correoEnConsola) {
      throw new Error("No hay proveedor de correo configurado (RESEND_API_KEY).");
    }
    console.info(
      `[correo de desarrollo] Para: ${correo.para}\nAsunto: ${correo.asunto}\n\n${correo.texto}`,
    );
    return null;
  }

  const respuesta = await fetch(URL_RESEND, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.claveApi}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.remitente,
      to: [correo.para],
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
    }),
    signal: AbortSignal.timeout(LIMITE_MS),
  });

  const cuerpo = (await respuesta.json().catch(() => null)) as
    | { id?: string; name?: string; message?: string }
    | null;

  if (!respuesta.ok) {
    throw new Error(
      `Resend respondió ${respuesta.status}: ${cuerpo?.name ?? "error"} (${cuerpo?.message ?? "sin detalle"})`,
    );
  }
  return cuerpo?.id ?? null;
}
