import {
  ErrorConflicto,
  ErrorNoEncontrado,
  ErrorValidacion,
} from "../../compartido/errores.js";
import { consultar, consultarUno, transaccion } from "../../infraestructura/db/pool.js";
import type { FilaUsuario } from "../../infraestructura/db/filas.js";
import { cifrarContrasena } from "../acceso/autenticacion.js";
import {
  COLUMNAS_USUARIO,
  aUsuarioSistema,
  buscarUsuarioPorId,
  type Solicitante,
  type UsuarioSistema,
} from "../acceso/servicio.js";
import {
  SIN_OTRO_ADMINISTRADOR,
  exigirQueQuedeAdministrador,
  rolesAdministradores,
} from "../acceso/administradores.js";
import type { DatosCrearUsuario, DatosEditarUsuario } from "./esquema.js";

/** Rol resumido que acompaña a cada usuario en los listados. */
export interface RolResumen {
  id: string;
  nombre: string;
  creadoEn: string;
}

export interface UsuarioDetalle extends UsuarioSistema {
  rol: RolResumen | null;
}

interface FilaUsuarioConRol extends FilaUsuario {
  rol_nombre: string | null;
  rol_creado_en: string | null;
}

/** Mismas columnas que `COLUMNAS_USUARIO`, con el prefijo que exige `OUTPUT`. */
const COLUMNAS_USUARIO_INSERTADAS = COLUMNAS_USUARIO.split(", ")
  .map((columna) => `inserted.${columna}`)
  .join(", ");

/** Usuario + su rol en una sola consulta (un `left join`). */
const SELECT_USUARIO_CON_ROL = `
  select u.id, u.nombre, u.correo, u.usuario, u.telefono, u.rol_id, u.activo,
         u.debe_cambiar_contrasena, u.creado_en,
         r.nombre as rol_nombre, r.creado_en as rol_creado_en
    from usuarios u
    left join roles r on r.id = u.rol_id`;

function aUsuarioDetalle(fila: FilaUsuarioConRol): UsuarioDetalle {
  const usuario = aUsuarioSistema(fila);
  return {
    ...usuario,
    rol:
      usuario.rolId && fila.rol_nombre
        ? { id: usuario.rolId, nombre: fila.rol_nombre, creadoEn: fila.rol_creado_en ?? "" }
        : null,
  };
}

// --- Lecturas ----------------------------------------------------------------

export async function listarUsuarios(): Promise<UsuarioDetalle[]> {
  const filas = await consultar<FilaUsuarioConRol>(
    `${SELECT_USUARIO_CON_ROL} order by u.nombre`,
    [],
    "cargar los usuarios",
  );
  return filas.map(aUsuarioDetalle);
}

export async function obtenerUsuarioDetalle(id: string): Promise<UsuarioDetalle | null> {
  const fila = await consultarUno<FilaUsuarioConRol>(
    `${SELECT_USUARIO_CON_ROL} where u.id = $1`,
    [id],
    "cargar el usuario",
  );
  return fila ? aUsuarioDetalle(fila) : null;
}

export async function obtenerUsuarioDetallePorCorreo(
  correo: string,
): Promise<UsuarioDetalle | null> {
  // `correo` no tiene índice único, así que en teoría podría haber más de una
  // fila; TOP (1) reproduce el mismo comportamiento defensivo que el LIMIT 1
  // de antes. La intercalación por defecto ya ignora mayúsculas/minúsculas.
  const fila = await consultarUno<FilaUsuarioConRol>(
    `select top (1) u.id, u.nombre, u.correo, u.usuario, u.telefono, u.rol_id, u.activo,
            u.debe_cambiar_contrasena, u.creado_en,
            r.nombre as rol_nombre, r.creado_en as rol_creado_en
       from usuarios u
       left join roles r on r.id = u.rol_id
      where u.correo = $1`,
    [correo.trim()],
    "identificar tu usuario",
  );
  return fila ? aUsuarioDetalle(fila) : null;
}

/** Usuario del directorio: además de sus datos, si puede administrar. */
export interface UsuarioDirectorio extends UsuarioDetalle {
  /** Su rol puede ver y editar «Usuarios y roles». */
  administrador: boolean;
}

export interface ResumenUsuarios {
  total: number;
  activos: number;
  inactivos: number;
  /** Activos que todavía deben cambiar la contraseña asignada. */
  debenCambiarContrasena: number;
  /** Activos que pueden administrar usuarios y roles. */
  administradores: number;
}

/**
 * Usuarios con su rol, quién administra y el resumen de la pantalla. Las
 * cifras salen de aquí para que la pantalla no cuente nada por su cuenta.
 */
export async function directorioUsuarios(): Promise<{
  usuarios: UsuarioDirectorio[];
  resumen: ResumenUsuarios;
}> {
  const [usuarios, administran] = await Promise.all([listarUsuarios(), rolesAdministradores()]);
  const filas = usuarios.map((usuario) => ({
    ...usuario,
    administrador: usuario.rolId !== null && administran.has(usuario.rolId),
  }));
  const activos = filas.filter((usuario) => usuario.activo);

  return {
    usuarios: filas,
    resumen: {
      total: filas.length,
      activos: activos.length,
      inactivos: filas.length - activos.length,
      debenCambiarContrasena: activos.filter((usuario) => usuario.debeCambiarContrasena).length,
      administradores: activos.filter((usuario) => usuario.administrador).length,
    },
  };
}

// --- Comprobaciones ----------------------------------------------------------

async function existeCorreo(correo: string, excluyendoId?: string): Promise<boolean> {
  const fila = await consultarUno(
    "select top (1) 1 as existe from usuarios where correo = $1 and id is distinct from $2",
    [correo.trim(), excluyendoId ?? null],
    "comprobar si el correo ya está registrado",
  );
  return fila !== null;
}

async function existeNombreUsuario(usuario: string, excluyendoId?: string): Promise<boolean> {
  const fila = await consultarUno(
    "select top (1) 1 as existe from usuarios where usuario = $1 and id is distinct from $2",
    [usuario, excluyendoId ?? null],
    "comprobar si el nombre de usuario ya está en uso",
  );
  return fila !== null;
}

// --- Escrituras --------------------------------------------------------------

/** Alta: una sola fila en `usuarios`, con la contraseña ya cifrada. */
export async function crearUsuario(datos: DatosCrearUsuario): Promise<UsuarioSistema> {
  if (await existeCorreo(datos.correo)) {
    throw new ErrorValidacion("Ya existe un usuario con ese correo.", {
      correo: "Este correo ya está registrado en el sistema.",
    });
  }

  if (datos.usuario && (await existeNombreUsuario(datos.usuario))) {
    throw new ErrorValidacion("Ese nombre de usuario ya está en uso.", {
      usuario: "Ya hay otro usuario con este nombre. Elige otro.",
    });
  }

  const hash = await cifrarContrasena(datos.contrasena);

  const fila = await consultarUno<FilaUsuario>(
    `insert into usuarios
       (nombre, correo, usuario, telefono, rol_id, activo, debe_cambiar_contrasena, contrasena_hash)
     output ${COLUMNAS_USUARIO_INSERTADAS}
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      datos.nombre,
      datos.correo,
      datos.usuario,
      datos.telefono,
      datos.rolId,
      datos.activo,
      datos.debeCambiarContrasena,
      hash,
    ],
    "crear el usuario",
  );

  return aUsuarioSistema(fila as FilaUsuario);
}

/** Edición: un solo `update` con los campos que vengan. */
export async function editarUsuario(
  id: string,
  cambios: DatosEditarUsuario,
  solicitante: Solicitante,
): Promise<UsuarioSistema> {
  const actual = await buscarUsuarioPorId(id);
  if (!actual) throw new ErrorNoEncontrado("No se encontró el usuario.");

  if (actual.id === solicitante.usuario.id && cambios.activo === false) {
    throw new ErrorConflicto(
      "No puedes desactivar tu propio usuario: perderías el acceso al sistema.",
    );
  }

  if (cambios.correo && cambios.correo !== actual.correo && (await existeCorreo(cambios.correo, id))) {
    throw new ErrorValidacion("Ya existe un usuario con ese correo.", {
      correo: "Este correo ya está registrado en el sistema.",
    });
  }

  if (
    cambios.usuario &&
    cambios.usuario !== actual.usuario &&
    (await existeNombreUsuario(cambios.usuario, id))
  ) {
    throw new ErrorValidacion("Ese nombre de usuario ya está en uso.", {
      usuario: "Ya hay otro usuario con este nombre. Elige otro.",
    });
  }

  // Se arma el `update` solo con lo que cambió. Cada valor va como parámetro
  // ($1, $2…), nunca pegado al texto, para evitar inyección SQL.
  const columnas: string[] = [];
  const valores: unknown[] = [];
  const asignar = (columna: string, valor: unknown) => {
    valores.push(valor);
    columnas.push(`${columna} = $${valores.length}`);
  };

  if (cambios.nombre !== undefined) asignar("nombre", cambios.nombre);
  if (cambios.correo !== undefined) asignar("correo", cambios.correo);
  if (cambios.usuario !== undefined) asignar("usuario", cambios.usuario);
  if (cambios.telefono !== undefined) asignar("telefono", cambios.telefono);
  if (cambios.rolId !== undefined) asignar("rol_id", cambios.rolId);
  if (cambios.activo !== undefined) asignar("activo", cambios.activo);
  if (cambios.debeCambiarContrasena !== undefined) {
    asignar("debe_cambiar_contrasena", cambios.debeCambiarContrasena);
  }
  if (cambios.contrasena) {
    asignar("contrasena_hash", await cifrarContrasena(cambios.contrasena));
  }

  if (columnas.length === 0) return actual;

  // Quitarle el rol o desactivar a alguien puede dejar el sistema sin quien lo
  // administre. Se comprueba con el cambio ya hecho, dentro de la transacción.
  const quitaAcceso =
    (cambios.rolId !== undefined && cambios.rolId !== actual.rolId) ||
    (cambios.activo === false && actual.activo);

  valores.push(id);
  const fila = await transaccion(async (tx) => {
    const actualizada = await consultarUno<FilaUsuario>(
      `update usuarios set ${columnas.join(", ")}
        output ${COLUMNAS_USUARIO_INSERTADAS}
        where id = $${valores.length}`,
      valores,
      "actualizar el usuario",
      tx,
    );
    if (actualizada && quitaAcceso) {
      await exigirQueQuedeAdministrador(
        tx,
        actual.id === solicitante.usuario.id
          ? "No puedes cambiar tu propio rol: eres el único usuario activo que puede " +
              "administrar usuarios y roles. Da antes ese acceso a otro usuario."
          : `No se puede ${cambios.activo === false ? "desactivar a" : "cambiar el rol de"} ` +
              `«${actual.nombre}»: ${SIN_OTRO_ADMINISTRADOR}`,
      );
    }
    return actualizada;
  }, "actualizar el usuario");

  if (!fila) throw new ErrorNoEncontrado("No se encontró el usuario.");
  return aUsuarioSistema(fila);
}

/** Baja: borra la fila. La contraseña se va con ella. */
export async function eliminarUsuario(id: string, solicitante: Solicitante): Promise<void> {
  if (id === solicitante.usuario.id) {
    throw new ErrorConflicto(
      "No puedes eliminar tu propio usuario: perderías el acceso al sistema.",
    );
  }

  const borrado = await transaccion(async (tx) => {
    const fila = await consultarUno<{ nombre: string }>(
      "delete from usuarios output deleted.nombre where id = $1",
      [id],
      "eliminar el usuario",
      tx,
    );
    if (fila) {
      await exigirQueQuedeAdministrador(
        tx,
        `No se puede eliminar a «${fila.nombre}»: ${SIN_OTRO_ADMINISTRADOR}`,
      );
    }
    return fila;
  }, "eliminar el usuario");

  if (!borrado) throw new ErrorNoEncontrado("No se encontró el usuario.");
}
