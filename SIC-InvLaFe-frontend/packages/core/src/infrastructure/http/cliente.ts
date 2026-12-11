import {
  ErrorApp,
  ErrorAutenticacion,
  ErrorConflicto,
  ErrorInfraestructura,
  ErrorPermisoDenegado,
  ErrorValidacion,
  MENSAJE_SESION_TERMINADA,
  MENSAJE_SIN_PERMISO,
  type CodigoError,
} from "../../shared/errores";
import type { AlmacenSesion } from "./sesion";

/**
 * Cliente HTTP del backend.
 *
 * Toda la aplicación habla con el backend a través de él. Devuelve datos o
 * lanza un `ErrorApp`, así que ningún caso de uso ni componente necesita
 * saber que hay un servidor de por medio.
 */
export interface ConfiguracionApi {
  /** URL base del backend, sin barra final. */
  urlBase: string;
}

export interface ClienteApi {
  solicitar<T>(ruta: string, opciones?: OpcionesSolicitud): Promise<T>;
}

export interface OpcionesSolicitud {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cuerpo?: unknown;
  /** Descripción de la acción, para los mensajes de error. */
  contexto: string;
  /**
   * Envía la petición sin cabecera `Authorization`.
   *
   * Solo lo usa el login: es la única ruta de la API a la que se llama antes de
   * tener sesión, así que exigir token allí haría imposible obtenerlo.
   */
  sinSesion?: boolean;
}

/**
 * Declaración mínima de `fetch`.
 *
 * `@invlafe/core` compila con `lib: ["ES2022"]`, sin DOM, para garantizar que
 * no se cuele nada del navegador y el paquete siga sirviendo tal cual en React
 * Native. `fetch` es un estándar disponible en las dos plataformas, pero sus
 * tipos solo vienen en `lib.dom.d.ts`, así que se declara aquí lo que se usa y
 * nada más.
 *
 * Al ser declaraciones de ámbito de módulo, no chocan con las globales si algún
 * día se añadiera la librería DOM.
 */
interface RespuestaHttp {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

interface PeticionHttp {
  method: string;
  headers: Record<string, string>;
  body?: string;
}

declare const fetch: (url: string, init: PeticionHttp) => Promise<RespuestaHttp>;

/** Forma del cuerpo de error que devuelve el backend. */
interface CuerpoError {
  error?: {
    codigo?: string;
    mensaje?: string;
    campos?: Record<string, string>;
    /** Solo en errores inesperados: identificador con el que quedó en el registro. */
    referencia?: string;
  };
}

const CODIGOS: readonly CodigoError[] = [
  "VALIDACION",
  "NO_ENCONTRADO",
  "CONFLICTO",
  "PERMISO_DENEGADO",
  "AUTENTICACION",
  "INFRAESTRUCTURA",
];

function esCodigoConocido(valor: unknown): valor is CodigoError {
  return typeof valor === "string" && (CODIGOS as readonly string[]).includes(valor);
}


/** «No pudimos registrar la venta. Revisa tu conexión a internet…» */
export function mensajeSinConexion(contexto: string): string {
  return `No pudimos ${contexto}. Revisa tu conexión a internet e inténtalo de nuevo.`;
}

/** «Algo salió mal al registrar la venta. Inténtalo de nuevo en unos minutos…» */
export function mensajeInesperado(contexto: string): string {
  return (
    `Algo salió mal al ${contexto}. Inténtalo de nuevo en unos minutos. ` +
    "Si sigue pasando, avisa al administrador."
  );
}

/**
 * Traductor único de errores HTTP a errores del dominio, con el texto que
 * verá la persona. Ninguna pantalla arma mensajes de error por su cuenta.
 *
 * - Validación, conflicto (saldo insuficiente, venta con abonos) y «no se
 *   encontró la venta»: el backend ya los redacta para la persona y pasan tal
 *   cual.
 * - Sesión y permisos: el texto del backend si lo trae (p. ej. «Tu usuario
 *   está desactivado»), o el estándar.
 * - Todo lo demás —un error inesperado, una ruta que no existe, un 404 o 502
 *   de un proxy, una respuesta que no es JSON— es «Algo salió mal al…», sin
 *   el mensaje del backend, con la referencia si la hay.
 */
export function traducirErrorHttp(
  estado: number,
  cuerpo: unknown,
  { contexto, conSesion }: { contexto: string; conSesion: boolean },
): ErrorApp {
  const detalle =
    cuerpo && typeof cuerpo === "object" ? (cuerpo as CuerpoError).error : undefined;
  const mensaje = typeof detalle?.mensaje === "string" ? detalle.mensaje.trim() || undefined : undefined;
  const codigo = esCodigoConocido(detalle?.codigo) ? detalle.codigo : null;
  const referencia =
    typeof detalle?.referencia === "string" && /^[A-Z0-9]{4,12}$/.test(detalle.referencia)
      ? detalle.referencia
      : null;

  if (codigo === "VALIDACION" && mensaje) {
    return new ErrorValidacion(mensaje, detalle?.campos ?? {});
  }
  if (codigo === "CONFLICTO" && mensaje) return new ErrorConflicto(mensaje);
  if (codigo === "NO_ENCONTRADO" && mensaje) return new ErrorNoEncontradoRedactado(mensaje);

  if (estado === 401 || codigo === "AUTENTICACION") {
    // Sin sesión (el login, la recuperación) el 401 es la respuesta a lo que
    // se escribió: «Usuario o contraseña incorrectos».
    return new ErrorAutenticacion(
      codigo === "AUTENTICACION" && mensaje ? mensaje : conSesion ? MENSAJE_SESION_TERMINADA : mensajeInesperado(contexto),
    );
  }
  if (estado === 403 || codigo === "PERMISO_DENEGADO") {
    return new ErrorPermisoDenegado(codigo === "PERMISO_DENEGADO" && mensaje ? mensaje : MENSAJE_SIN_PERMISO);
  }

  return new ErrorInfraestructura(mensajeInesperado(contexto), { estado, cuerpo }, referencia);
}

/** `ErrorNoEncontrado` construye su texto a partir del recurso; aquí ya viene redactado. */
class ErrorNoEncontradoRedactado extends ErrorApp {
  constructor(mensajeUsuario: string) {
    super("NO_ENCONTRADO", mensajeUsuario);
  }
}

/**
 * Construye el cliente.
 *
 * El token se lee de la sesión guardada en cada llamada. Si el backend
 * responde 401 (token vencido o usuario desactivado), se borra la sesión: eso
 * avisa a la aplicación, que manda al usuario al login.
 */
export function crearClienteApi(
  config: ConfiguracionApi,
  sesion: AlmacenSesion,
): ClienteApi {
  const urlBase = config.urlBase.replace(/\/+$/, "");

  async function tokenDeSesion(): Promise<string> {
    const guardada = await sesion.leer();
    if (!guardada) {
      throw new ErrorAutenticacion(MENSAJE_SESION_TERMINADA);
    }
    return guardada.token;
  }

  return {
    async solicitar<T>(ruta: string, opciones: OpcionesSolicitud): Promise<T> {
      const { metodo = "GET", cuerpo, contexto, sinSesion = false } = opciones;
      const token = sinSesion ? null : await tokenDeSesion();

      let respuesta: RespuestaHttp;

      try {
        respuesta = await fetch(`${urlBase}${ruta}`, {
          method: metodo,
          headers: {
            ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
            ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" }),
          },
          ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
        });
      } catch (fallo) {
        // `fetch` solo rechaza si la petición no llegó a hacerse: red caída,
        // servidor apagado, DNS o CORS. Para la persona es «sin conexión».
        throw new ErrorInfraestructura(mensajeSinConexion(contexto), fallo);
      }

      if (respuesta.status === 204) return undefined as T;

      let datos: unknown = null;

      try {
        datos = await respuesta.json();
      } catch {
        if (respuesta.ok) return undefined as T;
      }

      if (!respuesta.ok) {
        // Un 401 con token significa que la sesión ya no vale. Pero solo se
        // borra si sigue guardado ese mismo token: al cambiar la contraseña se
        // guarda uno nuevo, y una petición que salió antes con el viejo no
        // debe llevarse por delante la sesión renovada.
        if (respuesta.status === 401 && token !== null) {
          const error = traducirErrorHttp(respuesta.status, datos, { contexto, conSesion: true });
          const actual = await sesion.leer();
          if (actual?.token === token) await sesion.borrar(error.mensajeUsuario);
          throw error;
        }
        throw traducirErrorHttp(respuesta.status, datos, { contexto, conSesion: token !== null });
      }

      return datos as T;
    },
  };
}
