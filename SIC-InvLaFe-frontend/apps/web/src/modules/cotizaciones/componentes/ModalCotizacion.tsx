import {
  ESTADOS_COTIZACION,
  ESTADOS_COTIZACION_LISTA,
  MAXIMO_LINEAS_COTIZACION,
  formatearCantidades,
  formatearMonto,
  hoyISO,
  parsearNumero,
  subtotalDeLinea,
  totalCotizado,
  type CotizacionDetalle,
  type EstadoCotizacion,
  type LineaCotizacionEntrada,
} from "@invlafe/core";
import {
  useActualizarCotizacion,
  useClientes,
  useCrearCotizacion,
  useProductos,
} from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ETIQUETAS_ESTADO_COTIZACION } from "../../../shared/componentes/Estados";
import { LineasProducto } from "../../../shared/componentes/LineasProducto";
import {
  AreaTexto,
  Boton,
  Campo,
  Entrada,
  Modal,
  Selector,
  useAvisos,
} from "../../../shared/ui";
import { erroresDeCampo } from "../../auth/utiles/errores";

/**
 * Línea del formulario. Cantidad y precio viven como texto porque un número a
 * medio escribir ("12.") todavía no es un número, y convertirlo en cada tecla
 * borraría lo que el usuario está tecleando.
 */
interface LineaFormulario {
  /** Identidad estable de la fila: los índices se corrompen al borrar en medio. */
  clave: string;
  productoId: string;
  cantidad: string;
  precioUnitario: string;
}

let contadorClaves = 0;
const nuevaLinea = (): LineaFormulario => ({
  clave: `linea-${++contadorClaves}`,
  productoId: "",
  cantidad: "",
  precioUnitario: "",
});

const cabeceraVacia = () => ({
  clienteId: "",
  fecha: hoyISO(),
  nota: "",
  estado: ESTADOS_COTIZACION.PENDIENTE as EstadoCotizacion,
});

export function ModalCotizacion({
  abierto,
  cotizacion,
  alCerrar,
}: {
  abierto: boolean;
  /** `null` crea una cotización nueva; con valor, la edita. */
  cotizacion: CotizacionDetalle | null;
  alCerrar: () => void;
}) {
  const [cabecera, setCabecera] = useState(cabeceraVacia);
  const [lineas, setLineas] = useState<LineaFormulario[]>(() => [nuevaLinea()]);

  const clientes = useClientes();
  const productos = useProductos();
  const crear = useCrearCotizacion();
  const actualizar = useActualizarCotizacion();

  const mutacion = cotizacion ? actualizar : crear;
  const avisos = useAvisos();
  const campos = erroresDeCampo(mutacion.error);

  // Al abrir en modo edición se precarga la cotización; al abrir en modo alta
  // se limpia, para no arrastrar lo que quedó de la vez anterior.
  useEffect(() => {
    if (!abierto) return;

    if (cotizacion) {
      setCabecera({
        clienteId: cotizacion.clienteId,
        fecha: cotizacion.fecha,
        nota: cotizacion.nota ?? "",
        estado: cotizacion.estado,
      });
      setLineas(
        cotizacion.lineas.length > 0
          ? cotizacion.lineas.map((linea) => ({
              clave: `linea-${++contadorClaves}`,
              productoId: linea.productoId,
              cantidad: String(linea.cantidad),
              precioUnitario: String(linea.precioUnitario),
            }))
          : [nuevaLinea()],
      );
    } else {
      setCabecera(cabeceraVacia());
      setLineas([nuevaLinea()]);
    }
  }, [abierto, cotizacion]);

  const lineasNumericas = useMemo<LineaCotizacionEntrada[]>(
    () =>
      lineas.map((linea) => ({
        productoId: linea.productoId,
        cantidad: parsearNumero(linea.cantidad) ?? 0,
        precioUnitario: parsearNumero(linea.precioUnitario) ?? 0,
      })),
    [lineas],
  );

  const total = totalCotizado(lineasNumericas);
  const unidadDelProducto = (productoId: string) =>
    productos.data?.find((p) => p.id === productoId)?.unidad ?? null;

  // Por unidad: una cotización con diésel y aceite no suma galones con cajas.
  const totalCantidad = formatearCantidades(
    lineasNumericas.flatMap((linea) => {
      const unidad = unidadDelProducto(linea.productoId);
      return unidad ? [{ unidad, cantidad: linea.cantidad }] : [];
    }),
  );

  const opcionesProducto = useMemo(
    () =>
      (productos.data ?? []).map((producto) => ({
        valor: producto.id,
        etiqueta: producto.nombre,
      })),
    [productos.data],
  );

  function cambiarLinea(clave: string, cambio: Partial<LineaFormulario>) {
    setLineas((actuales) =>
      actuales.map((linea) =>
        linea.clave === clave ? { ...linea, ...cambio } : linea,
      ),
    );
  }

  function alGuardar() {
    avisos.exito(cotizacion ? "Cotización actualizada" : "Cotización creada");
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

    const datos = {
      clienteId: cabecera.clienteId,
      fecha: cabecera.fecha,
      nota: cabecera.nota,
      estado: cabecera.estado,
      lineas: lineasNumericas,
    };

    if (cotizacion) {
      actualizar.mutate(
        { id: cotizacion.id, datos },
        { onSuccess: alGuardar },
      );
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
      titulo={cotizacion ? "Editar cotización" : "Nueva cotización"}
      descripcion="Una línea por producto cotizado. El total se calcula solo."
      ancho="xl"
      acciones={
        <>
          <Boton variante="contorno" onClick={cerrarYLimpiar}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            form="formulario-cotizacion"
            cargando={mutacion.isPending}
          >
            {cotizacion ? "Guardar cambios" : "Crear cotización"}
          </Boton>
        </>
      }
    >
      <Box
        component="form"
        id="formulario-cotizacion"
        onSubmit={enviar}
        sx={{ display: "flex", flexDirection: "column", gap: 3 }}
        noValidate
      >
        <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { sm: "repeat(3, 1fr)" } }}>
          <Campo etiqueta="Cliente" requerido error={campos.clienteId}>
            {(props) => (
              <Selector
                {...props}
                opciones={(clientes.data ?? []).map((cliente) => ({
                  valor: cliente.id,
                  etiqueta: cliente.nombre,
                }))}
                marcador={clientes.isPending ? "Cargando…" : "Selecciona el cliente"}
                value={cabecera.clienteId}
                error={Boolean(campos.clienteId)}
                onChange={(evento) =>
                  setCabecera((c) => ({ ...c, clienteId: evento.target.value }))
                }
              />
            )}
          </Campo>

          <Campo etiqueta="Fecha" requerido error={campos.fecha}>
            {(props) => (
              <Entrada
                {...props}
                type="date"
                value={cabecera.fecha}
                error={Boolean(campos.fecha)}
                onChange={(evento) =>
                  setCabecera((c) => ({ ...c, fecha: evento.target.value }))
                }
              />
            )}
          </Campo>

          <Campo etiqueta="Estado" requerido error={campos.estado}>
            {(props) => (
              <Selector
                {...props}
                opciones={ESTADOS_COTIZACION_LISTA.map((estado) => ({
                  valor: estado,
                  etiqueta: ETIQUETAS_ESTADO_COTIZACION[estado].etiqueta,
                }))}
                value={cabecera.estado}
                error={Boolean(campos.estado)}
                onChange={(evento) =>
                  setCabecera((c) => ({
                    ...c,
                    estado: evento.target.value as EstadoCotizacion,
                  }))
                }
              />
            )}
          </Campo>
        </Box>

        <LineasProducto
          titulo="Productos cotizados"
          maximo={MAXIMO_LINEAS_COTIZACION}
          error={campos.lineas}
          opcionesProducto={opcionesProducto}
          cargandoProductos={productos.isPending}
          lineas={lineas.map((linea, indice) => {
            const numerica = lineasNumericas[indice];
            return {
              clave: linea.clave,
              productoId: linea.productoId,
              unidad: unidadDelProducto(linea.productoId),
              cantidad: linea.cantidad,
              precioUnitario: linea.precioUnitario,
              subtotal: numerica ? subtotalDeLinea(numerica.cantidad, numerica.precioUnitario) : 0,
              errores: {
                producto: campos[`lineas.${indice}.productoId`],
                cantidad: campos[`lineas.${indice}.cantidad`],
                precio: campos[`lineas.${indice}.precioUnitario`],
              },
            };
          })}
          alCambiar={cambiarLinea}
          alAnadir={() => setLineas((actuales) => [...actuales, nuevaLinea()])}
          // Con una sola línea no hay nada que quitar (el componente lo
          // impide): una cotización sin productos no cotiza nada.
          alQuitar={(clave) => setLineas((actuales) => actuales.filter((otra) => otra.clave !== clave))}
        />

        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, borderRadius: 3, bgcolor: "action.selected", px: 2, py: 1.5 }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography component="span" sx={{ fontSize: 14, color: "text.secondary" }}>
              Total cotizado
            </Typography>
            <Typography component="span" sx={{ fontSize: 14, fontWeight: 500, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>
              {totalCantidad}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography component="span" sx={{ fontSize: 14, color: "text.secondary" }}>
              Importe de la oferta
            </Typography>
            <Typography component="span" sx={{ fontSize: 18, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "text.primary" }}>
              {formatearMonto(total)}
            </Typography>
          </Stack>
        </Box>

        <Campo
          etiqueta="Nota"
          error={campos.nota}
          ayuda="Opcional: condiciones de entrega, plazo de validez, forma de pago…"
        >
          {(props) => (
            <AreaTexto
              {...props}
              rows={3}
              value={cabecera.nota}
              error={Boolean(campos.nota)}
              placeholder="Ej.: entrega en planta, oferta válida 15 días."
              onChange={(evento) =>
                setCabecera((c) => ({ ...c, nota: evento.target.value }))
              }
            />
          )}
        </Campo>
      </Box>
    </Modal>
  );
}
