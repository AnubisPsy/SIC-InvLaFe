import { formatearCantidad, formatearMonto } from "@invlafe/core";
import { Box, Divider, Stack, Typography } from "@mui/material";
import { Plus } from "lucide-react";
import {
  Boton,
  Campo,
  ContenedorLista,
  ElementoLista,
  EncabezadoPagina,
  Entrada,
  Insignia,
  ListaDetalle,
  PanelLateral,
  Selector,
  useModal,
  useSeleccionEnUrl,
} from "../shared/ui";

/**
 * Banco de pruebas de los componentes de estructura (lista + detalle y panel
 * lateral) antes de que los use ningún módulo. Solo existe con `vite dev`: la
 * ruta no se registra en el build de producción. Los datos son inventados.
 */
const FACTURAS = [
  { id: 1, fecha: "09/12/2026", proveedor: "Proveedor de ejemplo A", factura: "0045", total: 300000, pagado: 0, galones: 3000 },
  { id: 2, fecha: "03/12/2026", proveedor: "Proveedor de ejemplo B", factura: "0039", total: 194500, pagado: 60000, galones: 1800 },
  { id: 3, fecha: "28/11/2026", proveedor: "Proveedor de ejemplo A", factura: "0031", total: 212000, pagado: 212000, galones: 2100 },
  { id: 4, fecha: "21/11/2026", proveedor: "Proveedor de ejemplo C", factura: "0027", total: 98500, pagado: 98500, galones: 950 },
  { id: 5, fecha: "14/11/2026", proveedor: "Proveedor de ejemplo B", factura: "0022", total: 156250, pagado: 100000, galones: 1500 },
];

function estadoDe(total: number, pagado: number) {
  if (pagado >= total) return <Insignia color="exito">Saldada</Insignia>;
  if (pagado > 0) return <Insignia color="advertencia">Abonada</Insignia>;
  return <Insignia color="neutro">Pendiente</Insignia>;
}

export function MuestraEstructura() {
  const { seleccionado, seleccionar, cerrar } = useSeleccionEnUrl();
  const panel = useModal();
  const abierta = FACTURAS.find((f) => String(f.id) === seleccionado) ?? null;

  return (
    <>
      <EncabezadoPagina
        titulo="Muestra de estructura"
        descripcion="Solo en desarrollo. Datos inventados para revisar la lista + detalle y el panel lateral antes de usarlos en los módulos."
        acciones={
          <Boton iconoInicio={<Plus size={16} />} onClick={panel.abrir}>
            Nueva compra
          </Boton>
        }
      />

      <ListaDetalle
        etiquetaLista="Compras"
        alCerrarDetalle={cerrar}
        lista={
          <ContenedorLista etiqueta="Facturas de compra">
            {FACTURAS.map((f) => (
              <ElementoLista
                key={f.id}
                seleccionado={abierta?.id === f.id}
                alElegir={() => seleccionar(f.id)}
                titulo={f.proveedor}
                subtitulo={`${f.fecha} · Factura ${f.factura}`}
                valor={formatearMonto(f.total - f.pagado)}
                estado={estadoDe(f.total, f.pagado)}
              />
            ))}
          </ContenedorLista>
        }
        detalle={
          abierta && (
            <Box sx={{ p: { xs: 0, md: 3 } }}>
              <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", gap: 2 }}>
                <Box>
                  <Typography variant="h2" sx={{ fontSize: 18 }}>
                    Factura {abierta.factura}
                  </Typography>
                  <Typography sx={{ mt: 0.5, fontSize: 14, color: "text.secondary" }}>
                    {abierta.proveedor} · {abierta.fecha}
                  </Typography>
                </Box>
                {estadoDe(abierta.total, abierta.pagado)}
              </Stack>
              <Divider sx={{ my: 2.5 }} />
              <Stack sx={{ gap: 1.25 }}>
                <Linea etiqueta="Galones" valor={formatearCantidad(abierta.galones, "gal")} />
                <Linea etiqueta="Facturado" valor={formatearMonto(abierta.total)} />
                <Linea etiqueta="Pagado" valor={formatearMonto(abierta.pagado)} />
                <Linea etiqueta="Saldo" valor={formatearMonto(abierta.total - abierta.pagado)} fuerte />
              </Stack>
            </Box>
          )
        }
      />

      <PanelLateral
        abierto={panel.abierto}
        alCerrar={panel.cerrar}
        titulo="Nueva compra"
        descripcion="Registra la factura del proveedor. Cada producto forma su propio lote."
        acciones={
          <>
            <Boton variante="contorno" onClick={panel.cerrar}>
              Cancelar
            </Boton>
            <Boton onClick={panel.cerrar}>Guardar compra</Boton>
          </>
        }
      >
        <Stack sx={{ gap: 2.5 }}>
          <Campo etiqueta="Proveedor" requerido>
            {(props) => (
              <Selector
                {...props}
                marcador="Elige un proveedor"
                opciones={[
                  { valor: "a", etiqueta: "Proveedor de ejemplo A" },
                  { valor: "b", etiqueta: "Proveedor de ejemplo B" },
                ]}
                value=""
                onChange={() => undefined}
              />
            )}
          </Campo>
          <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
            <Box sx={{ flex: 1 }}>
              <Campo etiqueta="Número de factura" requerido>
                {(props) => <Entrada {...props} placeholder="0046" />}
              </Campo>
            </Box>
            <Box sx={{ flex: 1 }}>
              <Campo etiqueta="Fecha" requerido>
                {(props) => <Entrada {...props} type="date" />}
              </Campo>
            </Box>
          </Stack>
          <Campo etiqueta="Galones" ayuda="Cantidad que llegó en el camión.">
            {(props) => <Entrada {...props} inputMode="decimal" placeholder="0" />}
          </Campo>
          <Campo etiqueta="Precio por galón">
            {(props) => <Entrada {...props} inputMode="decimal" placeholder="0.00" />}
          </Campo>
        </Stack>
      </PanelLateral>
    </>
  );
}

function Linea({ etiqueta, valor, fuerte = false }: { etiqueta: string; valor: string; fuerte?: boolean }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", gap: 2 }}>
      <Typography sx={{ fontSize: 14, color: "text.secondary" }}>{etiqueta}</Typography>
      <Typography className="cifras" sx={{ fontSize: 14, fontWeight: fuerte ? 600 : 500 }}>
        {valor}
      </Typography>
    </Stack>
  );
}
