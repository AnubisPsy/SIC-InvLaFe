import { CONFIG_SESION, mensajeDeError, type ErrorValidacion } from "@invlafe/core";
import { useIniciarSesion } from "@invlafe/query";
import { Stack } from "@mui/material";
import { LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { LayoutAuth } from "../../../layout/LayoutAuth";
import { Alerta, Boton, Campo, Entrada } from "../../../shared/ui";
import { EnlaceAuth } from "../componentes/EnlaceAuth";
import { EntradaContrasena } from "../componentes/EntradaContrasena";
import { erroresDeCampo } from "../utiles/errores";
import { consumirSesionExpirada } from "../utiles/inactividad";

interface EstadoUbicacion {
  desde?: { pathname: string };
}

export function IniciarSesion() {
  const [identificador, setIdentificador] = useState("");
  const [contrasena, setContrasena] = useState("");
  /*
    Se consume en el inicializador, una sola vez: si se leyera en cada render,
    el aviso desaparecería al primer teclazo o reaparecería al recargar.
  */
  const [expiroPorInactividad] = useState(consumirSesionExpirada);

  const iniciarSesion = useIniciarSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();

  const campos = erroresDeCampo(iniciarSesion.error as ErrorValidacion | null);
  // Un fallo de credenciales no es de campo: se muestra como alerta general.
  const errorGeneral =
    iniciarSesion.error && Object.keys(campos).length === 0
      ? mensajeDeError(iniciarSesion.error)
      : null;

  function enviar(evento: FormEvent) {
    evento.preventDefault();

    iniciarSesion.mutate(
      { identificador, contrasena },
      {
        onSuccess: () => {
          const destino =
            (ubicacion.state as EstadoUbicacion | null)?.desde?.pathname ?? "/";
          navegar(destino, { replace: true });
        },
      },
    );
  }

  return (
    <LayoutAuth
      titulo="Iniciar sesión"
      descripcion="Entra con tu usuario o tu correo."
    >
      <Stack component="form" onSubmit={enviar} spacing={2.5} noValidate>
        {expiroPorInactividad && !errorGeneral && (
          <Alerta tipo="advertencia" titulo="Tu sesión se cerró por inactividad">
            Pasaron {CONFIG_SESION.minutosLimite} minutos sin actividad. Vuelve a
            entrar para seguir trabajando.
          </Alerta>
        )}

        {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}

        {/*
          `type="text"`, no `type="email"`: el campo acepta las dos cosas y el
          navegador rechazaría un nombre de usuario por no llevar arroba.
        */}
        <Campo etiqueta="Usuario o correo" requerido error={campos.identificador}>
          {(props) => (
            <Entrada
              {...props}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="tuusuario o tucorreo@ejemplo.com"
              value={identificador}
              error={Boolean(campos.identificador)}
              onChange={(evento) => setIdentificador(evento.target.value)}
            />
          )}
        </Campo>

        <Stack spacing={1}>
          <Campo etiqueta="Contraseña" requerido error={campos.contrasena}>
            {(props) => (
              <EntradaContrasena
                {...props}
                autoComplete="current-password"
                placeholder="Tu contraseña"
                value={contrasena}
                error={Boolean(campos.contrasena)}
                onChange={(evento) => setContrasena(evento.target.value)}
              />
            )}
          </Campo>
          <EnlaceAuth
            a="/recuperar-contrasena"
            estado={{ identificador }}
            sx={{ alignSelf: "flex-end" }}
          >
            ¿Olvidaste tu contraseña?
          </EnlaceAuth>
        </Stack>

        <Boton
          type="submit"
          anchoCompleto
          cargando={iniciarSesion.isPending}
          iconoInicio={<LogIn size={16} aria-hidden />}
        >
          Entrar
        </Boton>
      </Stack>
    </LayoutAuth>
  );
}
