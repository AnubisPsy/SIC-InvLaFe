import { useSesion } from "@invlafe/query";
import { useCallback, useSyncExternalStore } from "react";
import { HUECOS_BARRA_INFERIOR } from "./navegacion";

/**
 * Dónde vive la barra inferior elegida por cada usuario.
 *
 * Hoy es el navegador (por usuario y por dispositivo). Para que siga al
 * usuario en cualquier teléfono basta con otra implementación de esta
 * interfaz contra la API; las pantallas solo usan `useBarraPersonalizada`.
 */
export interface AlmacenBarra {
  leer(usuario: string): readonly string[] | null;
  /** `null` borra la preferencia y vuelve a la barra predeterminada. */
  guardar(usuario: string, destinos: readonly string[] | null): void;
  suscribir(alCambiar: () => void): () => void;
}

const PREFIJO = "invlafe:barra-inferior:";
const VERSION = 1;

function crearAlmacenLocal(): AlmacenBarra {
  const oyentes = new Set<() => void>();
  // `useSyncExternalStore` exige la misma referencia mientras no cambie el
  // valor: se guarda lo último leído por usuario.
  const cache = new Map<string, { crudo: string | null; valor: readonly string[] | null }>();

  const avisar = () => oyentes.forEach((oyente) => oyente());

  return {
    leer(usuario) {
      let crudo: string | null = null;
      try {
        crudo = localStorage.getItem(PREFIJO + usuario);
      } catch {
        return null;
      }
      const previo = cache.get(usuario);
      if (previo && previo.crudo === crudo) return previo.valor;

      const valor = interpretar(crudo);
      cache.set(usuario, { crudo, valor });
      return valor;
    },
    guardar(usuario, destinos) {
      try {
        if (destinos === null) localStorage.removeItem(PREFIJO + usuario);
        else localStorage.setItem(PREFIJO + usuario, JSON.stringify({ v: VERSION, destinos }));
      } catch {
        // Sin almacenamiento la barra vuelve a la predeterminada al recargar.
      }
      avisar();
    },
    suscribir(alCambiar) {
      oyentes.add(alCambiar);
      // Otra pestaña del mismo navegador cambió la barra.
      const alAlmacenar = (evento: StorageEvent) => {
        if (evento.key === null || evento.key.startsWith(PREFIJO)) alCambiar();
      };
      globalThis.addEventListener("storage", alAlmacenar);
      return () => {
        oyentes.delete(alCambiar);
        globalThis.removeEventListener("storage", alAlmacenar);
      };
    },
  };
}

/** Lo guardado viene de fuera: cualquier forma inesperada cuenta como «sin elegir». */
function interpretar(crudo: string | null): readonly string[] | null {
  if (!crudo) return null;
  try {
    const datos: unknown = JSON.parse(crudo);
    if (
      typeof datos === "object" &&
      datos !== null &&
      (datos as { v?: unknown }).v === VERSION &&
      Array.isArray((datos as { destinos?: unknown }).destinos)
    ) {
      const destinos = (datos as { destinos: unknown[] }).destinos.filter(
        (d): d is string => typeof d === "string",
      );
      return destinos.length > 0 ? destinos.slice(0, HUECOS_BARRA_INFERIOR) : null;
    }
  } catch {
    // JSON roto: se ignora.
  }
  return null;
}

export const almacenBarra: AlmacenBarra = crearAlmacenLocal();

export function useBarraPersonalizada(almacen: AlmacenBarra = almacenBarra) {
  const { data: sesion } = useSesion();
  // El id de negocio si lo hay; si no, la identidad de la sesión.
  const usuario = sesion?.usuario?.id != null ? String(sesion.usuario.id) : (sesion?.auth.authUserId ?? null);

  const guardada = useSyncExternalStore(
    almacen.suscribir,
    () => (usuario ? almacen.leer(usuario) : null),
  );

  const guardar = useCallback(
    (destinos: readonly string[]) => usuario && almacen.guardar(usuario, destinos),
    [almacen, usuario],
  );
  const restaurar = useCallback(() => usuario && almacen.guardar(usuario, null), [almacen, usuario]);

  return { guardada, guardar, restaurar };
}
