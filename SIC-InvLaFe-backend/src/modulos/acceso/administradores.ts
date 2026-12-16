import { ErrorConflicto } from "../../compartido/errores.js";
import { consultar, consultarUno, type Ejecutor } from "../../infraestructura/db/pool.js";
import { aId } from "../../infraestructura/db/filas.js";
import { MODULOS } from "./modulos.js";
import { idsDeModulo } from "./servicio.js";

/**
 * Quién puede administrar el sistema.
 *
 * Un administrador es un usuario **activo** cuyo rol puede ver y editar
 * «Usuarios y roles». Si no queda ninguno, nadie puede volver a conceder
 * permisos desde la aplicación, así que las operaciones que podrían dejar el
 * sistema así comprueban, dentro de su transacción y con el cambio ya
 * aplicado, que todavía queda al menos uno (`exigirQueQuedeAdministrador`).
 * Si no queda, la transacción se deshace.
 *
 * Los permisos se acumulan como en `accionesPermitidas`: si un rol tiene varias
 * filas para el módulo, basta con que «ver» esté en una y «editar» en otra.
 */

/** Ids de los roles que pueden administrar usuarios y roles. */
export async function rolesAdministradores(ejecutor?: Ejecutor): Promise<Set<string>> {
  const modulos = await idsDeModulo(MODULOS.USUARIOS_ROLES, ejecutor);
  if (modulos.length === 0) return new Set();

  const filas = await consultar<{ rol_id: number | string }>(
    `select rol_id
       from permisos_rol
      where modulo_id in (select cast(value as int) from openjson($1))
      group by rol_id
     having max(cast(puede_ver as int)) = 1 and max(cast(puede_editar as int)) = 1`,
    [JSON.stringify(modulos)],
    "comprobar quién administra el sistema",
    ejecutor,
  );
  return new Set(filas.map((fila) => aId(fila.rol_id)));
}

/** Cuántos usuarios activos pueden administrar usuarios y roles. */
export async function contarAdministradores(ejecutor?: Ejecutor): Promise<number> {
  const roles = await rolesAdministradores(ejecutor);
  if (roles.size === 0) return 0;

  const fila = await consultarUno<{ cantidad: number }>(
    `select count(*) as cantidad
       from usuarios
      where activo = 1 and rol_id in (select cast(value as int) from openjson($1))`,
    [JSON.stringify([...roles])],
    "comprobar quién administra el sistema",
    ejecutor,
  );
  return fila?.cantidad ?? 0;
}

/**
 * Lanza un 409 con `mensaje` si ya no queda ningún administrador. Se llama
 * dentro de la transacción, después del cambio: el error la deshace.
 */
export async function exigirQueQuedeAdministrador(
  ejecutor: Ejecutor,
  mensaje: string,
): Promise<void> {
  if ((await contarAdministradores(ejecutor)) > 0) return;
  throw new ErrorConflicto(mensaje);
}

/** Final común de los mensajes sobre un usuario concreto. */
export const SIN_OTRO_ADMINISTRADOR =
  "es el único usuario activo que puede administrar usuarios y roles. " +
  "Da antes ese acceso a otro usuario.";
