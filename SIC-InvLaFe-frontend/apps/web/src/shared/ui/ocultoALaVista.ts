/**
 * Oculto a la vista pero leído por el lector de pantalla.
 *
 * Las medidas van como texto a propósito: en `sx`, `width: 1` significa 100 %,
 * y un elemento invisible de ese tamaño añade una pantalla en blanco al final
 * de la página.
 */
export const OCULTO_A_LA_VISTA = {
  position: "absolute",
  width: "1px",
  height: "1px",
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;
