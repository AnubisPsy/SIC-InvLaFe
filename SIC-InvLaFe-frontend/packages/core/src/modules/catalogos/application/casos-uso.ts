import type { ID } from "../../../shared/tipos";
import type {
  Cliente,
  DatosContacto,
  DatosProducto,
  Producto,
  Proveedor,
} from "../domain/entidades";
import { esAceite } from "../domain/entidades";
import type {
  RepositorioClientes,
  RepositorioProductos,
  RepositorioProveedores,
} from "../domain/repositorios";

export interface CasosUsoCatalogos {
  listarProveedores(): Promise<Proveedor[]>;
  crearProveedor(datos: DatosContacto): Promise<Proveedor>;
  actualizarProveedor(id: ID, datos: DatosContacto): Promise<Proveedor>;
  eliminarProveedor(id: ID): Promise<void>;

  listarClientes(): Promise<Cliente[]>;
  crearCliente(datos: DatosContacto): Promise<Cliente>;
  actualizarCliente(id: ID, datos: DatosContacto): Promise<Cliente>;
  eliminarCliente(id: ID): Promise<void>;

  listarProductos(): Promise<Producto[]>;
  crearProducto(datos: DatosProducto): Promise<Producto>;
  actualizarProducto(id: ID, datos: DatosProducto): Promise<Producto>;
  eliminarProducto(id: ID): Promise<void>;
  /**
   * Ids de los productos de «Control de aceite». El id cambia entre entornos;
   * puede haber varios si el catálogo tiene «Aceite» y «Lubricante» como filas
   * distintas.
   */
  idsDeAceite(): Promise<ID[]>;
}

export function crearCasosUsoCatalogos(deps: {
  proveedores: RepositorioProveedores;
  clientes: RepositorioClientes;
  productos: RepositorioProductos;
}): CasosUsoCatalogos {
  const { proveedores, clientes, productos } = deps;

  return {
    listarProveedores: () => proveedores.listar(),
    crearProveedor: (datos) => proveedores.crear(datos),
    actualizarProveedor: (id, datos) => proveedores.actualizar(id, datos),
    eliminarProveedor: (id) => proveedores.eliminar(id),

    listarClientes: () => clientes.listar(),
    crearCliente: (datos) => clientes.crear(datos),
    actualizarCliente: (id, datos) => clientes.actualizar(id, datos),
    eliminarCliente: (id) => clientes.eliminar(id),

    listarProductos: () => productos.listar(),
    crearProducto: (datos) => productos.crear(datos),
    actualizarProducto: (id, datos) => productos.actualizar(id, datos),
    eliminarProducto: (id) => productos.eliminar(id),

    async idsDeAceite() {
      const lista = await productos.listar();
      return lista.filter(esAceite).map((producto) => producto.id);
    },
  };
}
