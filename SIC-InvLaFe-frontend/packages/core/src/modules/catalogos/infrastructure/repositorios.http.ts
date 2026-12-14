import type { ClienteApi } from "../../../infrastructure/http/cliente";
import { id } from "../../../infrastructure/http/consulta";
import type { ID } from "../../../shared/tipos";
import { esClaveCategoria } from "../../../shared/categorias";
import type {
  Categoria,
  Cliente,
  DatosCategoria,
  DatosContacto,
  DatosProducto,
  Directorio,
  Producto,
  Proveedor,
  UsoCliente,
  UsoProducto,
  UsoProveedor,
} from "../domain/entidades";
import { validarCategoria, validarContacto, validarProducto } from "../domain/entidades";
import type {
  RepositorioCategorias,
  RepositorioClientes,
  RepositorioProductos,
  RepositorioProveedores,
} from "../domain/repositorios";

/**
 * Clientes, proveedores y productos a través del backend.
 *
 * Los tres usan las mismas 5 rutas (`/api/<recurso>`), así que comparten esta
 * función. La validación se hace aquí también, antes de enviar, para mostrar
 * los errores al instante; el backend vuelve a validar.
 */
function crearRepositorioCatalogo<T, D, U>(
  api: ClienteApi,
  recurso: string,
  etiqueta: string,
  validar: (datos: D) => unknown,
) {
  const base = `/api/${recurso}`;

  return {
    async listar(): Promise<T[]> {
      const r = await api.solicitar<{ registros: T[] }>(base, { contexto: `cargar los ${recurso}` });
      return r.registros;
    },

    /** Uso, saldos y existencia de cada registro, para la pantalla del catálogo. */
    async directorio(): Promise<Directorio<T, U>> {
      return api.solicitar<Directorio<T, U>>(`${base}/directorio`, { contexto: `cargar los ${recurso}` });
    },

    async obtener(registroId: ID): Promise<T | null> {
      const r = await api.solicitar<{ registro: T | null }>(`${base}/${id(registroId)}`, {
        contexto: `cargar el ${etiqueta}`,
      });
      return r.registro;
    },

    async crear(datos: D): Promise<T> {
      const r = await api.solicitar<{ registro: T }>(base, {
        metodo: "POST",
        contexto: `crear el ${etiqueta}`,
        cuerpo: validar(datos),
      });
      return r.registro;
    },

    async actualizar(registroId: ID, datos: D): Promise<T> {
      const r = await api.solicitar<{ registro: T }>(`${base}/${id(registroId)}`, {
        metodo: "PATCH",
        contexto: `actualizar el ${etiqueta}`,
        cuerpo: validar(datos),
      });
      return r.registro;
    },

    async eliminar(registroId: ID): Promise<void> {
      await api.solicitar<void>(`${base}/${id(registroId)}`, {
        metodo: "DELETE",
        contexto: `eliminar el ${etiqueta}`,
      });
    },
  };
}

export function crearRepositorioProveedores(api: ClienteApi): RepositorioProveedores {
  return crearRepositorioCatalogo<Proveedor, DatosContacto, UsoProveedor>(api, "proveedores", "proveedor", (d) =>
    validarContacto(d, "proveedor"),
  );
}

export function crearRepositorioClientes(api: ClienteApi): RepositorioClientes {
  return crearRepositorioCatalogo<Cliente, DatosContacto, UsoCliente>(api, "clientes", "cliente", (d) =>
    validarContacto(d, "cliente"),
  );
}

export function crearRepositorioProductos(api: ClienteApi): RepositorioProductos {
  return crearRepositorioCatalogo<Producto, DatosProducto, UsoProducto>(api, "productos", "producto", validarProducto);
}

interface FilaCategoria {
  id: string | number;
  nombre: string;
  clave: string | null;
  productos: number | string;
}

const aCategoria = (fila: FilaCategoria): Categoria => ({
  id: String(fila.id),
  nombre: fila.nombre,
  clave: esClaveCategoria(fila.clave) ? fila.clave : null,
  productos: Number(fila.productos),
});

/**
 * Categorías de producto. Crear, renombrar y borrar exigen permiso en
 * Productos (crear, editar, eliminar); el backend lo comprueba.
 */
export function crearRepositorioCategorias(api: ClienteApi): RepositorioCategorias {
  const base = "/api/categorias";
  return {
    async listar() {
      const r = await api.solicitar<{ registros: FilaCategoria[] }>(base, { contexto: "cargar las categorías" });
      return r.registros.map(aCategoria);
    },

    async crear(datos: DatosCategoria) {
      const r = await api.solicitar<{ registro: FilaCategoria }>(base, {
        metodo: "POST",
        contexto: "crear la categoría",
        cuerpo: validarCategoria(datos),
      });
      return aCategoria(r.registro);
    },

    async renombrar(categoriaId: ID, datos: DatosCategoria) {
      const r = await api.solicitar<{ registro: FilaCategoria }>(`${base}/${id(categoriaId)}`, {
        metodo: "PATCH",
        contexto: "renombrar la categoría",
        cuerpo: validarCategoria(datos),
      });
      return aCategoria(r.registro);
    },

    async eliminar(categoriaId: ID) {
      await api.solicitar<void>(`${base}/${id(categoriaId)}`, {
        metodo: "DELETE",
        contexto: "borrar la categoría",
      });
    },
  };
}
