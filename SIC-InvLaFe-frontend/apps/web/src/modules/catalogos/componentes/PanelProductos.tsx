import {
  MODULOS,
  TEXTO_UNIDAD,
  formatearCantidad,
  totalMovimientos,
  type EntradaDirectorio,
  type Producto,
  type UsoProducto,
} from "@invlafe/core";
import {
  useActualizarProducto,
  useCategorias,
  useCrearProducto,
  useDirectorioProductos,
  useEliminarProducto,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { Boxes, CircleOff, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Boton,
  Cabecera,
  Celda,
  CeldaNumero,
  Cuerpo,
  EstadoConsulta,
  EstadoVacio,
  Etiqueta,
  Fila,
  FilaEstadoTabla,
  ModalConfirmacion,
  Selector,
  Subtexto,
  Tabla,
  TarjetaMetrica,
  VacioSinCoincidencias,
  useAccion,
  useModal,
  usePuede,
  type ColumnaEsqueleto,
} from "../../../shared/ui";
import { BarraDirectorio, CeldaActividad, CeldaUso, MetricasDirectorio, ModalEnUso } from "./Directorio";
import { ModalProducto } from "./ModalProducto";
import { normalizarBusqueda } from "./uso";

type Entrada = EntradaDirectorio<Producto, UsoProducto>;
type Mostrar = "" | "con-existencia" | "sin-existencia" | "sin-movimientos";
type Orden = "nombre" | "actividad";

const COLUMNAS: ColumnaEsqueleto[] = [
  { ancho: "26%" },
  {},
  { alineacion: "derecha" },
  {},
  {},
  { alineacion: "derecha" },
];

/**
 * Directorio de productos: su categoría, la existencia disponible y en qué
 * compras, ventas y cotizaciones aparecen. Las cifras vienen del backend; aquí
 * solo se filtra y ordena la lista ya completa.
 */
export function PanelProductos() {
  const [enEdicion, setEnEdicion] = useState<Producto | null>(null);
  const [aEliminar, setAEliminar] = useState<Entrada | null>(null);
  const [enUso, setEnUso] = useState<Entrada | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [mostrar, setMostrar] = useState<Mostrar>("");
  const [categoriaId, setCategoriaId] = useState("");
  const [orden, setOrden] = useState<Orden>("nombre");

  const permisos = usePuede(MODULOS.PRODUCTOS);
  const modalProducto = useModal();

  const consulta = useDirectorioProductos();
  const categorias = useCategorias();
  const crear = useCrearProducto();
  const actualizar = useActualizarProducto();
  const eliminar = useAccion(useEliminarProducto(), { exito: "Producto eliminado" });
  const cerrarEliminar = () => {
    setAEliminar(null);
    eliminar.reiniciar();
  };

  const directorio = consulta.data;
  const hayFiltros = Boolean(busqueda.trim() || mostrar || categoriaId);

  const visibles = useMemo(() => {
    const termino = normalizarBusqueda(busqueda);
    const filtrados = (directorio?.registros ?? []).filter((registro) => {
      if (termino && !normalizarBusqueda(registro.nombre).includes(termino)) return false;
      if (categoriaId && registro.categoria.id !== categoriaId) return false;
      if (mostrar === "con-existencia") return (registro.existencia ?? 0) > 0;
      if (mostrar === "sin-existencia") return (registro.existencia ?? 0) <= 0;
      if (mostrar === "sin-movimientos") return totalMovimientos(registro.uso) === 0;
      return true;
    });
    if (orden === "nombre") return filtrados;
    return [...filtrados].sort((a, b) =>
      (b.uso.ultimaActividad ?? "").localeCompare(a.uso.ultimaActividad ?? ""),
    );
  }, [directorio, busqueda, mostrar, categoriaId, orden]);

  function limpiarFiltros() {
    setBusqueda("");
    setMostrar("");
    setCategoriaId("");
  }

  function abrirNuevo() {
    setEnEdicion(null);
    modalProducto.abrir();
  }

  function pedirEliminar(registro: Entrada) {
    if (totalMovimientos(registro.uso) > 0) setEnUso(registro);
    else setAEliminar(registro);
  }

  const resumen = directorio?.resumen;

  return (
    <>
      <MetricasDirectorio cargando={consulta.isPending || !resumen} cantidad={3}>
        {resumen && (
          <>
            <TarjetaMetrica
              icono={<Package size={20} aria-hidden />}
              etiqueta="Productos"
              valor={String(resumen.total)}
              nota={`${resumen.total - resumen.sinMovimientos} con movimientos`}
            />
            <TarjetaMetrica
              icono={<Boxes size={20} aria-hidden />}
              etiqueta="Con existencia"
              valor={String(resumen.conExistencia ?? 0)}
              nota="Con algo disponible en sus lotes"
            />
            <TarjetaMetrica
              icono={<CircleOff size={20} aria-hidden />}
              etiqueta="Sin movimientos"
              valor={String(resumen.sinMovimientos)}
              nota="Se pueden eliminar"
            />
          </>
        )}
      </MetricasDirectorio>

      <BarraDirectorio
        busqueda={busqueda}
        alBuscar={setBusqueda}
        marcador="Nombre del producto…"
        hayFiltros={hayFiltros}
        alLimpiar={limpiarFiltros}
        accion={
          permisos.crear && (
            <Boton onClick={abrirNuevo} iconoInicio={<Plus size={16} aria-hidden />}>
              Nuevo producto
            </Boton>
          )
        }
      >
        <div>
          <Etiqueta htmlFor="directorio-categoria">Categoría</Etiqueta>
          <Selector
            id="directorio-categoria"
            marcador="Todas"
            marcadorSeleccionable
            value={categoriaId}
            opciones={(categorias.data ?? []).map((categoria) => ({
              valor: categoria.id,
              etiqueta: categoria.nombre,
            }))}
            onChange={(evento) => setCategoriaId(evento.target.value)}
          />
        </div>
        <div>
          <Etiqueta htmlFor="directorio-mostrar">Mostrar</Etiqueta>
          <Selector
            id="directorio-mostrar"
            marcador="Todos"
            marcadorSeleccionable
            value={mostrar}
            opciones={[
              { valor: "con-existencia", etiqueta: "Con existencia" },
              { valor: "sin-existencia", etiqueta: "Sin existencia" },
              { valor: "sin-movimientos", etiqueta: "Sin movimientos" },
            ]}
            onChange={(evento) => setMostrar(evento.target.value as Mostrar)}
          />
        </div>
        <div>
          <Etiqueta htmlFor="directorio-orden">Ordenar por</Etiqueta>
          <Selector
            id="directorio-orden"
            value={orden}
            opciones={[
              { valor: "nombre", etiqueta: "Nombre" },
              { valor: "actividad", etiqueta: "Actividad reciente" },
            ]}
            onChange={(evento) => setOrden(evento.target.value as Orden)}
          />
        </div>
      </BarraDirectorio>

      <Tabla anchoMinimo="md" apilarEnMovil etiqueta="Productos">
        <Cabecera>
          <Fila>
            <Celda cabecera>Nombre</Celda>
            <Celda cabecera>Categoría</Celda>
            <Celda cabecera alineacion="derecha">Existencia</Celda>
            <Celda cabecera>Movimientos</Celda>
            <Celda cabecera>Última actividad</Celda>
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={COLUMNAS}
            anuncio={(n) => (n === 1 ? "1 producto" : `${n} productos`)}
            datos={directorio ? visibles : undefined}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo="Ningún producto coincide con los filtros"
                    descripcion="Prueba con otro nombre u otra categoría, o muestra todos."
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<Package size={24} aria-hidden />}
                    titulo="Todavía no hay productos"
                    descripcion="Da de alta el primero para poder seleccionarlo al registrar compras, ventas o cotizaciones."
                    accion={
                      permisos.crear && (
                        <Boton onClick={abrirNuevo} iconoInicio={<Plus size={16} aria-hidden />}>
                          Nuevo producto
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((producto) => (
                <Fila key={producto.id}>
                  <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                    {producto.nombre}
                    <Subtexto>{TEXTO_UNIDAD[producto.unidad].nombre}</Subtexto>
                  </Celda>
                  <Celda etiqueta="Categoría">{producto.categoria.nombre}</Celda>
                  <CeldaNumero etiqueta="Existencia">
                    {(producto.existencia ?? 0) > 0 ? (
                      formatearCantidad(producto.existencia ?? 0, producto.unidad)
                    ) : (
                      <Typography component="span" sx={{ fontSize: "inherit", color: "text.secondary" }}>
                        Sin existencia
                      </Typography>
                    )}
                  </CeldaNumero>
                  <CeldaUso uso={producto.uso} />
                  <CeldaActividad fecha={producto.uso.ultimaActividad} />
                  <Celda etiqueta="" alineacion="derecha">
                    <Stack direction="row" sx={{ justifyContent: "flex-end", gap: 0.5 }}>
                      {permisos.editar && (
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Editar ${producto.nombre}`}
                          onClick={() => {
                            setEnEdicion(producto);
                            modalProducto.abrir();
                          }}
                          iconoInicio={<Pencil size={16} aria-hidden />}
                        />
                      )}
                      {permisos.eliminar && (
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Eliminar ${producto.nombre}`}
                          onClick={() => pedirEliminar(producto)}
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

      <ModalProducto
        abierto={modalProducto.abierto}
        producto={enEdicion}
        crear={crear}
        actualizar={actualizar}
        alCerrar={() => {
          modalProducto.cerrar();
          setEnEdicion(null);
        }}
      />

      <ModalEnUso nombre={enUso?.nombre ?? null} uso={enUso?.uso ?? null} singular="producto" alCerrar={() => setEnUso(null)} />

      <ModalConfirmacion
        abierto={Boolean(aEliminar)}
        alCerrar={cerrarEliminar}
        titulo="Eliminar producto"
        tituloError="No se pudo eliminar el producto"
        textoConfirmar="Eliminar"
        guardando={eliminar.guardando}
        error={eliminar.error}
        alConfirmar={() => {
          if (aEliminar) eliminar.ejecutar(aEliminar.id, { alExito: cerrarEliminar });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará <strong>{aEliminar?.nombre}</strong> del catálogo. No aparece en ninguna
          compra ni cotización.
        </Typography>
      </ModalConfirmacion>
    </>
  );
}
