import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../compartido/errores.js";
import type { ClaveCategoria } from "../../compartido/productos.js";
import { esObjetoPlano } from "../../compartido/validacion.js";
import { consultar, consultarUno } from "../../infraestructura/db/pool.js";

/**
 * Catálogo de categorías de producto.
 *
 * Combustible y Aceite son del sistema: llevan una clave fija de la que
 * dependen las pantallas (solo Combustible suma en galones; Aceite es Control
 * de aceite y el valor de lubricante de Despachos). No se borran. Se pueden
 * renombrar: el código nunca mira el nombre, solo la clave. Las que se crean
 * aquí no llevan clave y no suman en combustible ni en aceite.
 */
export interface Categoria {
  id: string;
  nombre: string;
  /** Solo Combustible y Aceite. */
  clave: ClaveCategoria | null;
  /** Productos que la usan: con alguno, no se puede borrar. */
  productos: number;
}

interface FilaCategoria {
  id: number | string;
  nombre: string;
  clave: ClaveCategoria | null;
  productos: number;
}

/** Largo de `categorias.nombre` en la base. */
export const MAXIMO_NOMBRE_CATEGORIA = 60;

const SELECT_CATEGORIA = `
  select c.id, c.nombre, c.clave,
         (select count(*) from productos p where p.categoria_id = c.id) as productos
    from categorias c`;

const aCategoria = (fila: FilaCategoria): Categoria => ({
  id: String(fila.id),
  nombre: fila.nombre,
  clave: fila.clave ?? null,
  productos: Number(fila.productos),
});

/** Las del sistema primero (Combustible, Aceite) y después por nombre. */
export async function listarCategorias(): Promise<Categoria[]> {
  const filas = await consultar<FilaCategoria>(
    `${SELECT_CATEGORIA}
      order by case c.clave when 'combustible' then 0 when 'aceite' then 1 else 2 end, c.nombre`,
    [],
    "cargar las categorías",
  );
  return filas.map(aCategoria);
}

export async function obtenerCategoria(id: string): Promise<Categoria | null> {
  const fila = await consultarUno<FilaCategoria>(`${SELECT_CATEGORIA} where c.id = $1`, [id], "cargar la categoría");
  return fila ? aCategoria(fila) : null;
}

/** Mismas reglas que `validarCategoria` del frontend. */
export function validarNombreCategoria(cuerpo: unknown): string {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorValidacion("El cuerpo de la petición debe ser un objeto JSON.");
  }
  const nombre = typeof cuerpo.nombre === "string" ? cuerpo.nombre.trim().replace(/\s+/g, " ") : "";
  if (!nombre) {
    throw new ErrorValidacion("Revisa el nombre de la categoría.", { nombre: "Escribe el nombre de la categoría." });
  }
  if (nombre.length < 2) {
    throw new ErrorValidacion("Revisa el nombre de la categoría.", {
      nombre: "El nombre debe tener al menos 2 caracteres.",
    });
  }
  if (nombre.length > MAXIMO_NOMBRE_CATEGORIA) {
    throw new ErrorValidacion("Revisa el nombre de la categoría.", {
      nombre: `El nombre no puede pasar de ${MAXIMO_NOMBRE_CATEGORIA} caracteres.`,
    });
  }
  return nombre;
}

/**
 * El nombre no se repite sin distinguir mayúsculas ni acentos: la columna
 * tiene una intercalación CI_AI y la comparación la hace la base. El índice
 * único es la última barrera si dos personas crean la misma a la vez.
 */
async function revisarDuplicado(nombre: string, excepto?: string): Promise<void> {
  const otra = await consultarUno<{ nombre: string }>(
    `select nombre from categorias where nombre = $1${excepto ? " and id <> $2" : ""}`,
    excepto ? [nombre, excepto] : [nombre],
    "revisar el nombre de la categoría",
  );
  if (otra) {
    throw new ErrorValidacion("Revisa el nombre de la categoría.", {
      nombre: `Ya existe la categoría «${otra.nombre}».`,
    });
  }
}

export async function crearCategoria(nombre: string): Promise<Categoria> {
  await revisarDuplicado(nombre);
  const fila = await consultarUno<{ id: number }>(
    "insert into categorias (nombre) output inserted.id values ($1)",
    [nombre],
    "crear la categoría",
  );
  const creada = fila ? await obtenerCategoria(String(fila.id)) : null;
  if (!creada) throw new ErrorNoEncontrado("No se encontró la categoría recién creada.");
  return creada;
}

/** También las del sistema: su clave no cambia, y las pantallas solo miran la clave. */
export async function renombrarCategoria(id: string, nombre: string): Promise<Categoria> {
  await revisarDuplicado(nombre, id);
  const fila = await consultarUno<{ id: number }>(
    "update categorias set nombre = $1 output inserted.id where id = $2",
    [nombre, id],
    "renombrar la categoría",
  );
  if (!fila) throw new ErrorNoEncontrado("No se encontró la categoría.");
  return (await obtenerCategoria(id)) as Categoria;
}

/** Solo las que no son del sistema y ningún producto usa. */
export async function eliminarCategoria(id: string): Promise<void> {
  const categoria = await obtenerCategoria(id);
  if (!categoria) throw new ErrorNoEncontrado("No se encontró la categoría.");
  if (categoria.clave) {
    throw new ErrorConflicto(
      `«${categoria.nombre}» es una categoría del sistema: las pantallas dependen de ella y no se puede borrar.`,
    );
  }
  if (categoria.productos > 0) {
    throw new ErrorConflicto(
      `No se puede borrar «${categoria.nombre}»: la ${categoria.productos === 1 ? "usa 1 producto" : `usan ${categoria.productos} productos`}. Cámbialos de categoría primero.`,
    );
  }
  // La condición se repite en la sentencia: si alguien le asigna un producto
  // entre la revisión y el borrado, la clave foránea lo frena igual.
  await consultar(
    "delete from categorias output deleted.id where id = $1 and clave is null",
    [id],
    "borrar la categoría",
  );
}
