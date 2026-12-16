import { consultar, consultarUno, type Ejecutor } from "../../infraestructura/db/pool.js";
import {
  aBooleano,
  aId,
  aIdOpcional,
  type FilaModulo,
  type FilaPermisoRol,
  type FilaUsuario,
} from "../../infraestructura/db/filas.js";
import {
  SIN_PERMISOS,
  claveDeModulo,
  type Accion,
  type AccionesPermitidas,
  type ClaveModulo,
} from "./modulos.js";

/** Identidad ya verificada de quien hace la petición. */
export interface Solicitante {
  /** Id del usuario (`usuarios.id`). */
  authUserId: string;
  /** Correo del usuario, en minúsculas. */
  correo: string;
  /** Fila de `usuarios` de quien hace la petición. */
  usuario: UsuarioSistema;
}

/**
 * Fila de `usuarios` en la forma que usa el resto del backend.
 *
 * `id` coincide con el de la cuenta de Auth en las filas creadas por este
 * backend (ver `FilaUsuario`), lo que permite localizar la cuenta sin recorrer
 * el listado completo de Auth.
 */
export interface UsuarioSistema {
  id: string;
  nombre: string;
  correo: string;
  /** Nombre de usuario para iniciar sesión, o `null` si solo entra por correo. */
  usuario: string | null;
  telefono: string | null;
  rolId: string | null;
  activo: boolean;
  /** Si es `true`, la aplicación le exige cambiar la contraseña antes de entrar. */
  debeCambiarContrasena: boolean;
  creadoEn: string;
}

export function aUsuarioSistema(fila: FilaUsuario): UsuarioSistema {
  return {
    id: aId(fila.id),
    nombre: fila.nombre,
    correo: fila.correo,
    usuario: fila.usuario ?? null,
    telefono: fila.telefono,
    rolId: aIdOpcional(fila.rol_id),
    // Sin valor explícito se asume activo: es como se comportan las filas
    // creadas antes de que la columna existiera. Igual que en el frontend.
    activo: aBooleano(fila.activo, true),
    // Aquí el valor por defecto es el contrario y por el mismo motivo: sin
    // columna, nadie tenía cambio pendiente, y asumir `true` dejaría a todo el
    // mundo atrapado en la pantalla de cambio tras desplegar sin migrar.
    debeCambiarContrasena: aBooleano(fila.debe_cambiar_contrasena, false),
    creadoEn: fila.creado_en,
  };
}

/**
 * Columnas de `usuarios` que se leen normalmente. `contrasena_hash` queda fuera
 * a propósito: solo la consulta el login, para que nunca viaje por error en
 * una respuesta.
 */
export const COLUMNAS_USUARIO =
  "id, nombre, correo, usuario, telefono, rol_id, activo, debe_cambiar_contrasena, creado_en";

/** Busca la fila de `usuarios` por correo, sin distinguir mayúsculas. */
export async function buscarUsuarioPorCorreo(
  correo: string,
): Promise<UsuarioSistema | null> {
  const fila = await consultarUno<FilaUsuario>(
    // La intercalación por defecto ya ignora mayúsculas/minúsculas.
    `select top (1) ${COLUMNAS_USUARIO} from usuarios where correo = $1`,
    [correo.trim()],
    "identificar tu usuario",
  );
  return fila ? aUsuarioSistema(fila) : null;
}

/**
 * Busca la fila de `usuarios` por su nombre de usuario.
 *
 * Se compara contra el valor en minúsculas porque el nombre se guarda ya
 * normalizado (ver `normalizarNombreUsuario` en `esquema.ts`).
 */
export async function buscarUsuarioPorNombreUsuario(
  usuario: string,
): Promise<UsuarioSistema | null> {
  const limpio = usuario.trim().toLowerCase();
  if (!limpio) return null;

  const fila = await consultarUno<FilaUsuario>(
    `select top (1) ${COLUMNAS_USUARIO} from usuarios where usuario = $1`,
    [limpio],
    "identificar tu usuario",
  );
  return fila ? aUsuarioSistema(fila) : null;
}

export async function buscarUsuarioPorId(id: string): Promise<UsuarioSistema | null> {
  const fila = await consultarUno<FilaUsuario>(
    `select ${COLUMNAS_USUARIO} from usuarios where id = $1`,
    [id],
    "cargar el usuario",
  );
  return fila ? aUsuarioSistema(fila) : null;
}

/**
 * Usuario y contraseña cifrada en una sola consulta, para el middleware de
 * sesión: compara la huella del token con la contraseña actual. El hash no
 * sale de aquí.
 */
export async function buscarUsuarioParaSesion(
  id: string,
): Promise<{ usuario: UsuarioSistema; hashContrasena: string | null } | null> {
  const fila = await consultarUno<FilaUsuario & { contrasena_hash: string | null }>(
    `select ${COLUMNAS_USUARIO}, contrasena_hash from usuarios where id = $1`,
    [id],
    "verificar tu sesión",
  );
  if (!fila) return null;
  return { usuario: aUsuarioSistema(fila), hashContrasena: fila.contrasena_hash };
}

/** Contraseña cifrada del usuario, o `null` si aún no tiene una. Solo para el login. */
export async function obtenerHashContrasena(id: string): Promise<string | null> {
  const fila = await consultarUno<{ contrasena_hash: string | null }>(
    "select contrasena_hash from usuarios where id = $1",
    [id],
    "verificar tu contraseña",
  );
  return fila?.contrasena_hash ?? null;
}

/**
 * Acciones que un rol puede ejecutar sobre un módulo.
 *
 * Reproduce la semántica de `construirMapaPermisos` + `puede` del frontend:
 *
 * - Un rol puede tener varias filas para el mismo módulo (si la tabla `modulos`
 *   tiene entradas con nombres distintos que casan con la misma clave); se
 *   acumulan con OR para que gane el permiso más amplio.
 * - Crear, editar y eliminar exigen además poder ver: conceder "eliminar" sobre
 *   un módulo invisible no tiene sentido y en la interfaz nunca ocurre.
 * - Lo que no está concedido explícitamente, está denegado.
 */
export async function accionesPermitidas(
  rolId: string | null,
  modulo: ClaveModulo,
): Promise<AccionesPermitidas> {
  if (!rolId) return { ...SIN_PERMISOS };

  const idsDelModulo = await idsDeModulo(modulo);

  // Sin fila en `modulos` no hay permiso que conceder. Es un fallo de
  // configuración, no del usuario, y el frontend ya lo señala en pantalla.
  if (idsDelModulo.length === 0) return { ...SIN_PERMISOS };

  const permisos = await consultar<FilaPermisoRol>(
    `select * from permisos_rol
      where rol_id = $1 and modulo_id in (select cast(value as int) from openjson($2))`,
    [rolId, JSON.stringify(idsDelModulo)],
    "cargar los permisos del rol",
  );

  return permisos.reduce<AccionesPermitidas>(
    (acumulado, permiso) => ({
      ver: acumulado.ver || aBooleano(permiso.puede_ver),
      crear: acumulado.crear || aBooleano(permiso.puede_crear),
      editar: acumulado.editar || aBooleano(permiso.puede_editar),
      eliminar: acumulado.eliminar || aBooleano(permiso.puede_eliminar),
    }),
    { ...SIN_PERMISOS },
  );
}

/**
 * Ids de las filas de `modulos` que corresponden a la clave. Suele ser una,
 * pero puede haber varias si la tabla tiene nombres distintos que casan con
 * el mismo módulo.
 */
export async function idsDeModulo(modulo: ClaveModulo, ejecutor?: Ejecutor): Promise<string[]> {
  const modulos = await consultar<FilaModulo>(
    "select id, nombre from modulos",
    [],
    "cargar los módulos",
    ejecutor,
  );
  return modulos
    .filter((fila) => claveDeModulo(fila.nombre) === modulo)
    .map((fila) => aId(fila.id));
}

/**
 * Todos los permisos del rol, con la misma semántica que `accionesPermitidas`
 * pero en dos consultas en total. Para pantallas que combinan varios módulos
 * (Pendientes) y deciden qué secciones incluir.
 */
export async function permisosDelRol(
  rolId: string | null,
): Promise<(modulo: ClaveModulo, accion: Accion) => boolean> {
  if (!rolId) return () => false;

  const [modulos, permisos] = await Promise.all([
    consultar<FilaModulo>("select id, nombre from modulos", [], "cargar los módulos"),
    consultar<FilaPermisoRol>(
      "select * from permisos_rol where rol_id = $1",
      [rolId],
      "cargar los permisos del rol",
    ),
  ]);

  const claveDeId = new Map(modulos.map((fila) => [aId(fila.id), claveDeModulo(fila.nombre)]));
  const acumulados = new Map<ClaveModulo, AccionesPermitidas>();

  for (const permiso of permisos) {
    const clave = claveDeId.get(aId(permiso.modulo_id));
    if (!clave) continue;
    const previo = acumulados.get(clave) ?? { ...SIN_PERMISOS };
    acumulados.set(clave, {
      ver: previo.ver || aBooleano(permiso.puede_ver),
      crear: previo.crear || aBooleano(permiso.puede_crear),
      editar: previo.editar || aBooleano(permiso.puede_editar),
      eliminar: previo.eliminar || aBooleano(permiso.puede_eliminar),
    });
  }

  return (modulo, accion) => puede(acumulados.get(modulo) ?? SIN_PERMISOS, accion);
}

export function puede(permisos: AccionesPermitidas, accion: Accion): boolean {
  return accion === "ver" ? permisos.ver : permisos.ver && permisos[accion];
}
