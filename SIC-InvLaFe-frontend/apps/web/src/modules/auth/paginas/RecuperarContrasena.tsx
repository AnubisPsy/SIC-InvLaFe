import { mensajeDeError } from "@invlafe/core";
import { useSolicitarRecuperacion } from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { ArrowLeft, MailCheck, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router";
import { LayoutAuth } from "../../../layout/LayoutAuth";
import { Alerta, Boton, Campo, Entrada } from "../../../shared/ui";
import { EnlaceAuth } from "../componentes/EnlaceAuth";
import { erroresDeCampo } from "../utiles/errores";

/**
 * Pide el enlace de recuperación por correo.
 *
 * La confirmación dice lo mismo exista o no la cuenta: es lo que hace el
 * backend, y la pantalla no debe insinuar otra cosa.
 */
export function RecuperarContrasena() {
  const ubicacion = useLocation();
  const [identificador, setIdentificador] = useState(
    () => (ubicacion.state as { identificador?: string } | null)?.identificador ?? "",
  );
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const solicitar = useSolicitarRecuperacion();
  const tituloConfirmacion = useRef<HTMLHeadingElement>(null);

  const campos = erroresDeCampo(solicitar.error);
  const errorGeneral =
    solicitar.error && Object.keys(campos).length === 0 ? mensajeDeError(solicitar.error) : null;

  // Al cambiar a la confirmación, el foco va a su título para que el lector de
  // pantalla la anuncie; si no, se quedaría en un botón que ya no existe.
  useEffect(() => {
    if (enviadoA) tituloConfirmacion.current?.focus();
  }, [enviadoA]);

  function enviar(evento?: FormEvent) {
    evento?.preventDefault();
    solicitar.mutate(identificador, {
      onSuccess: () => setEnviadoA(identificador.trim()),
    });
  }

  const volver = (
    <EnlaceAuth a="/iniciar-sesion" icono={<ArrowLeft size={16} aria-hidden />}>
      Volver a iniciar sesión
    </EnlaceAuth>
  );

  if (enviadoA) {
    return (
      <LayoutAuth
        titulo="Revisa tu correo"
        descripcion="Si los datos corresponden a una cuenta activa, te enviamos un enlace para elegir una contraseña nueva."
      >
        <Stack spacing={3}>
          <Stack
            direction="row"
            sx={{
              gap: 1.5,
              alignItems: "flex-start",
              p: 2,
              borderRadius: "8px",
              border: 1,
              borderColor: "divider",
              bgcolor: "action.hover",
            }}
          >
            <Box sx={{ color: "primary.main", display: "inline-flex", mt: "2px" }}>
              <MailCheck size={20} aria-hidden />
            </Box>
            <Box>
              <Typography
                ref={tituloConfirmacion}
                tabIndex={-1}
                component="h2"
                sx={{ fontSize: 15, fontWeight: 600, outline: "none" }}
              >
                Enlace pedido para «{enviadoA}»
              </Typography>
              <Typography sx={{ mt: 0.5, fontSize: 14, lineHeight: 1.55, color: "text.secondary" }}>
                Llega al correo registrado en la cuenta. Vence en 30 minutos y
                sirve una sola vez. Si no lo ves, revisa la carpeta de spam.
              </Typography>
            </Box>
          </Stack>

          <Stack spacing={1}>
            <Boton
              variante="contorno"
              anchoCompleto
              cargando={solicitar.isPending}
              iconoInicio={<Send size={16} aria-hidden />}
              onClick={() => enviar()}
            >
              Enviar otra vez
            </Boton>
            {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          </Stack>

          <Box sx={{ textAlign: "center" }}>{volver}</Box>
        </Stack>
      </LayoutAuth>
    );
  }

  return (
    <LayoutAuth
      titulo="Recupera tu contraseña"
      descripcion="Escribe tu usuario o tu correo y te enviaremos un enlace para elegir una contraseña nueva."
    >
      <Stack component="form" onSubmit={enviar} spacing={2.5} noValidate>
        {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}

        <Campo etiqueta="Usuario o correo" requerido error={campos.identificador}>
          {(props) => (
            <Entrada
              {...props}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus={!identificador}
              placeholder="tuusuario o tucorreo@ejemplo.com"
              value={identificador}
              error={Boolean(campos.identificador)}
              onChange={(evento) => setIdentificador(evento.target.value)}
            />
          )}
        </Campo>

        <Boton
          type="submit"
          anchoCompleto
          cargando={solicitar.isPending}
          iconoInicio={<Send size={16} aria-hidden />}
        >
          Enviarme el enlace
        </Boton>

        <Box sx={{ textAlign: "center" }}>{volver}</Box>
      </Stack>
    </LayoutAuth>
  );
}
