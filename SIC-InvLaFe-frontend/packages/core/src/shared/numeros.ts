import { CONFIG_REGIONAL } from "./config";
import {
  SEPARADOR_UNIDADES,
  UNIDAD_GALONES,
  sumarPorUnidad,
  textoUnidad,
  type CantidadDeProducto,
  type CantidadEnUnidad,
  type Unidad,
} from "./unidades";

export const DECIMALES_MONTO = 2;
export const DECIMALES_CANTIDAD = 2;

/**
 * Redondeo half-away-from-zero estable.
 *
 * `Math.round` sobre flotantes arrastra el error de representación binaria
 * (`Math.round(1.005 * 100) === 100`), lo que en una columna de dinero produce
 * saldos que no cierran. El `Number(...)+"e"` fuerza el redondeo decimal.
 */
export function redondear(valor: number, decimales: number): number {
  if (!Number.isFinite(valor)) return 0;
  const factor = `e${decimales}`;
  const factorInverso = `e-${decimales}`;
  return Number(`${Math.round(Number(`${valor}${factor}`))}${factorInverso}`);
}

export const redondearMonto = (valor: number): number =>
  redondear(valor, DECIMALES_MONTO);

export const redondearCantidad = (valor: number): number =>
  redondear(valor, DECIMALES_CANTIDAD);

/** Suma una lista de montos redondeando solo al final, para no acumular error. */
export function sumarMontos(montos: readonly number[]): number {
  return redondearMonto(montos.reduce((total, monto) => total + monto, 0));
}

/**
 * Comparación tolerante para dinero. Dos montos que difieren en menos de medio
 * centavo son el mismo monto: evita que un saldo de `0.0000001` se muestre como
 * pendiente.
 */
export function montosIguales(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

export function esCero(monto: number): boolean {
  return montosIguales(monto, 0);
}

/**
 * Tope de cualquier cantidad, precio o monto que se escribe a mano: 10 cifras
 * enteras, igual que el backend (`MAXIMO_IMPORTE` en `compartido/consultas`).
 */
export const MAXIMO_IMPORTE = 9_999_999_999.99;
export const CIFRAS_ENTERAS_MAXIMAS = 10;
export const TEXTO_MAXIMO_IMPORTE = "9,999,999,999.99";

/**
 * Lleva lo escrito o pegado en un campo numérico a la forma canónica
 * `1234.5`. Devuelve `null` si no es un decimal positivo: letras, signos,
 * notación científica («1e5»), varios puntos…
 *
 * Acepta la coma decimal (`12,5`, la del teclado de algunos celulares) y el
 * separador de miles al pegar (`1,250.50`, como se muestran los montos).
 */
export function normalizarDecimal(texto: string): string | null {
  const limpio = texto.trim().replace(/[\s\u00a0]/g, "");
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(limpio)) return limpio.replace(/,/g, "");
  if (/^\d*,\d*$/.test(limpio)) return limpio.replace(",", ".");
  if (/^\d*\.?\d*$/.test(limpio)) return limpio;
  return null;
}

export type EscrituraDecimal =
  | { valida: true; texto: string }
  | { valida: false; motivo: string };

/**
 * Decide si lo que queda en un campo numérico tras teclear o pegar se acepta.
 * Lo usa la entrada decimal para no dejar pasar ni un carácter inválido.
 */
export function revisarEscrituraDecimal(
  texto: string,
  decimales: number,
  { monto = false }: { monto?: boolean } = {},
): EscrituraDecimal {
  const normal = normalizarDecimal(texto);
  if (normal === null) {
    return {
      valida: false,
      motivo: "Solo se admiten dígitos y un punto decimal: sin letras, signos ni «e».",
    };
  }
  const [entera = "", fraccion] = normal.split(".");
  if (fraccion !== undefined && fraccion.length > decimales) {
    return { valida: false, motivo: `Admite hasta ${decimales} decimales.` };
  }
  if (entera.replace(/^0+(?=\d)/, "").length > CIFRAS_ENTERAS_MAXIMAS) {
    const tope = monto ? formatearMonto(MAXIMO_IMPORTE) : TEXTO_MAXIMO_IMPORTE;
    return { valida: false, motivo: `No puede pasar de ${tope}.` };
  }
  return { valida: true, texto: normal };
}

/**
 * Convierte el texto de un campo numérico a número. Estricto: solo dígitos y
 * un separador decimal; «1e5», «-5», «0x10» o «12abc» dan `null`.
 */
export function parsearNumero(entrada: string | number | null | undefined): number | null {
  if (typeof entrada === "number") return Number.isFinite(entrada) ? entrada : null;
  if (entrada === null || entrada === undefined) return null;

  const normal = normalizarDecimal(entrada);
  if (normal === null || !/\d/.test(normal)) return null;
  return Number(normal);
}

/**
 * Revisa una cantidad, precio o monto ya convertido a número, con las mismas
 * reglas que el backend: redondeado a 2 decimales debe ser mayor que cero y no
 * pasar de `MAXIMO_IMPORTE`. `sujeto` va en mayúscula («La cantidad»).
 * Con `monto`, el tope del mensaje va con moneda («LPS 9,999,999,999.99»).
 * Devuelve el mensaje para el campo o `null`.
 */
export function revisarImporte(
  valor: number,
  sujeto: string,
  { monto = false }: { monto?: boolean } = {},
): string | null {
  if (!Number.isFinite(valor)) return `${sujeto} debe ser un número.`;
  // El tope se mira antes de redondear: `redondear` da NaN con valores como
  // 1e20, cuya notación no admite otro exponente.
  if (valor >= MAXIMO_IMPORTE + 0.005) {
    return `${sujeto} no puede pasar de ${monto ? formatearMonto(MAXIMO_IMPORTE) : TEXTO_MAXIMO_IMPORTE}.`;
  }
  if (redondearMonto(valor) <= 0) return `${sujeto} debe ser mayor que cero.`;
  return null;
}

export function formatearMonto(valor: number): string {
  return new Intl.NumberFormat(CONFIG_REGIONAL.locale, {
    style: "currency",
    currency: CONFIG_REGIONAL.moneda,
    minimumFractionDigits: DECIMALES_MONTO,
    maximumFractionDigits: DECIMALES_MONTO,
  }).format(redondearMonto(valor));
}

/** Número con hasta dos decimales y sin unidad (p. ej. una celda de cantidad sin unidad). */
export function formatearNumero(valor: number): string {
  return new Intl.NumberFormat(CONFIG_REGIONAL.locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: DECIMALES_CANTIDAD,
  }).format(redondearCantidad(valor));
}

export function formatearCantidad(valor: number, unidad: Unidad): string {
  return `${formatearNumero(valor)} ${textoUnidad(unidad, redondearCantidad(valor))}`;
}

/**
 * Cantidades de varias unidades sin sumarlas entre sí: «300 gal · 20 cajas».
 * Agrupa por unidad (galones primero); sin cantidades, «0 gal».
 */
export function formatearCantidades(lista: readonly CantidadEnUnidad[]): string {
  const porUnidad = sumarPorUnidad(lista);
  if (porUnidad.length === 0) return formatearCantidad(0, UNIDAD_GALONES);
  return porUnidad.map((c) => formatearCantidad(c.cantidad, c.unidad)).join(SEPARADOR_UNIDADES);
}

/**
 * Porcentaje para una tarjeta: entero desde 10%, con un decimal por debajo
 * («0.6%») y «<0.1%» si hay algo pero no alcanza a mostrarse: nunca «0%»
 * cuando ya se pagó o cobró algo. Arriba, lo mismo al revés: nunca «100%»
 * mientras quede saldo («99.6%», y «>99.9%» si ni el decimal alcanza).
 */
export function formatearPorcentaje(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return "0%";
  if (valor < 0.1) return "<0.1%";
  if (valor < 100 && redondear(valor, 1) >= 100) return ">99.9%";
  const decimales = redondear(valor, 1) < 10 || (valor < 100 && redondear(valor, 0) >= 100) ? 1 : 0;
  const numero = new Intl.NumberFormat(CONFIG_REGIONAL.locale, {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(redondear(valor, decimales));
  return `${numero}%`;
}

/**
 * Línea secundaria de una tarjeta de galones con los productos que se miden
 * en otra unidad: «Aceite: 10 cajas». `undefined` si no hay ninguno: el
 * backend solo manda los que tienen movimiento en el filtro.
 */
export function textoOtrasUnidades(otros: readonly CantidadDeProducto[]): string | undefined {
  if (otros.length === 0) return undefined;
  return otros
    .map((otro) => `${otro.producto}: ${formatearCantidad(otro.cantidad, otro.unidad)}`)
    .join(SEPARADOR_UNIDADES);
}
