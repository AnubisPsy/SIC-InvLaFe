import { useMediaQuery, type Theme } from "@mui/material";
import { useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

/**
 * El registro abierto vive en la URL (`?id=…`): se puede recargar, copiar el
 * enlace y, en el teléfono, el botón atrás vuelve a la lista.
 */
export function useSeleccionEnUrl(parametro = "id") {
  const [parametros, setParametros] = useSearchParams();
  const navegar = useNavigate();
  const { state } = useLocation();
  const esTelefono = useMediaQuery((tema: Theme) => tema.breakpoints.down("md"));
  const seleccionado = parametros.get(parametro);

  const seleccionar = useCallback(
    (id: string | number) => {
      // En el teléfono abrir un registro es ir a otra vista, así que entra en
      // el historial y atrás vuelve a la lista. En escritorio cambiar de
      // registro no debe llenar el historial.
      const empujar = esTelefono && seleccionado === null;
      setParametros(
        (actuales) => {
          const siguientes = new URLSearchParams(actuales);
          siguientes.set(parametro, String(id));
          return siguientes;
        },
        empujar ? { state: { desdeLista: true } satisfies EstadoSeleccion } : { replace: true, state },
      );
    },
    [esTelefono, parametro, seleccionado, setParametros, state],
  );

  const cerrar = useCallback(() => {
    // Si el detalle se abrió desde la lista, volver es deshacer ese paso; si
    // se entró por un enlace directo, se quita el parámetro sin salir.
    if ((state as EstadoSeleccion | null)?.desdeLista) {
      navegar(-1);
      return;
    }
    setParametros(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        siguientes.delete(parametro);
        return siguientes;
      },
      { replace: true },
    );
  }, [navegar, parametro, setParametros, state]);

  return { seleccionado, seleccionar, cerrar };
}

interface EstadoSeleccion {
  desdeLista?: boolean;
}
