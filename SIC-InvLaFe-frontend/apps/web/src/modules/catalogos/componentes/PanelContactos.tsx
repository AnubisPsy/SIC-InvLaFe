import {
  formatearFecha,
  formatearMonto,
  totalMovimientos,
  type ClaveModulo,
  type DatosContacto,
  type Directorio,
  type EntradaDirectorio,
  type UsoCliente,
  type UsoProveedor,
} from "@invlafe/core";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import { Box, Stack, Typography } from "@mui/material";
import { CircleOff, Pencil, Plus, Trash2, Wallet, type LucideIcon } from "lucide-react";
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
import { ModalContacto } from "./ModalContacto";
import type { Contacto } from "./tipos";
import { normalizarBusqueda } from "./uso";

type Uso = UsoCliente | UsoProveedor;
type Entrada = EntradaDirectorio<Contacto, Uso>;
type Mostrar = "" | "con-saldo" | "con-movimientos" | "sin-movimientos";
type Orden = "nombre" | "actividad" | "saldo";

export interface PropsPanelContactos {
  modulo: ClaveModulo;
  /** En minúsculas: se incrusta en frases ("Nuevo cliente", "Eliminar cliente"). */
  singular: string;
  plural: string;
  icono: LucideIcon;
  /** «Por cobrar» (clientes) o «Por pagar» (proveedores). */
  etiquetaSaldo: string;
  /**
   * Pantalla dueña del saldo (Cobros o Pago a proveedor). El backend manda el
   * saldo solo a quien la ve; con el mismo permiso, la pantalla reserva la
   * tarjeta y la columna mientras carga y no salta al llegar los datos.
   */
  moduloSaldo: ClaveModulo;
  /**
   * Hooks del catálogo correspondiente.
   *
   * Se reciben como props y se invocan aquí dentro, siempre y en el mismo
   * orden. Es seguro porque cada página pasa funciones de módulo, estables
   * entre renders, y porque cambiar de `/clientes` a `/proveedores` desmonta
   * este componente en lugar de reconfigurarlo.
   */
  usarDirectorio: () => UseQueryResult<Directorio<Contacto, Uso>>;
  usarCrear: () => UseMutationResult<Contacto, Error, DatosContacto>;
  usarActualizar: () => UseMutationResult<Contacto, Error, { id: string; datos: DatosContacto }>;
  usarEliminar: () => UseMutationResult<void, Error, string>;
}

/**
 * Directorio de clientes o proveedores: con cuántos movimientos tiene cada uno,
 * el último y, si quien lo ve tiene acceso a Cobros / Pago a proveedor, su
 * saldo. Todas las cifras vienen del backend; aquí solo se filtra y ordena la
 * lista ya completa.
 */
export function PanelContactos({
  modulo,
  singular,
  plural,
  icono: Icono,
  etiquetaSaldo,
  moduloSaldo,
  usarDirectorio,
  usarCrear,
  usarActualizar,
  usarEliminar,
}: PropsPanelContactos) {
  const [enEdicion, setEnEdicion] = useState<Contacto | null>(null);
  const [aEliminar, setAEliminar] = useState<Entrada | null>(null);
  const [enUso, setEnUso] = useState<Entrada | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [mostrar, setMostrar] = useState<Mostrar>("");
  const [orden, setOrden] = useState<Orden>("nombre");

  const permisos = usePuede(modulo);
  const veSaldos = usePuede(moduloSaldo).ver;
  const modalContacto = useModal();

  const consulta = usarDirectorio();
  const crear = usarCrear();
  const actualizar = usarActualizar();
  const Singular = `${singular.charAt(0).toUpperCase()}${singular.slice(1)}`;
  const Plural = `${plural.charAt(0).toUpperCase()}${plural.slice(1)}`;
  const eliminar = useAccion(usarEliminar(), { exito: `${Singular} eliminado` });
  const cerrarEliminar = () => {
    setAEliminar(null);
    eliminar.reiniciar();
  };

  const directorio = consulta.data;
  const conSaldo = directorio?.conSaldo ?? veSaldos;
  const hayFiltros = Boolean(busqueda.trim() || mostrar);

  const visibles = useMemo(() => {
    const termino = normalizarBusqueda(busqueda);
    const filtrados = (directorio?.registros ?? []).filter((registro) => {
      if (
        termino &&
        !normalizarBusqueda(registro.nombre).includes(termino) &&
        !(registro.telefono ?? "").includes(termino)
      ) {
        return false;
      }
      const movimientos = totalMovimientos(registro.uso);
      if (mostrar === "con-saldo") return (registro.saldo ?? 0) > 0;
      if (mostrar === "con-movimientos") return movimientos > 0;
      if (mostrar === "sin-movimientos") return movimientos === 0;
      return true;
    });
    if (orden === "nombre") return filtrados;
    // La lista llega ordenada por nombre; a igual saldo o fecha, se conserva ese orden.
    return [...filtrados].sort((a, b) =>
      orden === "saldo"
        ? (b.saldo ?? 0) - (a.saldo ?? 0)
        : (b.uso.ultimaActividad ?? "").localeCompare(a.uso.ultimaActividad ?? ""),
    );
  }, [directorio, busqueda, mostrar, orden]);

  function limpiarFiltros() {
    setBusqueda("");
    setMostrar("");
  }

  function abrirNuevo() {
    setEnEdicion(null);
    modalContacto.abrir();
  }

  function pedirEliminar(registro: Entrada) {
    if (totalMovimientos(registro.uso) > 0) setEnUso(registro);
    else setAEliminar(registro);
  }

  const columnas: ColumnaEsqueleto[] = [
    { ancho: "28%" },
    {},
    {},
    {},
    ...(conSaldo ? [{ alineacion: "derecha" as const }] : []),
    { alineacion: "derecha" },
  ];
  const resumen = directorio?.resumen;
  const conMovimientos = resumen ? resumen.total - resumen.sinMovimientos : 0;

  return (
    <>
      <MetricasDirectorio cargando={consulta.isPending || !resumen} cantidad={conSaldo ? 3 : 2}>
        {resumen && (
          <>
            <TarjetaMetrica
              icono={<Icono size={20} aria-hidden />}
              etiqueta={Plural}
              valor={String(resumen.total)}
              nota={`${conMovimientos} con movimientos`}
            />
            {conSaldo && (
              <TarjetaMetrica
                icono={<Wallet size={20} aria-hidden />}
                etiqueta={etiquetaSaldo}
                valor={formatearMonto(resumen.saldoTotal ?? 0)}
                nota={`${resumen.conSaldo ?? 0} ${resumen.conSaldo === 1 ? singular : plural} con saldo`}
                tono={(resumen.saldoTotal ?? 0) > 0 ? "error" : "exito"}
              />
            )}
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
        marcador="Nombre o teléfono…"
        hayFiltros={hayFiltros}
        alLimpiar={limpiarFiltros}
        accion={
          permisos.crear && (
            <Boton onClick={abrirNuevo} iconoInicio={<Plus size={16} aria-hidden />}>
              Nuevo {singular}
            </Boton>
          )
        }
      >
        <div>
          <Etiqueta htmlFor="directorio-mostrar">Mostrar</Etiqueta>
          <Selector
            id="directorio-mostrar"
            marcador="Todos"
            marcadorSeleccionable
            value={mostrar}
            opciones={[
              ...(conSaldo ? [{ valor: "con-saldo", etiqueta: "Con saldo" }] : []),
              { valor: "con-movimientos", etiqueta: "Con movimientos" },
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
              ...(conSaldo ? [{ valor: "saldo", etiqueta: "Mayor saldo" }] : []),
            ]}
            onChange={(evento) => setOrden(evento.target.value as Orden)}
          />
        </div>
      </BarraDirectorio>

      <Tabla anchoMinimo="md" apilarEnMovil etiqueta={Plural}>
        <Cabecera>
          <Fila>
            <Celda cabecera>Nombre</Celda>
            <Celda cabecera>Teléfono</Celda>
            <Celda cabecera>Movimientos</Celda>
            <Celda cabecera>Última actividad</Celda>
            {conSaldo && <Celda cabecera alineacion="derecha">{etiquetaSaldo}</Celda>}
            <Celda cabecera alineacion="derecha">Acciones</Celda>
          </Fila>
        </Cabecera>
        <Cuerpo>
          <EstadoConsulta
            enTabla
            consulta={consulta}
            columnas={columnas}
            anuncio={(n) => `${n} ${n === 1 ? singular : plural}`}
            datos={directorio ? visibles : undefined}
            vacio={
              <FilaEstadoTabla>
                {hayFiltros ? (
                  <VacioSinCoincidencias
                    titulo={`Ningún ${singular} coincide con los filtros`}
                    descripcion="Prueba con otro nombre o teléfono, o muestra todos."
                    alLimpiar={limpiarFiltros}
                  />
                ) : (
                  <EstadoVacio
                    icono={<Icono size={24} aria-hidden />}
                    titulo={`Todavía no hay ${plural}`}
                    descripcion="Da de alta el primero para poder seleccionarlo al registrar movimientos."
                    accion={
                      permisos.crear && (
                        <Boton onClick={abrirNuevo} iconoInicio={<Plus size={16} aria-hidden />}>
                          Nuevo {singular}
                        </Boton>
                      )
                    }
                  />
                )}
              </FilaEstadoTabla>
            }
          >
            {(items) =>
              items.map((registro) => (
                <Fila key={registro.id}>
                  <Celda sx={{ fontWeight: 500, color: "text.primary" }}>
                    {registro.nombre}
                    <Subtexto>Alta {formatearFecha(registro.creadoEn)}</Subtexto>
                  </Celda>
                  <Celda etiqueta="Teléfono" sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {registro.telefono ?? (
                      <Typography component="span" sx={{ fontSize: "inherit", color: "text.secondary" }}>
                        Sin teléfono
                      </Typography>
                    )}
                  </Celda>
                  <CeldaUso uso={registro.uso} />
                  <CeldaActividad fecha={registro.uso.ultimaActividad} />
                  {conSaldo && (
                    <CeldaNumero etiqueta={etiquetaSaldo} destacado={(registro.saldo ?? 0) > 0}>
                      {formatearMonto(registro.saldo ?? 0)}
                    </CeldaNumero>
                  )}
                  {/* Etiqueta vacía: en la tarjeta, los botones van solos, a la derecha. */}
                  <Celda etiqueta="" alineacion="derecha">
                    <Stack direction="row" sx={{ justifyContent: "flex-end", gap: 0.5 }}>
                      {permisos.editar && (
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Editar ${registro.nombre}`}
                          onClick={() => {
                            setEnEdicion(registro);
                            modalContacto.abrir();
                          }}
                          iconoInicio={<Pencil size={16} aria-hidden />}
                        />
                      )}
                      {permisos.eliminar && (
                        <Boton
                          variante="fantasma"
                          tamano="sm"
                          aria-label={`Eliminar ${registro.nombre}`}
                          onClick={() => pedirEliminar(registro)}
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

      <ModalContacto
        abierto={modalContacto.abierto}
        contacto={enEdicion}
        singular={singular}
        crear={crear}
        actualizar={actualizar}
        alCerrar={() => {
          modalContacto.cerrar();
          setEnEdicion(null);
        }}
      />

      <ModalEnUso nombre={enUso?.nombre ?? null} uso={enUso?.uso ?? null} singular={singular} alCerrar={() => setEnUso(null)} />

      <ModalConfirmacion
        abierto={Boolean(aEliminar)}
        alCerrar={cerrarEliminar}
        titulo={`Eliminar ${singular}`}
        tituloError={`No se pudo eliminar el ${singular}`}
        textoConfirmar="Eliminar"
        guardando={eliminar.guardando}
        error={eliminar.error}
        alConfirmar={() => {
          if (aEliminar) eliminar.ejecutar(aEliminar.id, { alExito: cerrarEliminar });
        }}
      >
        <Typography sx={{ fontSize: 14, color: "text.secondary" }}>
          Se eliminará <strong>{aEliminar?.nombre}</strong> del catálogo. No tiene movimientos
          registrados.
        </Typography>
      </ModalConfirmacion>
    </>
  );
}
