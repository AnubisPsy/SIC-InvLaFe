import type { ReactNode } from "react";
import { Boton } from "./Boton";
import { Modal } from "./Modal";

/**
 * Confirmación de una acción que no se deshace (anular, eliminar).
 *
 * Todo pasa dentro del diálogo: el botón muestra que se está guardando, el
 * diálogo no se puede cerrar a medias y, si el servidor lo rechaza, el motivo
 * aparece aquí con el foco puesto en él, no en la página de detrás.
 */
export function ModalConfirmacion({
  abierto,
  alCerrar,
  alConfirmar,
  titulo,
  children,
  textoConfirmar,
  guardando,
  error,
  tituloError,
  peligro = true,
}: {
  abierto: boolean;
  alCerrar: () => void;
  alConfirmar: () => void;
  titulo: string;
  /** Qué va a pasar exactamente, con los datos del registro afectado. */
  children: ReactNode;
  /** El verbo de la acción, nunca un «Aceptar» genérico. */
  textoConfirmar: string;
  guardando: boolean;
  error?: unknown;
  /** «No se pudo anular la venta»: encabeza el motivo si el servidor lo rechaza. */
  tituloError: string;
  peligro?: boolean;
}) {
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={titulo}
      ancho="sm"
      ocupado={guardando}
      error={error}
      tituloError={tituloError}
      acciones={
        <>
          <Boton variante="contorno" onClick={alCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton variante={peligro ? "peligro" : "primario"} cargando={guardando} onClick={alConfirmar}>
            {textoConfirmar}
          </Boton>
        </>
      }
    >
      {children}
    </Modal>
  );
}
