import nodemailer, { type Transporter } from "nodemailer";
import { leerEntorno } from "../config/entorno.js";

/**
 * Envío de correos por SMTP.
 *
 * Sirve cualquier servidor SMTP (Gmail o Microsoft 365 con contraseña de
 * aplicación, el del dominio propio, Brevo, etc.): solo cambian las variables
 * `SMTP_*` del `.env`.
 */
export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  html: string;
}

let transporte: Transporter | null = null;

function obtenerTransporte(): Transporter | null {
  const config = leerEntorno().correo;
  if (!config) return null;

  transporte ??= nodemailer.createTransport({
    host: config.servidor,
    port: config.puerto,
    secure: config.seguro,
    auth: { user: config.usuario, pass: config.clave },
    // Sin esto, un servidor SMTP colgado retendría la conexión minutos.
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporte;
}

/** `true` si hay por dónde entregar correos: SMTP o, en desarrollo, la consola. */
export function correoDisponible(): boolean {
  const entorno = leerEntorno();
  return entorno.correo !== null || entorno.correoEnConsola;
}

/**
 * Envía un correo. Sin SMTP y con `CORREO_CONSOLA=true`, lo escribe en la
 * consola para poder probar el flujo completo en desarrollo.
 */
export async function enviarCorreo(correo: Correo): Promise<void> {
  const entorno = leerEntorno();
  const smtp = obtenerTransporte();

  if (!smtp) {
    if (!entorno.correoEnConsola) {
      throw new Error("No hay servidor SMTP configurado.");
    }
    console.info(
      `[correo de desarrollo] Para: ${correo.para}\nAsunto: ${correo.asunto}\n\n${correo.texto}`,
    );
    return;
  }

  await smtp.sendMail({
    from: entorno.correo?.remitente,
    to: correo.para,
    subject: correo.asunto,
    text: correo.texto,
    html: correo.html,
  });
}
