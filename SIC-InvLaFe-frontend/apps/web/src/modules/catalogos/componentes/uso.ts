import type { UsoCliente, UsoProducto, UsoProveedor } from "@invlafe/core";

/** «1 venta», «3 ventas». */
function cuantos(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Las partes con movimientos de un uso, p. ej. ["3 ventas", "1 cotización"]. */
export function partesDeUso(uso: UsoCliente | UsoProveedor | UsoProducto): string[] {
  const partes: string[] = [];
  if ("compras" in uso && uso.compras > 0) partes.push(cuantos(uso.compras, "compra", "compras"));
  if ("ventas" in uso && uso.ventas > 0) partes.push(cuantos(uso.ventas, "venta", "ventas"));
  if ("cotizaciones" in uso && uso.cotizaciones > 0) {
    partes.push(cuantos(uso.cotizaciones, "cotización", "cotizaciones"));
  }
  return partes;
}

/** «a», «a y b», «a, b y c». */
export function enumerar(partes: string[]): string {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

/** Comparación sin mayúsculas ni acentos, para la búsqueda. */
export function normalizarBusqueda(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es").trim();
}
