import { ErrorValidacion } from "../../compartido/errores.js";
import { Validador, esObjetoPlano } from "../../compartido/validacion.js";

/**
 * Credenciales del login.
 *
 * `identificador` es lo que la persona escribió: puede ser su correo o su
 * nombre de usuario. Aquí no se decide cuál es ni se valida su formato —de eso
 * se encarga `iniciarSesion`— porque rechazar por formato en esta capa filtraría
 * información: quien probara identificadores sabría cuáles tienen forma de
 * nombre de usuario válido y cuáles no.
 */
export interface Credenciales {
  identificador: string;
  contrasena: string;
}

/** Longitud mínima de una contraseña. */
export const LARGO_MINIMO_CONTRASENA = 8;

/** bcrypt solo usa los primeros 72 bytes: lo que pase de ahí se ignoraría sin avisar. */
const BYTES_MAXIMOS_CONTRASENA = 72;

export function validarNuevaContrasena(cuerpo: unknown): string {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }

  const contrasena =
    typeof cuerpo.contrasena === "string" ? cuerpo.contrasena : "";

  if (contrasena.length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorValidacion("Revisa la contraseña.", {
      contrasena: `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`,
    });
  }
  if (Buffer.byteLength(contrasena, "utf8") > BYTES_MAXIMOS_CONTRASENA) {
    throw new ErrorValidacion("Revisa la contraseña.", {
      contrasena: "La contraseña es demasiado larga: usa como máximo 72 caracteres.",
    });
  }

  return contrasena;
}

export function validarCredenciales(cuerpo: unknown): Credenciales {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }

  const validador = new Validador();

  const identificador =
    typeof cuerpo.identificador === "string" ? cuerpo.identificador.trim() : "";
  if (!identificador) {
    validador.agregar("identificador", "Escribe tu correo o tu nombre de usuario.");
  } else if (identificador.length > 320) {
    // Tope del largo máximo de una dirección de correo: más que eso no puede
    // ser un identificador legítimo, y evita consultas con textos enormes.
    validador.agregar("identificador", "El identificador es demasiado largo.");
  }

  const contrasena = typeof cuerpo.contrasena === "string" ? cuerpo.contrasena : "";
  if (!contrasena) {
    validador.agregar("contrasena", "Escribe tu contraseña.");
  }

  validador.lanzarSiFalla("Revisa tus credenciales.");

  return { identificador, contrasena };
}

/** Cuerpo de `recuperar-contrasena`: correo o nombre de usuario. */
export function validarSolicitudRecuperacion(cuerpo: unknown): string {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }
  const identificador =
    typeof cuerpo.identificador === "string" ? cuerpo.identificador.trim() : "";
  if (!identificador) {
    throw new ErrorValidacion("Revisa el dato.", {
      identificador: "Escribe tu correo o tu nombre de usuario.",
    });
  }
  if (identificador.length > 320) {
    throw new ErrorValidacion("Revisa el dato.", {
      identificador: "El dato es demasiado largo.",
    });
  }
  return identificador;
}

/** Token del enlace de recuperación. Solo se comprueba que sea un texto razonable. */
export function validarTokenRecuperacion(cuerpo: unknown): string {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }
  const token = typeof cuerpo.token === "string" ? cuerpo.token.trim() : "";
  if (!token || token.length > 2000) {
    throw new ErrorValidacion(
      "El enlace no es válido o ya expiró. Pide uno nuevo desde «¿Olvidaste tu contraseña?».",
    );
  }
  return token;
}
