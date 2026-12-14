import {
  CATEGORIAS,
  CATEGORIA_POR_DEFECTO,
  TEXTO_CATEGORIA,
  TEXTO_UNIDAD,
  UNIDADES,
  UNIDAD_GALONES,
  categoriaDe,
  unidadDe,
  type DatosProducto,
  type Producto,
} from "@invlafe/core";
import { Box } from "@mui/material";
import type { UseMutationResult } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import {
  Boton,
  Campo,
  Entrada,
  Modal,
  Selector,
  useAvisos,
} from "../../../shared/ui";
import { erroresDeCampo } from "../../auth/utiles/errores";

const VACIO: DatosProducto = { nombre: "", unidad: UNIDAD_GALONES, categoria: CATEGORIA_POR_DEFECTO };

const OPCIONES_UNIDAD = UNIDADES.map((unidad) => ({ valor: unidad, etiqueta: TEXTO_UNIDAD[unidad].nombre }));
const OPCIONES_CATEGORIA = CATEGORIAS.map((categoria) => ({ valor: categoria, etiqueta: TEXTO_CATEGORIA[categoria] }));

/**
 * Alta y edición de un producto del catálogo: nombre, unidad de medida y
 * categoría. La unidad no se puede cambiar si el producto ya tiene compras o
 * cotizaciones: sus cantidades quedaron registradas en la unidad actual. La
 * categoría sí, siempre: solo decide en qué pantalla aparece.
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

  useEffect(() => {
    if (!abierto) return;
    setFormulario(
      producto ? { nombre: producto.nombre, unidad: producto.unidad, categoria: producto.categoria } : VACIO,
    );
  }, [abierto, producto]);

  function alGuardar() {
    avisos.exito(producto ? "Producto actualizado" : "Producto creado");
    cerrarYLimpiar();
  }

  function cerrarYLimpiar() {
    crear.reset();
    actualizar.reset();
    alCerrar();
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    // Un Enter repetido mientras se guarda no envía otra vez.
    if (mutacion.isPending) return;

    const datos: DatosProducto = {
      nombre: formulario.nombre,
      unidad: formulario.unidad,
      categoria: formulario.categoria,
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
          <Boton type="submit" form="formulario-producto" cargando={mutacion.isPending}>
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
          error={campos.categoria}
          ayuda="Los productos de aceite aparecen en Control de aceite y en el valor de lubricante de Despachos. Se puede cambiar aunque el producto tenga compras."
        >
          {(props) => (
            <Selector
              {...props}
              value={formulario.categoria}
              opciones={OPCIONES_CATEGORIA}
              error={Boolean(campos.categoria)}
              onChange={(evento) =>
                setFormulario((f) => ({ ...f, categoria: categoriaDe(evento.target.value) }))
              }
            />
          )}
        </Campo>
      </Box>
    </Modal>
  );
}
