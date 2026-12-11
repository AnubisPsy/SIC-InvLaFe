import type { Credenciales, SesionAuth } from "./entidades";

/**
 * Puerto de autenticación. Lo implementa el backend propio (`servicio.backend.ts`);
 * otra implementación podría sustituirlo sin tocar los casos de uso.
 */
export interface ServicioAutenticacion {
  sesionActual(): Promise<SesionAuth | null>;
  iniciarSesion(credenciales: Credenciales): Promise<SesionAuth>;
  cerrarSesion(): Promise<void>;

  /** Cambia la contraseña del usuario autenticado. */
  actualizarContrasena(nueva: string): Promise<void>;

  /**
   * Cambia la contraseña **y** da por cumplido el cambio obligatorio.
   *
   * El backend cambia la contraseña y limpia la marca en `usuarios` en una
   * sola operación.
   */
  cambiarContrasenaObligatoria(nueva: string): Promise<void>;

  /** Pide el correo con el enlace de recuperación. No revela si la cuenta existe. */
  solicitarRecuperacion(identificador: string): Promise<void>;

  /** Comprueba que el enlace del correo siga sirviendo y devuelve el nombre de la persona. */
  comprobarEnlace(token: string): Promise<{ nombre: string }>;

  /** Pone la contraseña nueva con el token del enlace. No inicia sesión. */
  restablecerContrasena(token: string, nueva: string): Promise<void>;

  /**
   * Notifica login, logout y refresco de token.
   * Devuelve la función para cancelar la suscripción.
   */
  alCambiarSesion(escucha: (sesion: SesionAuth | null) => void): () => void;
  /** Por qué se cerró la última sesión sin que la persona saliera (se lee una vez). */
  consumirMotivoCierre(): Promise<string | null>;
}
