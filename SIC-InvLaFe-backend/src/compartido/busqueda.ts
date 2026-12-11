/**
 * Búsqueda de texto con las mismas reglas que `normalizar` del frontend, que
 * era quien filtraba antes de que los cálculos pasaran al backend:
 *
 * - sin distinguir mayúsculas ni acentos («Díesel» = «diesel»);
 * - los espacios y signos cuentan como un solo separador, así que «fac 01»
 *   encuentra «FAC-01» y «uno-suyapa» encuentra «UNO SUYAPA».
 *
 * El texto buscado se normaliza aquí, en TypeScript, exactamente como en el
 * frontend. La columna se normaliza en SQL: `translate` cambia los signos por
 * `_`, los `replace` anidados juntan los separadores repetidos y la
 * intercalación `CI_AI` resuelve mayúsculas y acentos.
 */

/** Igual que `normalizar` del frontend (`packages/core/src/shared/texto.ts`). */
export function normalizarBusqueda(valor: string | null | undefined): string {
  if (!valor) return "";
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Signos que en una columna cuentan como separador. Cubre lo que aparece en
 * nombres y números de factura; cualquier otro símbolo se compara tal cual.
 */
const SEPARADORES = " -./\\#,;:()&+*'\"!?¿¡[]{}|@$%=<>~^`°ºª_";

/** Literal N'…' de T-SQL con las comillas simples duplicadas. */
const literal = (texto: string) => `N'${texto.replace(/'/g, "''")}'`;

/** Expresión SQL que normaliza `columna` para compararla con `normalizarBusqueda`. */
function columnaNormalizada(columna: string): string {
  let expresion = `translate(lower(${columna}), ${literal(SEPARADORES)}, ${literal("_".repeat(SEPARADORES.length))})`;
  // Cinco pasadas juntan rachas de hasta 32 separadores seguidos.
  for (let i = 0; i < 5; i++) expresion = `replace(${expresion}, N'__', N'_')`;
  return expresion;
}

/**
 * Prepara la búsqueda de `texto` y devuelve una función que, para cada
 * columna, arma la condición «esta columna contiene el texto». Así cada
 * consulta la combina como le haga falta (también dentro de un `exists`).
 *
 * Devuelve `null` si el texto, ya normalizado, queda vacío: entonces no se
 * filtra, igual que en el frontend. `marcador` registra el valor como
 * parámetro y devuelve su `$n`; el texto nunca se pega al SQL.
 */
export function prepararBusqueda(
  texto: string | undefined,
  marcador: (valor: unknown) => string,
): ((columna: string) => string) | null {
  const normalizado = normalizarBusqueda(texto);
  if (!normalizado) return null;

  // Tras normalizar solo quedan [a-z0-9_]; `_` es comodín en LIKE y se escapa.
  const m = marcador(`%${normalizado.replace(/_/g, "\\_")}%`);
  return (columna) =>
    `${columnaNormalizada(columna)} collate Latin1_General_CI_AI like ${m} escape '\\'`;
}
