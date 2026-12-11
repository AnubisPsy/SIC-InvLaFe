import { esErrorApp } from "@invlafe/core";
import {
  useCerrarSesion,
  useComprobarEnlace,
  useRestablecerContrasena,
  useSesion,
} from "@invlafe/query";
import { Box, Stack } from "@mui/material";
import { ArrowLeft, CircleCheck, KeyRound, LogIn, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { LayoutAuth } from "../../../layout/LayoutAuth";
import { Alerta, Boton, Campo, Cargador, MensajeError } from "../../../shared/ui";
import { EnlaceAuth } from "../componentes/EnlaceAuth";
import { EntradaContrasena } from "../componentes/EntradaContrasena";
import { erroresDeCampo } from "../utiles/errores";
import { limpiarActividad } from "../utiles/inactividad";

/**
 * Llave en `sessionStorage` donde queda el token tras quitarlo de la
 * dirección, para que recargar la página no lo pierda. Solo vive en esta
 * pestaña y se borra al terminar.
 */
const CLAVE_TOKEN = "invlafe:token-restablecer";

/**
 * El token llega en la consulta: `/restablecer-contrasena?token=…`. También se
 * acepta en el fragmento (`#token=…`), el formato de los primeros enlaces.
 */
function leerToken(): string | null {
  const enDireccion = (
    new URLSearchParams(window.location.search).get("token") ??
    new URLSearchParams(window.location.hash.slice(1)).get("token")
  )?.trim();
  if (enDireccion) {
    sessionStorage.setItem(CLAVE_TOKEN, enDireccion);
    return enDireccion;
  }
  return sessionStorage.getItem(CLAVE_TOKEN);
}

/**
 * Elige la contraseña nueva desde el enlace del correo.
 *
 * Comprueba el enlace al abrir, para no dejar escribir una contraseña que luego
 * se rechace por un enlace vencido.
 */
export function RestablecerContrasena() {
  const [token] = useState(leerToken);
  const [contrasena, setContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [listo, setListo] = useState(false);
  const navegar = useNavigate();
  const titulo = useRef<HTMLDivElement>(null);

  const enlace = useComprobarEnlace(token);
  const restablecer = useRestablecerContrasena();
  const { data: sesion } = useSesion();
  const cerrarSesion = useCerrarSesion();

  /**
   * Si en este navegador había una sesión abierta (quizá de otra persona), se
   * cierra antes de ir al login: si no, el login la vería y entraría con ella.
   */
  function irAIniciarSesion() {
    const ir = () => navegar("/iniciar-sesion", { replace: true });
    if (sesion) {
      limpiarActividad();
      cerrarSesion.mutate(undefined, { onSettled: ir });
    } else ir();
  }

  // Quita el token de la barra de direcciones: así no queda en el historial
  // ni se copia por error al compartir la dirección.
  useEffect(() => {
    if (window.location.search || window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (listo) titulo.current?.focus();
  }, [listo]);

  const campos = erroresDeCampo(restablecer.error);
  const errorGeneral =
    restablecer.error && Object.keys(campos).length === 0
      ? <MensajeError error={restablecer.error} />
      : null;

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!token) return;
    restablecer.mutate(
      { token, nueva: contrasena, confirmacion },
      {
        onSuccess: () => {
          sessionStorage.removeItem(CLAVE_TOKEN);
          setListo(true);
        },
      },
    );
  }

  const pedirOtro = (
    <Boton
      anchoCompleto
      variante="contorno"
      iconoInicio={<RotateCw size={16} aria-hidden />}
      onClick={() => navegar("/recuperar-contrasena")}
    >
      Pedir un enlace nuevo
    </Boton>
  );
  const volver = (
    <Box sx={{ textAlign: "center" }}>
      <EnlaceAuth a="/iniciar-sesion" icono={<ArrowLeft size={16} aria-hidden />}>
        Volver a iniciar sesión
      </EnlaceAuth>
    </Box>
  );

  if (listo) {
    return (
      <LayoutAuth
        titulo="Contraseña actualizada"
        descripcion="Ya puedes entrar con tu contraseña nueva."
      >
        <Stack spacing={2.5}>
          <Box ref={titulo} tabIndex={-1} sx={{ outline: "none" }}>
            <Alerta tipo="exito">
              <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                <CircleCheck size={16} aria-hidden />
                El enlace ya no sirve: si lo necesitas otra vez, pide uno nuevo.
              </Stack>
            </Alerta>
          </Box>
          <Boton
            anchoCompleto
            cargando={cerrarSesion.isPending}
            iconoInicio={<LogIn size={16} aria-hidden />}
            onClick={irAIniciarSesion}
          >
            Ir a iniciar sesión
          </Boton>
        </Stack>
      </LayoutAuth>
    );
  }

  // Un enlace vencido o falso llega como error de validación; cualquier otro
  // fallo (servidor sin respuesta, por ejemplo) no dice nada del enlace.
  if (enlace.isError && !(esErrorApp(enlace.error) && enlace.error.codigo === "VALIDACION")) {
    return (
      <LayoutAuth
        titulo="No se pudo comprobar el enlace"
        descripcion="El enlace puede seguir sirviendo: inténtalo otra vez en un momento."
      >
        <Stack spacing={2.5}>
          <Alerta tipo="error"><MensajeError error={enlace.error} /></Alerta>
          <Boton
            anchoCompleto
            cargando={enlace.isFetching}
            iconoInicio={<RotateCw size={16} aria-hidden />}
            onClick={() => void enlace.refetch()}
          >
            Intentar otra vez
          </Boton>
          {volver}
        </Stack>
      </LayoutAuth>
    );
  }

  if (!token || enlace.isError) {
    return (
      <LayoutAuth
        titulo="Este enlace ya no sirve"
        descripcion="Los enlaces vencen a los 30 minutos y se usan una sola vez. Pide uno nuevo para elegir tu contraseña."
      >
        <Stack spacing={2.5}>
          {pedirOtro}
          {volver}
        </Stack>
      </LayoutAuth>
    );
  }

  if (enlace.isPending) {
    return (
      <LayoutAuth titulo="Elige tu contraseña nueva" descripcion="Comprobando el enlace…">
        <Cargador etiqueta="Comprobando el enlace…" />
      </LayoutAuth>
    );
  }

  const nombre = enlace.data.nombre.split(" ")[0] || enlace.data.nombre;

  return (
    <LayoutAuth
      titulo="Elige tu contraseña nueva"
      descripcion={`Hola, ${nombre}. Escribe la contraseña con la que vas a entrar desde ahora.`}
    >
      <Stack component="form" onSubmit={enviar} spacing={2.5} noValidate>
        {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}

        <Campo
          etiqueta="Contraseña nueva"
          requerido
          error={campos.contrasena}
          ayuda="Mínimo 8 caracteres."
        >
          {(props) => (
            <EntradaContrasena
              {...props}
              autoComplete="new-password"
              autoFocus
              value={contrasena}
              error={Boolean(campos.contrasena)}
              onChange={(evento) => setContrasena(evento.target.value)}
            />
          )}
        </Campo>

        <Campo etiqueta="Repite la contraseña" requerido error={campos.confirmacion}>
          {(props) => (
            <EntradaContrasena
              {...props}
              autoComplete="new-password"
              value={confirmacion}
              error={Boolean(campos.confirmacion)}
              onChange={(evento) => setConfirmacion(evento.target.value)}
            />
          )}
        </Campo>

        <Boton
          type="submit"
          anchoCompleto
          cargando={restablecer.isPending}
          iconoInicio={<KeyRound size={16} aria-hidden />}
        >
          Guardar contraseña
        </Boton>

        {volver}
      </Stack>
    </LayoutAuth>
  );
}
