import type { ClienteApi } from "../../../infrastructure/http/cliente";
import type { AlmacenSesion, SesionGuardada } from "../../../infrastructure/http/sesion";
import { ErrorAutenticacion } from "../../../shared/errores";
import type { Credenciales, SesionAuth } from "../domain/entidades";
import type { ServicioAutenticacion } from "../domain/repositorios";

/** Lo que devuelve `POST /api/acceso/iniciar-sesion`. */
interface RespuestaLogin {
  sesion: SesionGuardada;
}

/** Lo que devuelve `GET /api/acceso/sesion`; el id de la sesión lo pone el cliente. */
interface RespuestaSesion {
  sesion: Omit<SesionAuth, "sesionId">;
}

/** Cada token trae su propia expiración: junto con el usuario, distingue un login de otro. */
const idDeSesion = (sesion: SesionGuardada): string => `${sesion.usuarioId}@${sesion.expiraEn}`;

const aSesionAuth = (sesion: SesionGuardada): SesionAuth => ({
  authUserId: sesion.usuarioId,
  correo: sesion.correo.toLowerCase(),
  sesionId: idDeSesion(sesion),
});

/**
 * Autenticación contra el backend propio.
 *
 * El backend comprueba la contraseña y entrega un token (JWT). El token se
 * guarda en el dispositivo y viaja en cada petición. Cerrar sesión es borrarlo.
 */
export function crearServicioAutenticacion(
  api: ClienteApi,
  sesion: AlmacenSesion,
): ServicioAutenticacion {
  /**
   * Cambiar la contraseña cierra todas las sesiones de la cuenta, incluida la
   * de este navegador: el backend devuelve un token nuevo, que se guarda en
   * lugar del anterior para seguir dentro.
   */
  async function cambiarYRenovarSesion(nueva: string): Promise<void> {
    const respuesta = await api.solicitar<RespuestaLogin>("/api/acceso/cambiar-contrasena", {
      metodo: "POST",
      contexto: "cambiar tu contraseña",
      cuerpo: { contrasena: nueva },
    });
    await sesion.guardar(respuesta.sesion);
  }

  return {
    /**
     * Comprueba con el backend que el token guardado sigue valiendo. Si no
     * (expiró, o el usuario fue desactivado), se borra y no hay sesión.
     */
    async sesionActual() {
      const guardada = await sesion.leer();
      if (!guardada) return null;

      try {
        const respuesta = await api.solicitar<RespuestaSesion>("/api/acceso/sesion", {
          contexto: "recuperar tu sesión",
        });
        return { ...respuesta.sesion, sesionId: idDeSesion(guardada) };
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          await sesion.borrar();
          return null;
        }
        throw error;
      }
    },

    /** Acepta correo o nombre de usuario: el backend decide cuál es. */
    async iniciarSesion(credenciales: Credenciales) {
      const respuesta = await api.solicitar<RespuestaLogin>("/api/acceso/iniciar-sesion", {
        metodo: "POST",
        contexto: "iniciar sesión",
        sinSesion: true,
        cuerpo: {
          identificador: credenciales.identificador,
          contrasena: credenciales.contrasena,
        },
      });

      await sesion.guardar(respuesta.sesion);
      return aSesionAuth(respuesta.sesion);
    },

    async cerrarSesion() {
      await sesion.borrar();
    },

    actualizarContrasena: (nueva: string) => cambiarYRenovarSesion(nueva),

    cambiarContrasenaObligatoria: (nueva: string) => cambiarYRenovarSesion(nueva),

    async solicitarRecuperacion(identificador: string) {
      await api.solicitar<void>("/api/acceso/recuperar-contrasena", {
        metodo: "POST",
        contexto: "enviar el correo de recuperación",
        sinSesion: true,
        cuerpo: { identificador },
      });
    },

    comprobarEnlace(token: string) {
      return api.solicitar<{ nombre: string }>("/api/acceso/comprobar-enlace", {
        metodo: "POST",
        contexto: "comprobar el enlace",
        sinSesion: true,
        cuerpo: { token },
      });
    },

    async restablecerContrasena(token: string, nueva: string) {
      await api.solicitar<void>("/api/acceso/restablecer-contrasena", {
        metodo: "POST",
        contexto: "guardar tu contraseña nueva",
        sinSesion: true,
        cuerpo: { token, contrasena: nueva },
      });
    },

    alCambiarSesion(escucha) {
      return sesion.alCambiar((guardada) => escucha(guardada ? aSesionAuth(guardada) : null));
    },

    consumirMotivoCierre: () => sesion.consumirMotivoCierre(),
  };
}
