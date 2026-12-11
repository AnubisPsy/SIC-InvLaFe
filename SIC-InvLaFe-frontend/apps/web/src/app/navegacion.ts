import { MODULOS, type ClaveModulo } from "@invlafe/core";
import {
  Building2,
  Droplet,
  FileText,
  Fuel,
  HandCoins,
  ClipboardList,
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

/** Inicio no es un módulo con permiso, pero también puede ir en la barra. */
export const CLAVE_INICIO = "inicio";
export type ClaveDestino = ClaveModulo | typeof CLAVE_INICIO;

/** Lo que se puede poner en la barra inferior: Inicio o un módulo. */
export interface DestinoBarra {
  clave: ClaveDestino;
  etiqueta: string;
  etiquetaCorta?: string;
  ruta: string;
  icono: LucideIcon;
  /** Inicio solo está activo en `/`, no en cualquier ruta que empiece por `/`. */
  exacta?: boolean;
}

/** Cuántos accesos caben en la barra, sin contar «Más». */
export const HUECOS_BARRA_INFERIOR = 4;

export const BARRA_PREDETERMINADA: readonly ClaveDestino[] = [
  CLAVE_INICIO,
  MODULOS.CONTROL_CARGA,
  MODULOS.COBRO_CLIENTES,
  MODULOS.PAGO_PROVEEDOR,
];

/** Inicio seguido de los módulos que el rol puede ver, en el orden del menú. */
export function destinosDisponibles(visibles: readonly EntradaNavegacion[]): DestinoBarra[] {
  return [
    { clave: CLAVE_INICIO, etiqueta: RUTA_INICIO.etiqueta, ruta: RUTA_INICIO.ruta, icono: RUTA_INICIO.icono, exacta: true },
    ...visibles.map((entrada) => ({
      clave: entrada.modulo,
      etiqueta: entrada.etiqueta,
      etiquetaCorta: entrada.etiquetaCorta,
      ruta: entrada.ruta,
      icono: entrada.icono,
    })),
  ];
}

/**
 * La barra que se ve: lo que eligió el usuario (o la predeterminada) menos lo
 * que su rol ya no puede ver.
 *
 * Cada hueco que deja un permiso perdido se rellena con la predeterminada y,
 * si no alcanza, con el siguiente del menú. Lo guardado no se toca: si el
 * permiso vuelve, el módulo regresa a su sitio. Una barra guardada con menos
 * de cuatro accesos se respeta tal cual.
 */
export function resolverBarra(
  guardada: readonly string[] | null,
  disponibles: readonly DestinoBarra[],
): DestinoBarra[] {
  const elegida = (guardada ?? BARRA_PREDETERMINADA).slice(0, HUECOS_BARRA_INFERIOR);
  const porClave = new Map(disponibles.map((destino) => [destino.clave as string, destino]));

  const fijas: DestinoBarra[] = [];
  for (const clave of elegida) {
    const destino = porClave.get(clave);
    if (destino && !fijas.includes(destino)) fijas.push(destino);
  }

  const huecos = new Set(elegida).size - fijas.length;
  const relleno = [
    ...BARRA_PREDETERMINADA.map((clave) => porClave.get(clave)).filter((d): d is DestinoBarra => d !== undefined),
    ...disponibles,
  ].filter((destino, i, lista) => !fijas.includes(destino) && lista.indexOf(destino) === i);

  return [...fijas, ...relleno.slice(0, Math.max(0, huecos))];
}

/** Agrupa en el orden de `GRUPOS`, omitiendo los grupos que quedan vacíos. */
export function agruparPorGrupo(entradas: readonly EntradaNavegacion[]) {
  return GRUPOS.map((grupo) => ({
    ...grupo,
    entradas: entradas.filter((entrada) => entrada.grupo === grupo.clave),
  })).filter((grupo) => grupo.entradas.length > 0);
}

/**
 * La pantalla de entrada, «Pendientes». No está protegida por módulo: la ve
 * cualquier sesión, y el backend decide qué secciones incluye para cada rol.
 * Su clave en la barra inferior sigue siendo `inicio`, para no invalidar las
 * barras ya personalizadas.
 */
export const RUTA_INICIO = {
  etiqueta: "Pendientes",
  ruta: "/",
  icono: ClipboardList,
} as const;

export function entradaDeModulo(modulo: ClaveModulo): EntradaNavegacion | undefined {
  return NAVEGACION.find((entrada) => entrada.modulo === modulo);
}
