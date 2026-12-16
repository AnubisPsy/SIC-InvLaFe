import { MODULOS, formatearFecha, type UsuarioDirectorio } from "@invlafe/core";
import {
  useCambiarActivoUsuario,
  useDirectorioUsuarios,
  useEliminarUsuario,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Boton,
  Cabecera,
  Celda,
  Cuerpo,
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  FilaEstadoTabla,
  Insignia,
  ModalConfirmacion,
  Selector,
  Subtexto,
  Tabla,
  TarjetaMetrica,
  VacioSinCoincidencias,
  useAccion,
  usePuede,
  useModal,
} from "../../../shared/ui";
import { BarraDirectorio, MetricasDirectorio } from "../../catalogos/componentes/Directorio";
import { normalizarBusqueda } from "../../catalogos/componentes/uso";
import { ModalUsuario } from "./ModalUsuario";

type Estado = "" | "activos" | "inactivos" | "deben-cambiar";

export function PanelUsuarios() {
  const [enEdicion, setEnEdicion] = useState<UsuarioDirectorio | null>(null);
  const [aEliminar, setAEliminar] = useState<UsuarioDirectorio | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [rolId, setRolId] = useState("");
  const [estado, setEstado] = useState<Estado>("");

  const permisos = usePuede(MODULOS.USUARIOS_ROLES);
  const modalUsuario = useModal();
  const consulta = useDirectorioUsuarios();
  const cambiarActivo = useAccion(useCambiarActivoUsuario(), { errorEnAviso: true });
  const eliminar = useAccion(useEliminarUsuario(), { exito: "Usuario eliminado" });
  const cerrarEliminar = () => {
    setAEliminar(null);
    eliminar.reiniciar();
  };

  const directorio = consulta.data;
  const resumen = directorio?.resumen;
  const hayFiltros = Boolean(busqueda.trim() || rolId || estado);

  const rolesPresentes = useMemo(() => {
    const porId = new Map<string, string>();
    for (const usuario of directorio?.usuarios ?? []) {
      if (usuario.rol) porId.set(usuario.rol.id, usuario.rol.nombre);
    }
    return [...porId].sort((a, b) => a[1].localeCompare(b[1])).map(([valor, etiqueta]) => ({ valor, etiqueta }));
  }, [directorio]);

  const visibles = useMemo(() => {
    const termino = normalizarBusqueda(busqueda);
    return (directorio?.usuarios ?? []).filter((usuario) => {
      if (
        termino &&
        ![usuario.nombre, usuario.correo, usuario.usuario ?? ""].some((texto) =>
          normalizarBusqueda(texto).includes(termino),
        )
      ) {
        return false;
      }
      if (rolId && usuario.rolId !== rolId) return false;
      if (estado === "activos") return usuario.activo;
      if (estado === "inactivos") return !usuario.activo;
      if (estado === "deben-cambiar") return usuario.activo && usuario.debeCambiarContrasena;
      return true;
    });
  }, [directorio, busqueda, rolId, estado]);

  function limpiarFiltros() {
    setBusqueda("");
    setRolId("");
    setEstado("");
  }

  function abrirNuevo() {
    setEnEdicion(null);
    modalUsuario.abrir();
  }

  return (
    <>
      <MetricasDirectorio cargando={consulta.isPending || !resumen} cantidad={3}>
        {resumen && (
          <>
            <TarjetaMetrica
              icono={<Users size={20} aria-hidden />}
              etiqueta="Usuarios"
              valor={String(resumen.total)}
              nota={`${resumen.activos} activos · ${resumen.inactivos} inactivos`}
            />
            <TarjetaMetrica
              icono={<ShieldCheck size={20} aria-hidden />}
              etiqueta="Administradores"
              valor={String(resumen.administradores)}
              nota="Pueden administrar usuarios y roles"
            />
            <TarjetaMetrica
              icono={<KeyRound size={20} aria-hidden />}
              etiqueta="Contraseña por cambiar"
              valor={String(resumen.debenCambiarContrasena)}
              nota="Usuarios activos"
              tono={resumen.debenCambiarContrasena > 0 ? "advertencia" : "neutro"}
            />
          </>
        )}
      </MetricasDirectorio>

      <BarraDirectorio
        busqueda={busqueda}
        alBuscar={setBusqueda}
        marcador="Nombre, correo o usuario…"
        hayFiltros={hayFiltros}
        alLimpiar={limpiarFiltros}
        accion={
          permisos.crear && (
            <Boton onClick={abrirNuevo} iconoInicio={<Plus size={16} aria-hidden />}>
              Nuevo usuario
            </Boton>
          )
        }
      >
        <div>
          <Etiqueta htmlFor="usuarios-rol">Rol</Etiqueta>
          <Selector
            id="usuarios-rol"
            marcador="Todos"
            marcadorSeleccionable
            value={rolId}
            opciones={rolesPresentes}
            onChange={(evento) => setRolId(evento.target.value)}
          />
        </div>
        <div>
          <Etiqueta htmlFor="usuarios-estado">Estado</Etiqueta>
          <Selector
            id="usuarios-estado"
            marcador="Todos"
            marcadorSeleccionable
            value={estado}
            opciones={[
              { valor: "activos", etiqueta: "Activos" },
              { valor: "inactivos", etiqueta: "Inactivos" },
              { valor: "deben-cambiar", etiqueta: "Deben cambiar contraseña" },
            ]}
            onChange={(evento) => setEstado(evento.target.value as Estado)}
          />
        </div>
      </BarraDirectorio>

      <Tabla anchoMinimo="md" apilarEnMovil etiqueta="Usuarios">
        <Cabecera>
          <Fila>
            <Celda cabecera>Usuario</Celda>
            <Celda cabecera>Correo</Celda>
            <Celda cabecera>Teléfono</Celda>
            <Celda cabecera>Rol</Celda>
            <Celda cabecera>Estado</Celda>
            <Celda cabecera>Alta</Celda>
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={7}
            anuncio={(n) => (n === 1 ? "1 usuario" : `${n} usuarios`)}
            datos={directorio ? visibles : undefined}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo="Ningún usuario coincide con los filtros"
                    descripcion="Prueba con otro nombre, o muestra todos."
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<Users size={24} aria-hidden />}
                    titulo="No hay usuarios registrados"
                    descripcion="Crea el primer usuario del sistema y asígnale un rol."
                    accion={
                      permisos.crear && (
                        <Boton onClick={abrirNuevo} iconoInicio={<UserPlus size={16} aria-hidden />}>
                          Nuevo usuario
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((usuario) => (
                <Fila key={usuario.id}>
                  <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                    {usuario.nombre}
                    {usuario.usuario && <Subtexto>{usuario.usuario}</Subtexto>}
                  </Celda>
                  <Celda etiqueta="Correo" sx={{ overflowWrap: "anywhere" }}>{usuario.correo}</Celda>
                  <Celda etiqueta="Teléfono" sx={{ whiteSpace: "nowrap" }}>{usuario.telefono ?? "—"}</Celda>
                  <Celda etiqueta="Rol">
                    {usuario.rol ? (
                      <Insignia color="primario">{usuario.rol.nombre}</Insignia>
                    ) : (
                      <Insignia color="error">Sin rol</Insignia>
                    )}
                  </Celda>
                  <Celda etiqueta="Estado">
                    <Insignia color={usuario.activo ? "exito" : "neutro"}>
                      {usuario.activo ? "Activo" : "Inactivo"}
                    </Insignia>
                    {usuario.activo && usuario.debeCambiarContrasena && (
                      <Subtexto>Debe cambiar contraseña</Subtexto>
                    )}
                  </Celda>
                  <Celda etiqueta="Alta" sx={{ whiteSpace: "nowrap" }}>
                    {formatearFecha(usuario.creadoEn)}
                  </Celda>
                  <Celda etiqueta="" alineacion="derecha">
                    <Stack direction="row" sx={{ justifyContent: "flex-end", gap: 0.5 }}>
                      {permisos.editar && (
                        <>
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            onClick={() =>
                              cambiarActivo.ejecutar(
                                { id: usuario.id, activo: !usuario.activo },
                                {
                                  exito: `${usuario.nombre} quedó ${usuario.activo ? "desactivado" : "activado"}`,
                                },
                              )
                            }
                          >
                            {usuario.activo ? "Desactivar" : "Activar"}
                          </Boton>
                          <Boton
                            variante="fantasma"
                            tamano="sm"
                            aria-label={`Editar ${usuario.nombre}`}
                            onClick={() => {
                              setEnEdicion(usuario);
                              modalUsuario.abrir();
                            }}
                            iconoInicio={<Pencil size={16} aria-hidden />}
                          />
                        </>
                      )}
                      {permisos.eliminar && (
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Eliminar ${usuario.nombre}`}
                          onClick={() => setAEliminar(usuario)}
                          iconoInicio={
                            <Box component="span" sx={{ display: "flex", color: "error.500" }}>
                              <Trash2 size={16} color="currentColor" aria-hidden />
                            </Box>
                          }
                        />
                      )}
                    </Stack>
                  </Celda>
                </Fila>
              ))
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalUsuario
        abierto={modalUsuario.abierto}
        usuario={enEdicion}
        alCerrar={() => {
          modalUsuario.cerrar();
          setEnEdicion(null);
        }}
      />

      <ModalConfirmacion
        abierto={Boolean(aEliminar)}
        alCerrar={cerrarEliminar}
        titulo="Eliminar usuario"
        tituloError="No se pudo eliminar el usuario"
        textoConfirmar="Eliminar"
        guardando={eliminar.guardando}
        error={eliminar.error}
        alConfirmar={() => {
          if (aEliminar) eliminar.ejecutar(aEliminar.id, { alExito: cerrarEliminar });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará <strong>{aEliminar?.nombre}</strong> del sistema junto con
          su cuenta de acceso, así que dejará de poder iniciar sesión. Esta
          acción no se puede deshacer.
        </Typography>
        <Typography sx={{ mt: 1.5, fontSize: 14, color: "text.secondary" }}>
          Si solo quieres retirarle el acceso temporalmente,{" "}
          <strong>desactívalo</strong> en lugar de eliminarlo: conserva su
          historial y puedes reactivarlo cuando haga falta.
        </Typography>
      </ModalConfirmacion>
    </>
  );
}
