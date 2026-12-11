import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ErrorAutenticacion, ErrorPermisoDenegado } from "../compartido/errores.js";
import { accionesPermitidas, puede } from "../modulos/acceso/servicio.js";
import { ETIQUETA_MODULO, type Accion, type ClaveModulo } from "../modulos/acceso/modulos.js";

/**
 * Comprueba en `permisos_rol` que el solicitante puede ejecutar `accion` sobre
 * `modulo`.
 *
 * Esta es la autorización real del backend. El cliente admin ignora RLS, así
 * que la base no va a frenar nada: si este middleware falta o falla, la
 * operación se ejecuta con privilegios totales. Por eso se consulta la tabla en
 * cada petición en lugar de confiar en nada que venga del cliente.
 */
export function exigirPermiso(modulo: ClaveModulo, accion: Accion): RequestHandler {
  return async function verificarPermiso(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const solicitante = req.solicitante;

    if (!solicitante) {
      // Solo ocurre si se monta `exigirPermiso` sin `exigirAutenticacion`.
      throw new ErrorAutenticacion("No se pudo verificar tu sesión.");
    }

    if (!solicitante.usuario.rolId) {
      throw new ErrorPermisoDenegado(
        "Tu usuario no tiene un rol asignado. Pide a un administrador que te asigne uno.",
      );
    }

    const permisos = await accionesPermitidas(solicitante.usuario.rolId, modulo);

    if (!puede(permisos, accion)) {
      throw new ErrorPermisoDenegado(
        `Tu rol no incluye el permiso de ${accion} en el módulo «${ETIQUETA_MODULO[modulo]}».`,
      );
    }

    next();
  };
}

/**
 * Como `exigirPermiso`, pero deja pasar también cuando la petición es sobre
 * algo propio: tu usuario, tu rol, los permisos de tu rol.
 *
 * Hace falta porque cualquier persona, tenga o no acceso a «Usuarios y roles»,
 * necesita leer sus propios datos para que la aplicación sepa qué mostrarle.
 */
export function exigirPermisoOPropio(
  modulo: ClaveModulo,
  accion: Accion,
  esPropio: (req: Request) => boolean,
): RequestHandler {
  const verificarPermiso = exigirPermiso(modulo, accion);

  return async function verificarPermisoOPropio(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!req.solicitante) {
      throw new ErrorAutenticacion("No se pudo verificar tu sesión.");
    }
    if (esPropio(req)) {
      next();
      return;
    }
    await verificarPermiso(req, res, next);
  };
}

/** Un permiso concreto: una acción sobre un módulo. */
export type ParPermiso = readonly [modulo: ClaveModulo, accion: Accion];

/**
 * Como `exigirPermiso`, pero basta con cumplir cualquiera de los pares
 * módulo-acción. Hace falta para datos y operaciones que comparten varias
 * pantallas (p. ej. una venta la crea Control de carga y también Cotizaciones
 * al convertir) y para flujos que mezclan acciones (anular una venta: eliminar
 * en Control de carga, o crear en Cotizaciones para deshacer una conversión).
 * Revisa los pares en orden y se detiene en el primero que pasa.
 */
export function exigirAlgunoDe(pares: readonly ParPermiso[]): RequestHandler {
  if (pares.length === 0) throw new Error("exigirAlgunoDe necesita al menos un permiso.");

  return async function verificarAlgunoDe(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const solicitante = req.solicitante;

    if (!solicitante) {
      throw new ErrorAutenticacion("No se pudo verificar tu sesión.");
    }

    const rolId = solicitante.usuario.rolId;
    if (!rolId) {
      throw new ErrorPermisoDenegado(
        "Tu usuario no tiene un rol asignado. Pide a un administrador que te asigne uno.",
      );
    }

    // Un módulo puede aparecer con varias acciones: se consulta una sola vez.
    const leidos = new Map<ClaveModulo, Awaited<ReturnType<typeof accionesPermitidas>>>();
    for (const [modulo, accion] of pares) {
      let permisos = leidos.get(modulo);
      if (!permisos) {
        permisos = await accionesPermitidas(rolId, modulo);
        leidos.set(modulo, permisos);
      }
      if (puede(permisos, accion)) {
        next();
        return;
      }
    }

    const opciones = pares
      .map(([modulo, accion]) => `${accion} en «${ETIQUETA_MODULO[modulo]}»`)
      .join(", ");
    throw new ErrorPermisoDenegado(`Tu rol no incluye ninguno de estos permisos: ${opciones}.`);
  };
}

/**
 * Atajo de `exigirAlgunoDe` para la misma acción en varios módulos, p. ej. «ver»
 * los lotes desde cualquiera de las pantallas que los usan.
 */
export function exigirAlgunPermiso(
  modulos: readonly ClaveModulo[],
  accion: Accion,
): RequestHandler {
  return exigirAlgunoDe(modulos.map((modulo) => [modulo, accion] as const));
}
