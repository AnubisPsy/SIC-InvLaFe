import sql from "mssql";
import {
  ErrorConflicto,
  ErrorHttp,
  ErrorInfraestructura,
  ErrorValidacion,
} from "../../compartido/errores.js";
import { leerEntorno } from "../../config/entorno.js";

/**
 * Conexión a SQL Server.
 *
 * Un *pool* mantiene unas pocas conexiones abiertas y las reparte entre las
 * peticiones, en lugar de abrir y cerrar una por cada consulta.
 */

/** Cualquier objeto que pueda ejecutar consultas: el pool o una transacción activa. */
export type Ejecutor = sql.ConnectionPool | sql.Transaction;

let pool: sql.ConnectionPool | null = null;
let conexion: Promise<sql.ConnectionPool> | null = null;

function crearPool(): sql.ConnectionPool {
  const db = leerEntorno().baseDatos;

  const nuevo = new sql.ConnectionPool({
    server: db.servidor,
    port: db.puerto,
    database: db.base,
    user: db.usuario,
    password: db.clave,
    options: {
      encrypt: true,
      trustServerCertificate: db.confiarCertificado,
      // Las columnas DATE/DATETIMEOFFSET se leen en UTC, sin que la zona
      // horaria del proceso corra el día. Ver `normalizarFechas`.
      useUTC: true,
    },
    pool: { max: 10 },
  });

  // Una conexión inactiva que se cae no debe tumbar el proceso.
  nuevo.on("error", (error) => {
    console.error("Error en una conexión inactiva de SQL Server:", error);
  });

  return nuevo;
}

/** Devuelve el pool, conectándolo la primera vez que se pide. */
function obtenerPool(): Promise<sql.ConnectionPool> {
  if (pool?.connected) return Promise.resolve(pool);
  if (!conexion) {
    pool = crearPool();
    conexion = pool.connect();
  }
  return conexion;
}

/**
 * Traduce los marcadores `$1, $2...` (como los usa el código, heredados de
 * PostgreSQL) a los `@p1, @p2...` que espera `mssql`.
 */
function aMarcadoresMssql(textoSql: string): string {
  return textoSql.replace(/\$(\d+)/g, (_coincide, numero: string) => `@p${numero}`);
}

/**
 * SQL Server devuelve `DATE` y `DATETIMEOFFSET` como objetos `Date`. Se
 * convierten a texto para que el JSON de la API salga igual que antes:
 * `DATE` como `"YYYY-MM-DD"` (sin objetos `Date` ni corrimiento de zona
 * horaria) y `DATETIMEOFFSET` como ISO 8601 completo.
 *
 * Solo afecta a las columnas del nivel superior: los valores anidados dentro
 * de un `JSON_QUERY(... FOR JSON PATH)` ya llegan como texto, porque SQL
 * Server los serializa como parte del JSON antes de que el driver los vea.
 */
function normalizarFechas<T>(resultado: sql.IResult<T>): T[] {
  const columnas = resultado.recordset?.columns ?? {};
  const deFecha: string[] = [];
  const deFechaHora: string[] = [];

  for (const [nombre, meta] of Object.entries(columnas)) {
    if (meta.type === sql.Date) deFecha.push(nombre);
    else if (meta.type === sql.DateTimeOffset || meta.type === sql.DateTime2) {
      deFechaHora.push(nombre);
    }
  }

  if (deFecha.length === 0 && deFechaHora.length === 0) {
    return resultado.recordset as unknown as T[];
  }

  return (resultado.recordset as unknown as Array<Record<string, unknown>>).map((fila) => {
    for (const nombre of deFecha) {
      const valor = fila[nombre];
      if (valor instanceof Date) fila[nombre] = valor.toISOString().slice(0, 10);
    }
    for (const nombre of deFechaHora) {
      const valor = fila[nombre];
      if (valor instanceof Date) fila[nombre] = valor.toISOString();
    }
    return fila;
  }) as unknown as T[];
}

/** Ejecuta una consulta y devuelve todas las filas. */
export async function consultar<T = Record<string, unknown>>(
  textoSql: string,
  parametros: unknown[] = [],
  contexto = "consultar la base de datos",
  ejecutor?: Ejecutor,
): Promise<T[]> {
  try {
    const base = ejecutor ?? (await obtenerPool());
    // `new sql.Request` no acepta la unión `Ejecutor` directamente: el `instanceof`
    // reduce `base` a uno de los dos tipos en cada rama, aunque el código sea igual.
    const peticion = base instanceof sql.Transaction ? new sql.Request(base) : new sql.Request(base);

    parametros.forEach((valor, indice) => {
      peticion.input(`p${indice + 1}`, valor);
    });

    const resultado = await peticion.query<T>(aMarcadoresMssql(textoSql));
    return normalizarFechas(resultado);
  } catch (error) {
    throw traducirErrorMssql(error, contexto);
  }
}

/** Igual que `consultar`, pero devuelve solo la primera fila o `null`. */
export async function consultarUno<T = Record<string, unknown>>(
  textoSql: string,
  parametros: unknown[] = [],
  contexto = "consultar la base de datos",
  ejecutor?: Ejecutor,
): Promise<T | null> {
  const filas = await consultar<T>(textoSql, parametros, contexto, ejecutor);
  return filas[0] ?? null;
}

/**
 * Ejecuta varias consultas como una sola operación: o se guardan todas o
 * ninguna. Si `trabajo` lanza un error, se deshace todo lo hecho dentro.
 */
export async function transaccion<T>(
  trabajo: (transaccion: sql.Transaction) => Promise<T>,
  contexto = "guardar los cambios",
): Promise<T> {
  const poolConectado = await obtenerPool();
  const tx = new sql.Transaction(poolConectado);

  try {
    await tx.begin();
    const resultado = await trabajo(tx);
    await tx.commit();
    return resultado;
  } catch (error) {
    await tx.rollback().catch(() => undefined);
    throw traducirErrorMssql(error, contexto);
  }
}

/** Traduce los errores de SQL Server a la jerarquía de la API. */
export function traducirErrorMssql(error: unknown, contexto: string): ErrorHttp {
  if (error instanceof ErrorHttp) return error;

  const numero = (error as { number?: unknown } | null)?.number;
  const mensaje = String((error as { message?: unknown } | null)?.message ?? "");

  switch (numero) {
    case 2627: // violación de llave primaria / índice único
    case 2601: // violación de índice único filtrado
      return new ErrorConflicto("Ya existe un registro con esos datos.", error);
    case 547: // violación de FOREIGN KEY o CHECK
      if (/FOREIGN KEY/i.test(mensaje)) {
        return new ErrorConflicto(
          "No se puede completar: el registro está referenciado por otros datos, " +
            "o hace referencia a uno que no existe.",
          error,
        );
      }
      return new ErrorConflicto(
        "Los datos no cumplen una validación de la base de datos.",
        error,
      );
    case 515: // no se puede insertar NULL en una columna obligatoria
      return new ErrorConflicto("Faltan datos obligatorios para guardar el registro.", error);
    case 245: // conversión de tipos fallida (p. ej. texto donde se esperaba un número)
    case 8114: // error al convertir el tipo de datos
    case 8115: // desbordamiento aritmético al convertir
      return new ErrorValidacion("Algún dato enviado no tiene un formato válido.");
    case 207: // nombre de columna inválido
    case 208: // nombre de objeto inválido
      return new ErrorInfraestructura(
        "La estructura de la base no coincide con la esperada por el servidor.",
        error,
      );
    default:
      return new ErrorInfraestructura(`No se pudo ${contexto}.`, error);
  }
}

/** Comprueba que la base responde. Lo usa la sonda de salud. */
export async function baseDisponible(): Promise<boolean> {
  try {
    const conectado = await obtenerPool();
    await conectado.request().query("select 1 as ok");
    return true;
  } catch {
    return false;
  }
}

/** Cierra todas las conexiones. Se llama al apagar el servidor. */
export async function cerrarPool(): Promise<void> {
  if (pool) await pool.close();
  pool = null;
  conexion = null;
}
