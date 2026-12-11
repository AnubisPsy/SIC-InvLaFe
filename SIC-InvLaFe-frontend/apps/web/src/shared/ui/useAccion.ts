import { mensajeDeError } from "@invlafe/core";
import type { UseMutationResult } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { useAvisos } from "./Avisos";

export interface OpcionesAccion<TDatos> {
  /** Aviso breve al terminar bien, p. ej. «Venta anulada». */
  exito?: string | ((datos: TDatos) => string);
  /**
   * `true` cuando no hay un diálogo ni un formulario abierto donde mostrar el
   * error (un interruptor en una fila, un guardado desde la página): entonces
   * va a un aviso que se queda hasta cerrarlo. Dentro de un diálogo, el error
   * lo pinta el propio diálogo con `error={accion.error}`.
   */
  errorEnAviso?: boolean;
}

/**
 * Envuelve una mutación con lo que toda acción necesita.
 *
 * - No se puede enviar dos veces: un doble clic, o un Enter mientras el
 *   primer envío sigue en curso, se ignora (con una referencia, no con el
 *   estado, que llega un render tarde).
 * - Al terminar bien, avisa y llama a `alExito` (cerrar el diálogo, limpiar el
 *   formulario): lo escrito solo se borra si se guardó.
 * - Al fallar, el error queda en `error` para el diálogo, o en un aviso.
 */
export function useAccion<TDatos, TVariables>(
  mutacion: UseMutationResult<TDatos, unknown, TVariables, unknown>,
  { exito, errorEnAviso = false }: OpcionesAccion<TDatos> = {},
) {
  const avisos = useAvisos();
  const enCurso = useRef(false);
  // TanStack avisa de `isPending` un tick después; este estado se enciende en
  // el mismo clic, para que el botón y el diálogo se bloqueen de inmediato.
  const [enviando, setEnviando] = useState(false);
  const { mutate } = mutacion;

  const ejecutar = useCallback(
    (
      variables: TVariables,
      {
        alExito,
        exito: exitoDeEstaVez = exito,
      }: {
        alExito?: (datos: TDatos) => void;
        /** Mensaje de éxito para esta llamada, si depende de lo enviado. */
        exito?: OpcionesAccion<TDatos>["exito"];
      } = {},
    ) => {
      if (enCurso.current) return;
      enCurso.current = true;
      setEnviando(true);
      mutate(variables, {
        onSuccess: (datos) => {
          if (exitoDeEstaVez) {
            avisos.exito(typeof exitoDeEstaVez === "function" ? exitoDeEstaVez(datos) : exitoDeEstaVez);
          }
          alExito?.(datos);
        },
        onError: (error) => {
          if (errorEnAviso) avisos.error(mensajeDeError(error));
        },
        onSettled: () => {
          enCurso.current = false;
          setEnviando(false);
        },
      });
    },
    [mutate, avisos, exito, errorEnAviso],
  );

  return {
    ejecutar,
    guardando: enviando || mutacion.isPending,
    error: mutacion.error,
    /** Borra el error, p. ej. al cerrar el diálogo, para no verlo al reabrirlo. */
    reiniciar: mutacion.reset,
  };
}
