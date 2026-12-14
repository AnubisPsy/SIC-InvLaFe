import type { ID } from "../../../shared/tipos";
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
import type {
  RepositorioCategorias,
  RepositorioClientes,
  RepositorioProductos,
  RepositorioProveedores,
} from "../domain/repositorios";

export interface CasosUsoCatalogos {
  listarProveedores(): Promise<Proveedor[]>;
  directorioProveedores(): Promise<Directorio<Proveedor, UsoProveedor>>;
  crearProveedor(datos: DatosContacto): Promise<Proveedor>;
  actualizarProveedor(id: ID, datos: DatosContacto): Promise<Proveedor>;
  eliminarProveedor(id: ID): Promise<void>;

  listarClientes(): Promise<Cliente[]>;
  directorioClientes(): Promise<Directorio<Cliente, UsoCliente>>;
  crearCliente(datos: DatosContacto): Promise<Cliente>;
  actualizarCliente(id: ID, datos: DatosContacto): Promise<Cliente>;
  eliminarCliente(id: ID): Promise<void>;

  listarProductos(): Promise<Producto[]>;
  directorioProductos(): Promise<Directorio<Producto, UsoProducto>>;
  crearProducto(datos: DatosProducto): Promise<Producto>;
  actualizarProducto(id: ID, datos: DatosProducto): Promise<Producto>;
  eliminarProducto(id: ID): Promise<void>;

  listarCategorias(): Promise<Categoria[]>;
  crearCategoria(datos: DatosCategoria): Promise<Categoria>;
  /** También las del sistema: su clave no cambia, y las pantallas solo miran la clave. */
  renombrarCategoria(id: ID, datos: DatosCategoria): Promise<Categoria>;
  /** Solo las que no son del sistema y ningún producto usa; el backend lo comprueba. */
  eliminarCategoria(id: ID): Promise<void>;
}

export function crearCasosUsoCatalogos(deps: {
  proveedores: RepositorioProveedores;
  clientes: RepositorioClientes;
  productos: RepositorioProductos;
  categorias: RepositorioCategorias;
}): CasosUsoCatalogos {
  const { proveedores, clientes, productos, categorias } = deps;

  return {
    listarProveedores: () => proveedores.listar(),
    directorioProveedores: () => proveedores.directorio(),
    crearProveedor: (datos) => proveedores.crear(datos),
    actualizarProveedor: (id, datos) => proveedores.actualizar(id, datos),
    eliminarProveedor: (id) => proveedores.eliminar(id),

    listarClientes: () => clientes.listar(),
    directorioClientes: () => clientes.directorio(),
    crearCliente: (datos) => clientes.crear(datos),
    actualizarCliente: (id, datos) => clientes.actualizar(id, datos),
    eliminarCliente: (id) => clientes.eliminar(id),

    listarProductos: () => productos.listar(),
    directorioProductos: () => productos.directorio(),
    crearProducto: (datos) => productos.crear(datos),
    actualizarProducto: (id, datos) => productos.actualizar(id, datos),
    eliminarProducto: (id) => productos.eliminar(id),

    listarCategorias: () => categorias.listar(),
    crearCategoria: (datos) => categorias.crear(datos),
    renombrarCategoria: (id, datos) => categorias.renombrar(id, datos),
    eliminarCategoria: (id) => categorias.eliminar(id),

  };
}
