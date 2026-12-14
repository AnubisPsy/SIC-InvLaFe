import type { Request } from "express";
import { ErrorValidacion } from "./errores.js";
import { CLAVES_CATEGORIA, esClaveCategoria, type ClaveCategoria } from "./productos.js";
import { esObjetoPlano } from "./validacion.js";

/**
 * Lectura de filtros (`?desde=...&hasta=...`) y validación de cuerpos con
 * números y fechas. Los usan compras, ventas, cobros y cotizaciones.
 */

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Texto de un filtro de la URL, o `undefined` si no vino. */
export function filtroTexto(req: Request, nombre: string): string | undefined {
  const valor = req.query[nombre];
  const texto = (Array.isArray(valor) ? valor[0] : valor)?.toString().trim();
  return texto ? texto : undefined;
}

/** Fecha `YYYY-MM-DD` de un filtro de la URL. */
export function filtroFecha(req: Request, nombre: string): string | undefined {
  const texto = filtroTexto(req, nombre);
  if (texto !== undefined && !PATRON_FECHA.test(texto)) {
    throw new ErrorValidacion(`El filtro «${nombre}» debe tener el formato AAAA-MM-DD.`);
  }
  return texto;
}

/** Categoría del sistema de `?categoria=` (por su clave): combustible o aceite. */
export function filtroCategoria(req: Request): ClaveCategoria | undefined {
  const texto = filtroTexto(req, "categoria");
  if (texto !== undefined && !esClaveCategoria(texto)) {
    throw new ErrorValidacion(`El filtro «categoria» debe ser ${CLAVES_CATEGORIA.join(" o ")}.`);
  }
  return texto;
}

export function filtroBooleano(req: Request, nombre: string): boolean {
  return filtroTexto(req, nombre) === "true";
}

/** Número entero positivo con tope, para `?limite=`. */
export function filtroLimite(req: Request, porDefecto: number, maximo = 5000): number {
  const texto = filtroTexto(req, "limite");
  if (texto === undefined) return porDefecto;
  const numero = Number(texto);
  if (!Number.isInteger(numero) || numero < 1) {
    throw new ErrorValidacion("El filtro «limite» debe ser un número entero positivo.");
  }
  return Math.min(numero, maximo);
}

// --- Cuerpos JSON --------------------------------------------------------------

export function cuerpoObjeto(cuerpo: unknown): Record<string, unknown> {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }
  return cuerpo;
}

/** Texto obligatorio. */
export function campoTexto(datos: Record<string, unknown>, nombre: string): string {
  const valor = typeof datos[nombre] === "string" ? (datos[nombre] as string).trim() : "";
  if (!valor) throw new ErrorValidacion(`Falta el campo «${nombre}».`, { [nombre]: "Obligatorio." });
  return valor;
}

/** Texto opcional: `null` si viene vacío o no viene. */
export function campoTextoOpcional(datos: Record<string, unknown>, nombre: string): string | null {
  const valor = datos[nombre];
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw new ErrorValidacion(`El campo «${nombre}» debe ser texto.`, { [nombre]: "Debe ser texto." });
  }
  return valor.trim() || null;
}

export function campoFecha(datos: Record<string, unknown>, nombre: string): string {
  const valor = campoTexto(datos, nombre);
  if (!PATRON_FECHA.test(valor)) {
    throw new ErrorValidacion(`El campo «${nombre}» debe tener el formato AAAA-MM-DD.`, {
      [nombre]: "Usa el formato AAAA-MM-DD.",
    });
  }
  return valor;
}

/**
 * Número finito redondeado a 2 decimales y dentro de `MAXIMO_IMPORTE`.
 * `minimo` es inclusivo; con `estricto`, debe ser mayor. La comparación se
 * hace después de redondear, así 0.004 no pasa como «mayor que cero» para
 * guardarse como 0.
 */
export function campoNumero(
  datos: Record<string, unknown>,
  nombre: string,
  {
    minimo = 0,
    estricto = false,
    monto = false,
  }: { minimo?: number; estricto?: boolean; monto?: boolean } = {},
): number {
  const valor = datos[nombre];
  const numero = redondear2(typeof valor === "number" ? valor : Number.NaN);
  const valido = Number.isFinite(numero) && (estricto ? numero > minimo : numero >= minimo);
  if (!valido) {
    const condicion = estricto ? `mayor que ${minimo}` : `mayor o igual a ${minimo}`;
    throw new ErrorValidacion(`El campo «${nombre}» debe ser un número ${condicion}.`, {
      [nombre]: `Debe ser un número ${condicion}.`,
    });
  }
  if (numero > MAXIMO_IMPORTE) {
    throw new ErrorValidacion(`El campo «${nombre}» pasa del máximo permitido.`, {
      [nombre]: `No puede pasar de ${monto ? formatearMonto(MAXIMO_IMPORTE) : TEXTO_MAXIMO_IMPORTE}.`,
    });
  }
  return numero;
}

/**
 * Tope de cualquier cantidad, precio o monto que se escribe a mano: 10 cifras
 * enteras. Las columnas guardan hasta 12 (DECIMAL(14,2)) o 14 (DECIMAL(18,4));
 * el tope deja margen y evita que un valor desbordado termine en un 502.
 */
export const MAXIMO_IMPORTE = 9_999_999_999.99;
export const TEXTO_MAXIMO_IMPORTE = "9,999,999,999.99";

const FORMATO_MONTO = new Intl.NumberFormat("es-HN", {
  style: "currency",
  currency: "LPS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Dinero en un mensaje, igual que `formatearMonto` del frontend: «LPS 1,530.00». */
export function formatearMonto(valor: number): string {
  return FORMATO_MONTO.format(redondear2(valor));
}

/**
 * Revisa un número escrito a mano: lo redondea a 2 decimales y devuelve el
 * mensaje de error para el campo, o `null` si es válido. `sujeto` empieza en
 * mayúscula («La cantidad», «El precio unitario»).
 */
export function revisarImporte(
  crudo: number,
  sujeto: string,
  { permitirCero = false, monto = false }: { permitirCero?: boolean; monto?: boolean } = {},
): { valor: number; error: string | null } {
  const valor = redondear2(crudo);
  if (!Number.isFinite(valor)) return { valor, error: `${sujeto} debe ser un número.` };
  if (permitirCero ? valor < 0 : valor <= 0) {
    const condicion = permitirCero ? "mayor o igual a cero" : "mayor que cero";
    return { valor, error: `${sujeto} debe ser ${condicion}.` };
  }
  if (valor > MAXIMO_IMPORTE) {
    const tope = monto ? formatearMonto(MAXIMO_IMPORTE) : TEXTO_MAXIMO_IMPORTE;
    return { valor, error: `${sujeto} no puede pasar de ${tope}.` };
  }
  return { valor, error: null };
}

/** Redondeo a 2 decimales, igual que `redondearCantidad` y `redondearMonto` del frontend. */
export function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}
