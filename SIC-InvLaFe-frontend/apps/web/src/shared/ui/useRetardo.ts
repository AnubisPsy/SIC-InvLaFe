import { useEffect, useRef, useState } from "react";

/** Lo que tarda en aparecer un indicador de carga. */
export const RETRASO_CARGA_MS = 300;
/** Lo mínimo que se queda a la vista una vez que apareció. */
export const MINIMO_CARGA_MS = 400;

/**
 * Decide si se muestra un indicador de carga.
 *
 * Una respuesta rápida no debe dejar ver nada: un esqueleto que aparece y
 * desaparece en 80 ms se percibe como un parpadeo, no como una carga. Por eso
 * solo aparece si la espera pasa de `retraso`, y entonces se queda al menos
 * `minimo`, para que no destelle si la respuesta llega justo después.
 */
export function useRetardo(
  activo: boolean,
  { retraso = RETRASO_CARGA_MS, minimo = MINIMO_CARGA_MS } = {},
): boolean {
  const [visible, setVisible] = useState(false);
  const desde = useRef(0);

  useEffect(() => {
    if (activo) {
      if (visible) return;
      const temporizador = setTimeout(() => {
        desde.current = Date.now();
        setVisible(true);
      }, retraso);
      return () => clearTimeout(temporizador);
    }

    if (!visible) return;
    const restante = minimo - (Date.now() - desde.current);
    if (restante <= 0) {
      setVisible(false);
      return;
    }
    const temporizador = setTimeout(() => setVisible(false), restante);
    return () => clearTimeout(temporizador);
  }, [activo, visible, retraso, minimo]);

  return visible;
}
