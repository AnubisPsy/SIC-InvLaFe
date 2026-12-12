/**
 * Arma un `where` con los filtros que vengan. Cada valor viaja como parámetro
 * ($1, $2…), nunca pegado al texto del SQL.
 */
export class Condiciones {
  readonly partes: string[] = [];
  readonly valores: unknown[] = [];

  agregar(sql: (n: string) => string, valor: unknown): void {
    this.valores.push(valor);
    this.partes.push(sql(`$${this.valores.length}`));
  }

  get where(): string {
    return this.partes.length ? ` where ${this.partes.join(" and ")}` : "";
  }

  /** Agrega el valor y devuelve su marcador, para `fetch next $n` o una subconsulta. */
  marcador(valor: unknown): string {
    this.valores.push(valor);
    return `$${this.valores.length}`;
  }
}
