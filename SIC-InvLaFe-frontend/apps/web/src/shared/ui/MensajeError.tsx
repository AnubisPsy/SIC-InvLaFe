import { mensajeDeError, referenciaDeError } from "@invlafe/core";
import { Box } from "@mui/material";

/**
 * El texto de un error para la persona, con la referencia al final y en
 * segundo plano («Código: A7F3C2») cuando el backend la dio.
 *
 * Es la única forma de pintar un error en la web: el texto sale del traductor
 * del core (`mensajeDeError`), nunca del `message` de una excepción.
 */
export function MensajeError({ error }: { error: unknown }) {
  const referencia = referenciaDeError(error);
  return (
    <>
      {mensajeDeError(error)}
      {referencia && (
        <>
          {" "}
          <Box
            component="span"
            sx={{ whiteSpace: "nowrap", fontSize: "0.92em", opacity: 0.75, fontVariantNumeric: "tabular-nums" }}
          >
            Código: {referencia}
          </Box>
        </>
      )}
    </>
  );
}
