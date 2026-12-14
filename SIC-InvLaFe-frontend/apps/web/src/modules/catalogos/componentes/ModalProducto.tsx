import {
  CLAVE_COMBUSTIBLE,
  MODULOS,
  TEXTO_UNIDAD,
  UNIDADES,
  UNIDAD_GALONES,
  esErrorApp,
  mensajeDeError,
  unidadDe,
  validarCategoria,
  type Categoria,
  type DatosProducto,
  type Producto,
} from "@invlafe/core";
import { useCategorias, useCrearCategoria } from "@invlafe/query";
import { Box, Stack } from "@mui/material";
import type { UseMutationResult } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  Boton,
  Campo,
  Entrada,
  Modal,
  Selector,
  useAvisos,
  usePuede,
} from "../../../shared/ui";
import { erroresDeCampo } from "../../auth/utiles/errores";

const VACIO: DatosProducto = { nombre: "", unidad: UNIDAD_GALONES, categoriaId: "" };

const OPCIONES_UNIDAD = UNIDADES.map((unidad) => ({ valor: unidad, etiqueta: TEXTO_UNIDAD[unidad].nombre }));

/** Valor de la última opción del selector de categoría: no es una categoría, abre el campo en línea. */
const NUEVA_CATEGORIA = "__nueva__";

/**
 * Alta y edición de un producto del catálogo: nombre, unidad de medida y
 * categoría. La unidad no se puede cambiar si el producto ya tiene compras o
 * cotizaciones: sus cantidades quedaron registradas en la unidad actual. La
 * categoría sí, siempre: solo decide en qué pantalla aparece.
 *
 * Quien puede crear productos puede crear una categoría sin salir del
 * formulario: la última opción del selector abre un campo en línea, y la
 * categoría guardada queda elegida.
 */
export function ModalProducto({
  abierto,
  producto,
  crear,
  actualizar,
  alCerrar,
}: {
  abierto: boolean;
  /** `null` para dar de alta uno nuevo. */
  producto: Producto | null;
  crear: UseMutationResult<Producto, Error, DatosProducto>;
  actualizar: UseMutationResult<Producto, Error, { id: string; datos: DatosProducto }>;
  alCerrar: () => void;
}) {
  const [formulario, setFormulario] = useState<DatosProducto>(VACIO);
  const unidadBloqueada = Boolean(producto?.conHistorial);

  const mutacion = producto ? actualizar : crear;
  const avisos = useAvisos();
  const campos = erroresDeCampo(mutacion.error);

  const permisos = usePuede(MODULOS.PRODUCTOS);
  const categorias = useCategorias();
  const crearCategoria = useCrearCategoria();
  // La recién creada se muestra aunque la lista todavía no se haya recargado.
  const [recienCreada, setRecienCreada] = useState<Categoria | null>(null);
  const [creando, setCreando] = useState(false);
  const [nombreNueva, setNombreNueva] = useState("");
  const [errorNueva, setErrorNueva] = useState<string | null>(null);
  const campoNueva = useRef<HTMLInputElement>(null);

  const lista = useMemo(() => {
    const cargadas = categorias.data ?? [];
    return recienCreada && !cargadas.some((c) => c.id === recienCreada.id) ? [...cargadas, recienCreada] : cargadas;
  }, [categorias.data, recienCreada]);

  const opcionesCategoria = useMemo(
    () => [
      ...lista.map((categoria) => ({ valor: categoria.id, etiqueta: categoria.nombre })),
      ...(permisos.crear ? [{ valor: NUEVA_CATEGORIA, etiqueta: "+ Nueva categoría" }] : []),
    ],
    [lista, permisos.crear],
  );

  useEffect(() => {
    if (!abierto) return;
    setFormulario(
      producto
        ? { nombre: producto.nombre, unidad: producto.unidad, categoriaId: producto.categoria.id }
        : VACIO,
    );
    setCreando(false);
    setNombreNueva("");
    setErrorNueva(null);
    setRecienCreada(null);
  }, [abierto, producto]);

  // Un producto nuevo empieza en Combustible, en cuanto llega la lista.
  const idCombustible = lista.find((categoria) => categoria.clave === CLAVE_COMBUSTIBLE)?.id ?? "";
  useEffect(() => {
    if (abierto && !producto && idCombustible) {
      setFormulario((f) => (f.categoriaId ? f : { ...f, categoriaId: idCombustible }));
    }
  }, [abierto, producto, idCombustible]);

  // Al abrir el campo en línea, el foco va a él; al cerrarlo (guardada o
  // cancelada), vuelve al selector: si no, se queda fuera del formulario y
  // Escape ya no lo cierra.
  const estabaCreando = useRef(false);
  useEffect(() => {
    if (creando) campoNueva.current?.focus();
    else if (estabaCreando.current) {
      document
        .getElementById("formulario-producto")
        ?.querySelector<HTMLSelectElement>('select[name="categoria"]')
        ?.focus();
    }
    estabaCreando.current = creando;
  }, [creando]);

  function cancelarNueva() {
    setCreando(false);
    setNombreNueva("");
    setErrorNueva(null);
    crearCategoria.reset();
  }

  function guardarNueva() {
    if (crearCategoria.isPending) return;
    let datos;
    try {
      // Vacío y duplicado (sin mayúsculas ni acentos) se revisan aquí; el
      // servidor vuelve a revisarlo por si otra persona la creó mientras tanto.
      datos = validarCategoria({ nombre: nombreNueva }, lista);
    } catch (error) {
      setErrorNueva(erroresDeCampo(error).nombre ?? mensajeDeError(error));
      return;
    }
    setErrorNueva(null);
    crearCategoria.mutate(datos, {
      onSuccess: (categoria) => {
        setRecienCreada(categoria);
        setFormulario((f) => ({ ...f, categoriaId: categoria.id }));
        setCreando(false);
        setNombreNueva("");
        avisos.exito(`Categoría «${categoria.nombre}» creada`);
      },
      onError: (error) => {
        setErrorNueva(
          (esErrorApp(error) && erroresDeCampo(error).nombre) || mensajeDeError(error),
        );
      },
    });
  }

  function teclaEnNueva(evento: KeyboardEvent<HTMLInputElement>) {
    // Enter guarda la categoría, no el producto; Escape cierra el campo, no el formulario.
    if (evento.key === "Enter") {
      evento.preventDefault();
      guardarNueva();
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      cancelarNueva();
    }
  }

  function alGuardar() {
    avisos.exito(producto ? "Producto actualizado" : "Producto creado");
    cerrarYLimpiar();
  }

  function cerrarYLimpiar() {
    crear.reset();
    actualizar.reset();
    cancelarNueva();
    alCerrar();
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    // Un Enter repetido mientras se guarda no envía otra vez.
    if (mutacion.isPending) return;

    const datos: DatosProducto = {
      nombre: formulario.nombre,
      unidad: formulario.unidad,
      categoriaId: formulario.categoriaId,
    };

    if (producto) {
      actualizar.mutate({ id: producto.id, datos }, { onSuccess: alGuardar });
    } else {
      crear.mutate(datos, { onSuccess: alGuardar });
    }
  }

  return (
    <Modal
      abierto={abierto}
      alCerrar={cerrarYLimpiar}
      error={mutacion.error}
      ocupado={mutacion.isPending}
      titulo={producto ? "Editar producto" : "Nuevo producto"}
      ancho="sm"
      acciones={
        <>
          <Boton variante="contorno" onClick={cerrarYLimpiar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form="formulario-producto"
            cargando={mutacion.isPending}
            // Con el campo de la categoría nueva abierto, primero se guarda o se cancela esa.
            disabled={creando}
          >
            {producto ? "Guardar cambios" : "Crear producto"}
          </Boton>
        </>
      }
    >
      <Box
        component="form"
        id="formulario-producto"
        onSubmit={enviar}
        noValidate
        sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}
      >
        <Campo etiqueta="Nombre" requerido error={campos.nombre}>
          {(props) => (
            <Entrada
              {...props}
              value={formulario.nombre}
              placeholder="Ej.: Diesel, Regular, Kero, Aceite"
              error={Boolean(campos.nombre)}
              onChange={(evento) => setFormulario((f) => ({ ...f, nombre: evento.target.value }))}
            />
          )}
        </Campo>

        <Campo
          etiqueta="Unidad de medida"
          requerido
          error={campos.unidad}
          ayuda={
            unidadBloqueada
              ? "No se puede cambiar: el producto ya tiene compras o cotizaciones en esta unidad. Si cambió la forma de medirlo, crea un producto nuevo."
              : "En la que se compra y se vende: el combustible en galones, el aceite en cajas."
          }
        >
          {(props) => (
            <Selector
              {...props}
              value={formulario.unidad}
              opciones={OPCIONES_UNIDAD}
              disabled={unidadBloqueada}
              error={Boolean(campos.unidad)}
              onChange={(evento) =>
                setFormulario((f) => ({ ...f, unidad: unidadDe(evento.target.value) }))
              }
            />
          )}
        </Campo>

        <Campo
          etiqueta="Categoría"
          requerido
          error={campos.categoriaId}
          ayuda="Combustible suma en los galones; Aceite va a Control de aceite. Las demás aparecen en todo, con su propio valor en Despachos. Se puede cambiar aunque el producto tenga compras."
        >
          {(props) => (
            <Selector
              {...props}
              name="categoria"
              value={formulario.categoriaId}
              marcador={categorias.isPending ? "Cargando categorías…" : "Selecciona una categoría"}
              opciones={opcionesCategoria}
              disabled={creando}
              error={Boolean(campos.categoriaId)}
              onChange={(evento) => {
                if (evento.target.value === NUEVA_CATEGORIA) setCreando(true);
                else setFormulario((f) => ({ ...f, categoriaId: evento.target.value }));
              }}
            />
          )}
        </Campo>

        {creando && (
          <Box
            role="group"
            aria-label="Nueva categoría"
            sx={{ mt: -1, p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}
          >
            <Campo etiqueta="Nombre de la categoría nueva" requerido error={errorNueva ?? undefined}>
              {(props) => (
                <Entrada
                  {...props}
                  inputRef={campoNueva}
                  value={nombreNueva}
                  placeholder="Ej.: Filtros, Solventes"
                  error={Boolean(errorNueva)}
                  enterKeyHint="done"
                  onKeyDown={teclaEnNueva}
                  onChange={(evento) => {
                    setNombreNueva(evento.target.value);
                    if (errorNueva) setErrorNueva(null);
                  }}
                />
              )}
            </Campo>
            {/* Debajo del campo: así el nombre tiene todo el ancho y el error queda pegado a él. */}
            <Stack direction="row" sx={{ gap: 1, mt: 1.5 }}>
              <Boton onClick={guardarNueva} cargando={crearCategoria.isPending}>
                Guardar categoría
              </Boton>
              <Boton variante="fantasma" onClick={cancelarNueva} disabled={crearCategoria.isPending}>
                Cancelar
              </Boton>
            </Stack>
          </Box>
        )}
      </Box>
    </Modal>
  );
}
