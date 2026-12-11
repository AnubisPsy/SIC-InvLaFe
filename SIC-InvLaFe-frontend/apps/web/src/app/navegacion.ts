import { MODULOS, type ClaveModulo } from "@invlafe/core";
import {
  Building2,
  Droplet,
  FileText,
  Fuel,
  HandCoins,
  LayoutDashboard,
  Package,
  Scale,
  ShieldCheck,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

/**
 * Mapa único entre módulo de negocio, ruta, icono y grupo del menú.
 *
 * El menú lateral, la barra inferior del teléfono, el enrutador y el panel de
 * inicio leen todos de aquí, así que añadir un módulo es tocar un solo archivo.
 */
export type ClaveGrupo = "operacion" | "control" | "ventas" | "catalogos" | "administracion";

export interface EntradaNavegacion {
  modulo: ClaveModulo;
  etiqueta: string;
  /** Para la barra inferior del teléfono, donde cada botón mide ~70 px. */
  etiquetaCorta?: string;
  ruta: string;
  icono: LucideIcon;
  descripcion: string;
  grupo: ClaveGrupo;
}

/** Los grupos ordenan el menú por tipo de trabajo, no por tabla de la base. */
export const GRUPOS: readonly { clave: ClaveGrupo; etiqueta: string }[] = [
  { clave: "operacion", etiqueta: "Operación" },
  { clave: "control", etiqueta: "Control" },
  { clave: "ventas", etiqueta: "Ventas" },
  { clave: "catalogos", etiqueta: "Catálogos" },
  { clave: "administracion", etiqueta: "Administración" },
] as const;

export const NAVEGACION: readonly EntradaNavegacion[] = [
  {
    modulo: MODULOS.CONTROL_CARGA,
    etiqueta: "Despachos",
    ruta: "/control-carga",
    icono: Fuel,
    descripcion: "Registro de ventas y despacho desde cada lote.",
    grupo: "operacion",
  },
  {
    modulo: MODULOS.COBRO_CLIENTES,
    etiqueta: "Cobros",
    ruta: "/cobros",
    icono: HandCoins,
    descripcion: "Saldos por cliente y registro de abonos.",
    grupo: "operacion",
  },
  {
    modulo: MODULOS.PAGO_PROVEEDOR,
    etiqueta: "Compras",
    ruta: "/pagos-proveedor",
    icono: Truck,
    descripcion: "Lotes de compra, facturas y abonos al proveedor.",
    grupo: "operacion",
  },
  {
    modulo: MODULOS.CUADRE_GALONES,
    etiqueta: "Cuadre de galones",
    etiquetaCorta: "Cuadre",
    ruta: "/cuadre",
    icono: Scale,
    descripcion: "Trazabilidad de entradas y salidas por lote.",
    grupo: "control",
  },
  {
    modulo: MODULOS.CONTROL_ACEITE,
    etiqueta: "Control de aceite",
    etiquetaCorta: "Aceite",
    ruta: "/control-aceite",
    icono: Droplet,
    descripcion: "Lotes, saldos y abonos del producto aceite.",
    grupo: "control",
  },
  {
    modulo: MODULOS.COTIZACIONES,
    etiqueta: "Cotizaciones",
    ruta: "/cotizaciones",
    icono: FileText,
    descripcion: "Cotizaciones a clientes y conversión en venta.",
    grupo: "ventas",
  },
  {
    modulo: MODULOS.CLIENTES,
    etiqueta: "Clientes",
    ruta: "/clientes",
    icono: Users,
    descripcion: "Directorio de clientes para ventas, cobros y cotizaciones.",
    grupo: "catalogos",
  },
  {
    modulo: MODULOS.PROVEEDORES,
    etiqueta: "Proveedores",
    ruta: "/proveedores",
    icono: Building2,
    descripcion: "Directorio de proveedores para lotes de compra y pagos.",
    grupo: "catalogos",
  },
  {
    modulo: MODULOS.PRODUCTOS,
    etiqueta: "Productos",
    ruta: "/productos",
    icono: Package,
    descripcion: "Catálogo de productos para compras, ventas y cotizaciones.",
    grupo: "catalogos",
  },
  {
    modulo: MODULOS.USUARIOS_ROLES,
    etiqueta: "Usuarios y roles",
    etiquetaCorta: "Usuarios",
    ruta: "/usuarios",
    icono: ShieldCheck,
    descripcion: "Altas de usuarios, roles y permisos por módulo.",
    grupo: "administracion",
  },
] as const;

/**
 * Lo que más se usa en el día, en el orden en que va en la barra inferior del
 * teléfono. Si el rol no ve alguno, el hueco lo ocupa el siguiente del menú.
 */
const PRIORIDAD_BARRA_INFERIOR: readonly ClaveModulo[] = [
  MODULOS.CONTROL_CARGA,
  MODULOS.COBRO_CLIENTES,
  MODULOS.PAGO_PROVEEDOR,
];

/** Inicio + 4 caben en la barra; con más, el cuarto botón pasa a ser «Más». */
const HUECOS_BARRA_INFERIOR = 4;

export function repartirBarraInferior(visibles: readonly EntradaNavegacion[]): {
  fijas: EntradaNavegacion[];
  resto: EntradaNavegacion[];
} {
  if (visibles.length <= HUECOS_BARRA_INFERIOR) return { fijas: [...visibles], resto: [] };

  const prioritarias = PRIORIDAD_BARRA_INFERIOR.map((modulo) =>
    visibles.find((entrada) => entrada.modulo === modulo),
  ).filter((entrada): entrada is EntradaNavegacion => entrada !== undefined);
  const relleno = visibles.filter((entrada) => !prioritarias.includes(entrada));
  const fijas = [...prioritarias, ...relleno].slice(0, HUECOS_BARRA_INFERIOR - 1);

  return { fijas, resto: visibles.filter((entrada) => !fijas.includes(entrada)) };
}

/** Agrupa en el orden de `GRUPOS`, omitiendo los grupos que quedan vacíos. */
export function agruparPorGrupo(entradas: readonly EntradaNavegacion[]) {
  return GRUPOS.map((grupo) => ({
    ...grupo,
    entradas: entradas.filter((entrada) => entrada.grupo === grupo.clave),
  })).filter((grupo) => grupo.entradas.length > 0);
}

/** El panel de inicio no está protegido por módulo: lo ve cualquier sesión. */
export const RUTA_INICIO = {
  etiqueta: "Inicio",
  ruta: "/",
  icono: LayoutDashboard,
} as const;

export function entradaDeModulo(modulo: ClaveModulo): EntradaNavegacion | undefined {
  return NAVEGACION.find((entrada) => entrada.modulo === modulo);
}
