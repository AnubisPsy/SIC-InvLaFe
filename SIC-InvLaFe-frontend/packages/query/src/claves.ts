import type {
  FiltroCompras,
  FiltroCotizaciones,
  FiltroCuadre,
  FiltroLotes,
  FiltroVentas,
  ID,
} from "@invlafe/core";

/**
 * Fábrica de claves de caché.
 *
 * Están jerarquizadas a propósito: invalidar `["compras"]` alcanza a lotes,
 * detalles y abonos de una vez, que es justo lo que hace falta después de
 * registrar una venta.
 */
export const claves = {
  sesion: ["sesion"] as const,

  catalogos: {
    todo: ["catalogos"] as const,
    proveedores: ["catalogos", "proveedores"] as const,
    clientes: ["catalogos", "clientes"] as const,
    productos: ["catalogos", "productos"] as const,
    /**
     * Bajo la clave de su catálogo: crear, editar o borrar un registro también
     * lo invalida. Lo que cambia por ventas o compras se refresca al volver a
     * la pantalla (`staleTime: 0`).
     */
    directorioProveedores: ["catalogos", "proveedores", "directorio"] as const,
    directorioClientes: ["catalogos", "clientes", "directorio"] as const,
    directorioProductos: ["catalogos", "productos", "directorio"] as const,
    categorias: ["catalogos", "categorias"] as const,
  },

  compras: {
    todo: ["compras"] as const,
    lista: (filtro?: FiltroCompras) => ["compras", "lista", filtro ?? {}] as const,
    resumen: (filtro?: FiltroCompras) => ["compras", "resumen", filtro ?? {}] as const,
    compra: (id: ID) => ["compras", "compra", id] as const,
    lotes: (filtro?: FiltroLotes) => ["compras", "lotes", filtro ?? {}] as const,
    disponibles: (filtro?: FiltroLotes) =>
      ["compras", "lotes-disponibles", filtro ?? {}] as const,
    lote: (id: ID) => ["compras", "lote", id] as const,
    abonos: (compraId: ID) => ["compras", "abonos", compraId] as const,
    movimientos: (filtro?: FiltroCompras) =>
      ["compras", "movimientos", filtro ?? {}] as const,
  },

  ventas: {
    todo: ["ventas"] as const,
    lista: (filtro?: FiltroVentas) => ["ventas", "lista", filtro ?? {}] as const,
    resumen: (filtro?: FiltroVentas) => ["ventas", "resumen", filtro ?? {}] as const,
    venta: (id: ID) => ["ventas", "venta", id] as const,
    /** Bajo «ventas»: registrar o anular una venta refresca el lote abierto en el cuadre. */
    deLote: (loteCompraId: ID) => ["ventas", "lote", loteCompraId] as const,
    abonos: (ventaId: ID) => ["ventas", "abonos", ventaId] as const,
    cobrosPorCliente: (filtro?: FiltroVentas) =>
      ["ventas", "cobros-por-cliente", filtro ?? {}] as const,
    movimientos: (filtro?: FiltroVentas) =>
      ["ventas", "movimientos", filtro ?? {}] as const,
  },

  pendientes: ["pendientes"] as const,
  inventario: {
    todo: ["inventario"] as const,
    cuadre: (filtro?: FiltroCuadre) => ["inventario", "cuadre", filtro ?? {}] as const,

  },

  cotizaciones: {
    todo: ["cotizaciones"] as const,
    lista: (filtro?: FiltroCotizaciones) =>
      ["cotizaciones", "lista", filtro ?? {}] as const,
    resumen: (filtro?: FiltroCotizaciones) => ["cotizaciones", "resumen", filtro ?? {}] as const,
    cotizacion: (id: ID) => ["cotizaciones", "cotizacion", id] as const,
  },

  acceso: {
    todo: ["acceso"] as const,
    usuarios: ["acceso", "usuarios"] as const,
    roles: ["acceso", "roles"] as const,
    directorioUsuarios: ["acceso", "usuarios", "directorio"] as const,
    directorioRoles: ["acceso", "roles", "directorio"] as const,
    modulos: ["acceso", "modulos"] as const,
    matrizPermisos: (rolId: ID) => ["acceso", "matriz-permisos", rolId] as const,
  },
} as const;
