import "dotenv/config";
import path from "node:path";

/**
 * Lectura y validación de las variables de entorno.
 *
 * A diferencia del frontend, aquí se valida al arrancar y de forma agresiva: un
 * backend a medio configurar que acepta peticiones es peor que uno que no
 * arranca, porque los fallos aparecerían más tarde y como errores 500 opacos.
 */
export interface Entorno {
  puerto: number;
  esProduccion: boolean;
  /** Orígenes extra que CORS acepta, además del propio. Puede estar vacío. */
  origenesPermitidos: string[];
  /** Conexión a SQL Server. En variables separadas porque la clave puede traer símbolos. */
  baseDatos: {
    servidor: string;
    puerto: number;
    base: string;
    usuario: string;
    clave: string;
    /** `true` para confiar en el certificado autofirmado del servidor (red interna). */
    confiarCertificado: boolean;
  };
  /** Clave con la que se firman y verifican los tokens de sesión (JWT). */
  jwtSecreto: string;
  /** Cuánto dura una sesión antes de pedir login otra vez, p. ej. "8h". */
  jwtDuracion: string;
  /**
   * Carpeta con el frontend ya compilado (`apps/web/dist`), para servirlo
   * directamente sin nginx ni otro servidor delante. Ruta absoluta; `null`
   * si no se configuró, en cuyo caso el backend solo responde `/api/...` y
   * el frontend lo sirve otra cosa (el propio Vite en desarrollo, u otro
   * servidor en producción).
   */
  frontendDist: string | null;
  /**
   * Envío de correos (recuperación de contraseña). `null` si no se configuró
   * `SMTP_SERVIDOR`: el resto del sistema funciona igual y la recuperación
   * responde que no está disponible.
   */
  correo: ConfigCorreo | null;
  /**
   * Dirección pública de la aplicación, sin barra final, p. ej.
   * https://sic.ejemplo.ts.net. Con ella se arman los enlaces de los correos.
   */
  urlPublica: string | null;
  /**
   * Solo para desarrollo: sin SMTP, escribe los correos en la consola en vez
   * de enviarlos. Tiene que pedirse explícitamente (`CORREO_CONSOLA=true`): si
   * dependiera de `NODE_ENV`, un servidor sin esa variable dejaría enlaces de
   * recuperación válidos en sus registros.
   */
  correoEnConsola: boolean;
}

export interface ConfigCorreo {
  servidor: string;
  puerto: number;
  /** `true` para TLS directo (puerto 465); `false` usa STARTTLS (587). */
  seguro: boolean;
  usuario: string;
  clave: string;
  /** Remitente visible, p. ej. "Inversiones La Fe <avisos@ejemplo.com>". */
  remitente: string;
}

function obligatoria(nombre: string): string {
  const valor = process.env[nombre]?.trim();
  if (!valor) {
    throw new Error(
      `Falta la variable de entorno ${nombre}.\n` +
        "Copia .env.example a .env y completa los valores.",
    );
  }
  return valor;
}

/**
 * Orígenes extra que CORS acepta, separados por comas. Puede ir vacía: las
 * peticiones del mismo origen (la app servida por nginx) se aceptan siempre.
 * En desarrollo hace falta el de Vite, p. ej. http://localhost:5173
 */
function listaDeOrigenes(crudo: string | undefined): string[] {
  return (crudo ?? "")
    .split(",")
    .map((origen) => origen.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function puerto(crudo: string | undefined, nombreVariable = "PORT"): number {
  const numero = Number(crudo ?? 3000);
  if (!Number.isInteger(numero) || numero < 1 || numero > 65535) {
    throw new Error(`${nombreVariable} no es un puerto válido: ${crudo}`);
  }
  return numero;
}

function booleana(crudo: string | undefined, porDefecto: boolean): boolean {
  const valor = crudo?.trim().toLowerCase();
  if (!valor) return porDefecto;
  return valor === "true" || valor === "1";
}

/**
 * Configuración SMTP. O está completa o no está: una a medias fallaría al
 * primer correo, así que se rechaza al arrancar.
 */
function configCorreo(): ConfigCorreo | null {
  const servidor = process.env.SMTP_SERVIDOR?.trim();
  if (!servidor) return null;

  const puertoSmtp = puerto(process.env.SMTP_PUERTO ?? "587", "SMTP_PUERTO");
  return {
    servidor,
    puerto: puertoSmtp,
    seguro: booleana(process.env.SMTP_SEGURO, puertoSmtp === 465),
    usuario: obligatoria("SMTP_USUARIO"),
    clave: obligatoria("SMTP_CLAVE"),
    remitente: obligatoria("CORREO_REMITENTE"),
  };
}

function urlPublica(crudo: string | undefined): string | null {
  const valor = crudo?.trim().replace(/\/+$/, "");
  if (!valor) return null;
  try {
    const url = new URL(valor);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error(`URL_PUBLICA no es una dirección válida: ${valor}`);
  }
  return valor;
}

let memoizado: Entorno | null = null;

export function leerEntorno(): Entorno {
  if (memoizado) return memoizado;

  const jwtSecreto = obligatoria("JWT_SECRETO");
  if (jwtSecreto.length < 32) {
    throw new Error(
      "JWT_SECRETO es demasiado corto: usa al menos 32 caracteres aleatorios.\n" +
        "Puedes generar uno con: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
    );
  }

  memoizado = {
    puerto: puerto(process.env.PORT),
    esProduccion: process.env.NODE_ENV === "production",
    origenesPermitidos: listaDeOrigenes(process.env.CORS_ORIGENES),
    baseDatos: {
      servidor: obligatoria("DB_SERVIDOR"),
      puerto: puerto(process.env.DB_PUERTO ?? "1433", "DB_PUERTO"),
      base: obligatoria("DB_BASE"),
      usuario: obligatoria("DB_USUARIO"),
      clave: obligatoria("DB_CLAVE"),
      confiarCertificado: booleana(process.env.DB_CONFIAR_CERTIFICADO, false),
    },
    jwtSecreto,
    jwtDuracion: process.env.JWT_DURACION?.trim() || "8h",
    frontendDist: process.env.FRONTEND_DIST?.trim()
      ? path.resolve(process.env.FRONTEND_DIST.trim())
      : null,
    correo: configCorreo(),
    urlPublica: urlPublica(process.env.URL_PUBLICA),
    correoEnConsola: booleana(process.env.CORREO_CONSOLA, false),
  };

  if (memoizado.esProduccion && memoizado.correoEnConsola) {
    throw new Error("CORREO_CONSOLA=true es solo para desarrollo: quítalo en producción.");
  }

  if (memoizado.correo && !memoizado.urlPublica) {
    throw new Error(
      "Falta URL_PUBLICA: hace falta para armar el enlace de los correos de recuperación.",
    );
  }

  return memoizado;
}
