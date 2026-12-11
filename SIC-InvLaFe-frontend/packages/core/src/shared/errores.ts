/**
 * Jerarquía de errores del dominio.
 *
 * Los casos de uso lanzan estos errores en lugar de devolver `Result`, porque
 * TanStack Query ya modela el fallo como estado (`query.error` / `mutation.error`)
 * y la UI solo necesita leer `error.mensajeUsuario`.
 */
export type CodigoError =
  | "VALIDACION"
  | "NO_ENCONTRADO"
  | "CONFLICTO"
  | "PERMISO_DENEGADO"
  | "AUTENTICACION"
  | "INFRAESTRUCTURA";

export class ErrorApp extends Error {
  readonly codigo: CodigoError;
  /** Texto seguro para mostrar directamente al usuario final. */
  readonly mensajeUsuario: string;
  readonly detalle: unknown;
  /**
   * Identificador corto con el que el backend registró un error inesperado
   * («A7F3C2»). Se muestra discreto para que la persona pueda reportarlo y
   * el administrador lo busque en el registro.
   */
  readonly referencia: string | null;

  constructor(
    codigo: CodigoError,
    mensajeUsuario: string,
    detalle?: unknown,
    referencia: string | null = null,
  ) {
    super(mensajeUsuario);
    this.name = new.target.name;
    this.codigo = codigo;
    this.mensajeUsuario = mensajeUsuario;
    this.detalle = detalle;
    this.referencia = referencia;
  }
}

/** Datos de entrada inválidos según las reglas de negocio. */
export class ErrorValidacion extends ErrorApp {
  /** Errores por campo, para pintarlos junto a cada input. */
  readonly campos: Record<string, string>;

  constructor(mensajeUsuario: string, campos: Record<string, string> = {}) {
    super("VALIDACION", mensajeUsuario, campos);
    this.campos = campos;
  }
}

/** El recurso solicitado no existe (o RLS lo oculta, que es indistinguible). */
export class ErrorNoEncontrado extends ErrorApp {
  constructor(recurso: string, id?: string) {
    super(
      "NO_ENCONTRADO",
      id ? `No se encontró ${recurso} con id ${id}.` : `No se encontró ${recurso}.`,
    );
  }
}

/**
 * El estado actual impide la operación: existencia insuficiente en el lote,
 * abono mayor al saldo, o una escritura concurrente que ganó la carrera.
 */
export class ErrorConflicto extends ErrorApp {
  constructor(mensajeUsuario: string, detalle?: unknown) {
    super("CONFLICTO", mensajeUsuario, detalle);
  }
}

/** El rol del usuario no incluye la acción sobre el módulo. */
export class ErrorPermisoDenegado extends ErrorApp {
  constructor(mensajeUsuario = MENSAJE_SIN_PERMISO) {
    super("PERMISO_DENEGADO", mensajeUsuario);
  }
}

/** Sesión ausente, expirada o credenciales incorrectas. */
export class ErrorAutenticacion extends ErrorApp {
  constructor(mensajeUsuario: string, detalle?: unknown) {
    super("AUTENTICACION", mensajeUsuario, detalle);
  }
}

/** Fallo de red, del backend o cualquier cosa fuera del control del dominio. */
export class ErrorInfraestructura extends ErrorApp {
  constructor(
    mensajeUsuario = MENSAJE_INESPERADO,
    detalle?: unknown,
    referencia: string | null = null,
  ) {
    super("INFRAESTRUCTURA", mensajeUsuario, detalle, referencia);
  }
}

export function esErrorApp(valor: unknown): valor is ErrorApp {
  return valor instanceof ErrorApp;
}

/**
 * Lo que se dice cuando algo falla sin que la persona pueda hacer nada más que
 * reintentar. Sin palabras técnicas: quien usa el sistema no sabe qué es un
 * servidor ni un código de estado.
 */
export const MENSAJE_INESPERADO =
  "Algo salió mal. Inténtalo de nuevo en unos minutos. Si sigue pasando, avisa al administrador.";

export const MENSAJE_SESION_TERMINADA = "Tu sesión terminó. Vuelve a iniciar sesión para continuar.";
export const MENSAJE_SIN_PERMISO =
  "No tienes permiso para hacer esto. Si lo necesitas, pídelo al administrador.";

/**
 * Extrae un mensaje presentable de cualquier cosa que haya sido lanzada.
 *
 * Solo un `ErrorApp` trae texto pensado para la persona; el `message` de
 * cualquier otro error (un `TypeError`, un fallo de una librería) es técnico
 * y nunca se muestra.
 */
export function mensajeDeError(valor: unknown): string {
  if (esErrorApp(valor)) return valor.mensajeUsuario;
  return MENSAJE_INESPERADO;
}

/** La referencia del error, si el backend la dio. */
export function referenciaDeError(valor: unknown): string | null {
  return esErrorApp(valor) ? valor.referencia : null;
}

/**
 * Mensaje y referencia en un solo texto, para donde no cabe más que una línea
 * (un aviso flotante). Donde se pueda, mejor `MensajeError` en la web, que
 * pinta la referencia aparte y más discreta.
 */
export function textoDeError(valor: unknown): string {
  const referencia = referenciaDeError(valor);
  return referencia ? `${mensajeDeError(valor)} Código: ${referencia}` : mensajeDeError(valor);
}
