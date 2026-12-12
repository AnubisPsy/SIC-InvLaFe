import type { ClienteApi } from "../../infrastructure/http/cliente";
import { aNumero } from "../../infrastructure/http/filas";
import type { FechaISO, ID } from "../../shared/tipos";
import { unidadDe, type CantidadDeProducto, type Unidad } from "../../shared/unidades";

/**
 * Lo que está abierto hoy, tal como lo calcula `GET /api/pendientes`.
 *
 * Aquí no se suma ni se agrupa nada: el backend devuelve las secciones ya
 * calculadas y solo las que el rol puede ver. Una sección en `null` es una
 * sección que el rol no ve, no una sección vacía.
 */
export interface DeudaAgrupada {
  id: ID;
  nombre: string;
  saldo: number;
  /** Ventas o facturas con saldo. */
  documentos: number;
  fechaMasAntigua: FechaISO;
  diasMasAntigua: number;
}

export interface SeccionDeudas {
  total: number;
  documentos: number;
  contrapartes: number;
  /** Las de mayor saldo; los totales cuentan todas. */
  filas: DeudaAgrupada[];
}

export interface SeccionExistencia {
  /** Galones en existencia: solo los productos que se miden en galones. */
  total: number;
  /** Productos en otra unidad (el aceite, en cajas), cada uno aparte. */
  otros: CantidadDeProducto[];
  lotes: number;
  porProducto: { productoId: ID; producto: string; unidad: Unidad; disponible: number; lotes: number }[];
  /** Del más antiguo al más nuevo. */
  porLote: {
    loteId: ID;
    fecha: FechaISO;
    numeroFactura: string | null;
    proveedor: string | null;
    producto: string | null;
    unidad: Unidad;
    comprada: number;
    disponible: number;
    porcentajeDisponible: number;
  }[];
}

export interface SeccionNoCuadran {
  lotes: number;
  filas: {
    loteId: ID;
    fecha: FechaISO;
    numeroFactura: string | null;
    proveedor: string | null;
    producto: string | null;
    unidad: Unidad;
    diferencia: number;
  }[];
}

export interface Pendientes {
  hoy: FechaISO;
  porCobrar: SeccionDeudas | null;
  porPagar: SeccionDeudas | null;
  existencia: SeccionExistencia | null;
  noCuadran: SeccionNoCuadran | null;
}

export interface CasosUsoPendientes {
  obtener(): Promise<Pendientes>;
}

type Crudo = Record<string, unknown>;

function aDeudas(s: Crudo | null): SeccionDeudas | null {
  if (!s) return null;
  return {
    total: aNumero(s.total as number),
    documentos: Number(s.documentos),
    contrapartes: Number(s.contrapartes),
    filas: (s.filas as Crudo[]).map((f) => ({
      id: String(f.id),
      nombre: String(f.nombre),
      saldo: aNumero(f.saldo as number),
      documentos: Number(f.documentos),
      fechaMasAntigua: String(f.fecha_mas_antigua),
      diasMasAntigua: Number(f.dias_mas_antigua),
    })),
  };
}

const textoONulo = (v: unknown) => (v == null ? null : String(v));

export function crearCasosUsoPendientes(api: ClienteApi): CasosUsoPendientes {
  return {
    async obtener() {
      const r = await api.solicitar<Crudo>("/api/pendientes", { contexto: "cargar los pendientes" });
      const e = r.existencia as Crudo | null;
      const nc = r.no_cuadran as Crudo | null;

      return {
        hoy: String(r.hoy),
        porCobrar: aDeudas(r.por_cobrar as Crudo | null),
        porPagar: aDeudas(r.por_pagar as Crudo | null),
        existencia: e && {
          total: aNumero(e.total as number),
          otros: ((e.otros as Crudo[] | null) ?? []).map((o) => ({
            producto: String(o.producto),
            unidad: unidadDe(o.unidad),
            cantidad: aNumero(o.disponible as number),
          })),
          lotes: Number(e.lotes),
          porProducto: (e.por_producto as Crudo[]).map((p) => ({
            productoId: String(p.producto_id),
            producto: String(p.producto),
            unidad: unidadDe(p.unidad),
            disponible: aNumero(p.disponible as number),
            lotes: Number(p.lotes),
          })),
          porLote: (e.por_lote as Crudo[]).map((l) => ({
            loteId: String(l.lote_id),
            fecha: String(l.fecha),
            numeroFactura: textoONulo(l.numero_factura),
            proveedor: textoONulo(l.proveedor),
            producto: textoONulo(l.producto),
            unidad: unidadDe(l.unidad),
            comprada: aNumero(l.comprada as number),
            disponible: aNumero(l.disponible as number),
            porcentajeDisponible: Number(l.porcentaje_disponible),
          })),
        },
        noCuadran: nc && {
          lotes: Number(nc.lotes),
          filas: (nc.filas as Crudo[]).map((l) => ({
            loteId: String(l.lote_id),
            fecha: String(l.fecha),
            numeroFactura: textoONulo(l.numero_factura),
            proveedor: textoONulo(l.proveedor),
            producto: textoONulo(l.producto),
            unidad: unidadDe(l.unidad),
            diferencia: aNumero(l.diferencia as number),
          })),
        },
      };
    },
  };
}
