/**
 * Altura de los controles: 40 px en escritorio, 44 px en el teléfono para que
 * se puedan tocar con el dedo sin acertar al de al lado.
 */
export const ALTURA_CONTROL = { xs: 44, sm: 40 } as const;

/** Alto del encabezado fijo de la app; lo pegajoso se coloca justo debajo. */
export const ALTURA_ENCABEZADO = 60;

/** Alto mínimo de una fila de `ElementoLista`; su esqueleto mide lo mismo. */
export const ALTO_ELEMENTO_LISTA = { xs: 64, md: 60 } as const;
