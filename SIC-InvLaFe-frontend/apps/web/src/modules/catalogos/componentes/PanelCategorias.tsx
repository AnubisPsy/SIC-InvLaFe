import {
  CLAVE_ACEITE,
  CLAVE_COMBUSTIBLE,
  MODULOS,
  mensajeDeError,
  validarCategoria,
  type Categoria,
} from "@invlafe/core";
import {
  useCategorias,
  useCrearCategoria,
  useEliminarCategoria,
  useRenombrarCategoria,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  Boton,
  Cabecera,
  Celda,
  Cuerpo,
  Campo,
  Entrada,
  EstadoConsulta,
  EstadoVacio,
  Fila,
  Insignia,
  Modal,
  ModalConfirmacion,
  Tabla,
  useAccion,
  useAvisos,
  useModal,
  usePuede,
} from "../../../shared/ui";
import { erroresDeCampo } from "../../auth/utiles/errores";

/** Qué hace cada categoría en las pantallas. */
function usoDe(categoria: Categoria): string {
  if (categoria.clave === CLAVE_COMBUSTIBLE) return "Suma en los galones";
  if (categoria.clave === CLAVE_ACEITE) return "Control de aceite y valor de lubricante";
  return "General: su propio valor en Despachos";
}

/**
 * Categorías de producto. Combustible y Aceite son del sistema: se pueden
 * renombrar (las pantallas miran su clave, no su nombre) pero no borrar. Las
 * demás se borran solo si ningún producto las usa. Crear, renombrar y borrar
 * siguen los permisos de Productos.
 */
export function PanelCategorias() {
  const permisos = usePuede(MODULOS.PRODUCTOS);
  const consulta = useCategorias();
  const [enEdicion, setEnEdicion] = useState<Categoria | null>(null);
  const [aEliminar, setAEliminar] = useState<Categoria | null>(null);
  const modal = useModal();
  const eliminar = useAccion(useEliminarCategoria(), { exito: "Categoría eliminada" });
  const cerrarEliminar = () => {
    setAEliminar(null);
    eliminar.reiniciar();
  };
  const conAcciones = permisos.editar || permisos.eliminar;

  function abrirNueva() {
    setEnEdicion(null);
    modal.abrir();
  }

  return (
    <Box component="section" aria-labelledby="titulo-categorias" sx={{ mt: 5 }}>
      <Stack
        direction="row"
        sx={{ mb: 2, flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 1.5 }}
      >
        <Box>
          <Typography id="titulo-categorias" variant="h2" component="h2" sx={{ fontSize: 16, fontWeight: 600 }}>
            Categorías
          </Typography>
          <Typography sx={{ fontSize: 14, color: "text.secondary", mt: 0.5, maxWidth: 640 }}>
            Combustible y Aceite son del sistema: las pantallas dependen de ellas y no se pueden borrar.
            Las demás aparecen en compras, despachos, cotizaciones y reportes, pero no suman en combustible
            ni en aceite.
          </Typography>
        </Box>
        {permisos.crear && (
          <Boton variante="contorno" onClick={abrirNueva} iconoInicio={<Plus size={16} aria-hidden />}>
            Nueva categoría
          </Boton>
        )}
      </Stack>

      <Tabla apilarEnMovil etiqueta="Categorías">
        <Cabecera>
          <Fila>
            <Celda cabecera>Nombre</Celda>
            <Celda cabecera>Uso</Celda>
            <Celda cabecera alineacion="derecha">Productos</Celda>
            {conAcciones && (
              <Celda cabecera alineacion="derecha">
                Acciones
              </Celda>
            )}
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={conAcciones ? 4 : 3}
            anuncio={(n) => (n === 1 ? "1 categoría" : `${n} categorías`)}
            datos={consulta.data ?? []}
            vacio={
              <Fila>
                <Celda colSpan={conAcciones ? 4 : 3}>
                  <EstadoVacio
                    icono={<Tags size={24} aria-hidden />}
                    titulo="No hay categorías"
                    descripcion="Falta aplicar la migración de categorías en la base."
                  />
                </Celda>
              </Fila>
            }
          >
            {(items) =>
              items.map((categoria) => {
                const borrable = !categoria.clave && categoria.productos === 0;
                return (
                  <Fila key={categoria.id}>
                    <Celda>
                      <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography sx={{ fontSize: "inherit", fontWeight: 500, color: "text.primary" }}>
                          {categoria.nombre}
                        </Typography>
                        {categoria.clave && <Insignia color="neutro">Del sistema</Insignia>}
                      </Stack>
                    </Celda>
                    <Celda etiqueta="Uso">{usoDe(categoria)}</Celda>
                    <Celda etiqueta="Productos" alineacion="derecha" sx={{ fontVariantNumeric: "tabular-nums" }}>
                      {categoria.productos}
                    </Celda>
                    {conAcciones && (
                      <Celda etiqueta="" alineacion="derecha">
                        <Stack direction="row" sx={{ justifyContent: "flex-end", gap: 0.5 }}>
                          {permisos.editar && (
                            <Boton
                              variante="fantasma"
                              tamano="sm"
                              aria-label={`Renombrar la categoría ${categoria.nombre}`}
                              onClick={() => {
                                setEnEdicion(categoria);
                                modal.abrir();
                              }}
                              iconoInicio={<Pencil size={16} aria-hidden />}
                            />
                          )}
                          {permisos.eliminar && !categoria.clave && (
                            <Boton
                              variante="fantasma"
                              tamano="sm"
                              aria-label={`Eliminar la categoría ${categoria.nombre}`}
                              onClick={() => setAEliminar(categoria)}
                              iconoInicio={
                                <Box component="span" sx={{ display: "flex", color: borrable ? "error.500" : "text.disabled" }}>
                                  <Trash2 size={16} color="currentColor" aria-hidden />
                                </Box>
                              }
                            />
                          )}
                        </Stack>
                      </Celda>
                    )}
                  </Fila>
                );
              })
            }
          </EstadoConsulta>
        </Cuerpo>
      </Tabla>

      <ModalCategoria
        abierto={modal.abierto}
        categoria={enEdicion}
        existentes={consulta.data ?? []}
        alCerrar={() => {
          modal.cerrar();
          setEnEdicion(null);
        }}
      />

      <ModalConfirmacion
        abierto={Boolean(aEliminar)}
        alCerrar={cerrarEliminar}
        titulo="Eliminar categoría"
        tituloError="No se pudo eliminar la categoría"
        textoConfirmar="Eliminar"
        guardando={eliminar.guardando}
        error={eliminar.error}
        alConfirmar={() => {
          if (aEliminar) eliminar.ejecutar(aEliminar.id, { alExito: cerrarEliminar });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          {aEliminar && aEliminar.productos > 0 ? (
            <>
              <strong>{aEliminar.nombre}</strong> no se puede eliminar: la{" "}
              {aEliminar.productos === 1 ? "usa 1 producto" : `usan ${aEliminar.productos} productos`}. Cámbialos
              de categoría primero.
            </>
          ) : (
            <>
              Se eliminará la categoría <strong>{aEliminar?.nombre}</strong>. Ningún producto la usa.
            </>
          )}
        </Typography>
      </ModalConfirmacion>
    </Box>
  );
}

/** Alta y cambio de nombre de una categoría. */
function ModalCategoria({
  abierto,
  categoria,
  existentes,
  alCerrar,
}: {
  abierto: boolean;
  /** `null` para crear una nueva. */
  categoria: Categoria | null;
  existentes: Categoria[];
  alCerrar: () => void;
}) {
  const [nombre, setNombre] = useState("");
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const crear = useCrearCategoria();
  const renombrar = useRenombrarCategoria();
  const mutacion = categoria ? renombrar : crear;
  const avisos = useAvisos();
  const errorCampo = errorLocal ?? erroresDeCampo(mutacion.error).nombre;

  useEffect(() => {
    if (!abierto) return;
    setNombre(categoria?.nombre ?? "");
    setErrorLocal(null);
  }, [abierto, categoria]);

  function cerrar() {
    crear.reset();
    renombrar.reset();
    alCerrar();
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (mutacion.isPending) return;
    let datos;
    try {
      datos = validarCategoria({ nombre }, existentes, categoria?.id);
    } catch (error) {
      setErrorLocal(erroresDeCampo(error).nombre ?? mensajeDeError(error));
      return;
    }
    setErrorLocal(null);
    const alGuardar = () => {
      avisos.exito(categoria ? "Categoría renombrada" : "Categoría creada");
      cerrar();
    };
    if (categoria) renombrar.mutate({ id: categoria.id, datos }, { onSuccess: alGuardar });
    else crear.mutate(datos, { onSuccess: alGuardar });
  }

  return (
    <Modal
      abierto={abierto}
      alCerrar={cerrar}
      // Los errores del nombre van junto al campo; los demás, arriba.
      error={erroresDeCampo(mutacion.error).nombre ? null : mutacion.error}
      ocupado={mutacion.isPending}
      titulo={categoria ? "Renombrar categoría" : "Nueva categoría"}
      ancho="sm"
      acciones={
        <>
          <Boton variante="contorno" onClick={cerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="formulario-categoria" cargando={mutacion.isPending}>
            {categoria ? "Guardar nombre" : "Crear categoría"}
          </Boton>
        </>
      }
    >
      <Box component="form" id="formulario-categoria" onSubmit={enviar} noValidate>
        <Campo
          etiqueta="Nombre"
          requerido
          error={errorCampo}
          ayuda={
            categoria?.clave
              ? "Es una categoría del sistema: cambia solo el nombre que se ve; las pantallas la siguen reconociendo."
              : undefined
          }
        >
          {(props) => (
            <Entrada
              {...props}
              value={nombre}
              placeholder="Ej.: Filtros, Solventes"
              error={Boolean(errorCampo)}
              onChange={(evento) => {
                setNombre(evento.target.value);
                if (errorLocal) setErrorLocal(null);
              }}
            />
          )}
        </Campo>
      </Box>
    </Modal>
  );
}
