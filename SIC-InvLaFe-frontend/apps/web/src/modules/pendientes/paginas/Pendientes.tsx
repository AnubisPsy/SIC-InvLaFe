import {
  formatearCantidad,
  textoOtrasUnidades,
  formatearFecha,
  formatearMonto,
  MODULOS,
  type SeccionDeudas,
  type SeccionExistencia,
  type SeccionNoCuadran,
} from "@invlafe/core";
import { usePendientes, usePermisos, useSesion } from "@invlafe/query";
import { Box, Stack, Typography } from "@mui/material";
import { ChevronRight, Plus, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { AvisoSinAcceso } from "../../../app/guardias";
import { NAVEGACION } from "../../../app/navegacion";
import { ModalNuevaCompra } from "../../compras/componentes/ModalNuevaCompra";
import { ModalNuevaVenta } from "../../ventas/componentes/ModalNuevaVenta";
import { Alerta, Boton, Cargador, EncabezadoPagina, useModal, usePuede, MensajeError } from "../../../shared/ui";

/**
 * Lo que está abierto hoy: quién debe, a quién se le debe, qué hay en
 * existencia y qué lotes no cuadran.
 *
 * Todo llega calculado de `GET /api/pendientes`, que además solo incluye las
 * secciones que el rol puede ver. Esta pantalla no suma ni agrupa nada.
 */
export function Pendientes() {
  const { data: sesion } = useSesion();
  const { puedeVer } = usePermisos();
  const consulta = usePendientes();
  const puedeCarga = usePuede(MODULOS.CONTROL_CARGA);
  const puedeCompra = usePuede(MODULOS.PAGO_PROVEEDOR);
  const modalVenta = useModal();
  const modalCompra = useModal();

  const nombre = sesion?.usuario?.nombre?.split(" ")[0];
  const datos = consulta.data;
  const haySecciones = Boolean(
    datos && (datos.porCobrar || datos.porPagar || datos.existencia || datos.noCuadran),
  );

  // A dónde lleva cada sección: al módulo que el rol puede abrir.
  const rutaCobros = puedeVer(MODULOS.COBRO_CLIENTES) ? "/cobros" : "/control-carga";
  const rutaCompras = puedeVer(MODULOS.PAGO_PROVEEDOR) ? "/pagos-proveedor" : "/control-aceite";
  const rutaCuadre = puedeVer(MODULOS.CUADRE_GALONES) ? "/cuadre" : null;

  return (
    <>
      <EncabezadoPagina
        titulo="Pendientes"
        descripcion={
          nombre ? `Hola, ${nombre}. Esto es lo que está abierto hoy.` : "Lo que está abierto hoy."
        }
        acciones={
          (puedeCarga.crear || puedeCompra.crear) && (
            <>
              {puedeCarga.crear && (
                <Boton iconoInicio={<Plus size={16} />} onClick={modalVenta.abrir}>
                  Registrar carga
                </Boton>
              )}
              {puedeCompra.crear && (
                <Boton
                  variante={puedeCarga.crear ? "contorno" : "primario"}
                  iconoInicio={<Plus size={16} />}
                  onClick={modalCompra.abrir}
                >
                  Nueva compra
                </Boton>
              )}
            </>
          )
        }
      />

      <AvisoSinAcceso />

      {consulta.isPending ? (
        <Cargador etiqueta="Cargando los pendientes…" />
      ) : consulta.error ? (
        <Alerta tipo="error" titulo="No se pudieron cargar los pendientes">
          <MensajeError error={consulta.error} />
        </Alerta>
      ) : !haySecciones ? (
        <SinSecciones />
      ) : (
        <Stack sx={{ gap: { xs: 2, md: 2.5 } }}>
          {datos?.noCuadran && datos.noCuadran.lotes > 0 && (
            <NoCuadran seccion={datos.noCuadran} ruta={rutaCuadre} />
          )}

          <Box
            sx={{
              display: "grid",
              gap: { xs: 2, md: 2.5 },
              alignItems: "start",
              gridTemplateColumns: { xs: "1fr", md: "repeat(auto-fit, minmax(300px, 1fr))" },
            }}
          >
            {datos?.porCobrar && (
              <Deudas
                titulo="Por cobrar"
                seccion={datos.porCobrar}
                documento={["venta", "ventas"]}
                contraparte={["cliente", "clientes"]}
                vacio="Ningún cliente tiene saldo pendiente."
                ruta={rutaCobros}
                textoVerTodo={puedeVer(MODULOS.COBRO_CLIENTES) ? "Ver todo en Cobros" : "Ver todo en Despachos"}
              />
            )}
            {datos?.porPagar && (
              <Deudas
                titulo="Por pagar"
                seccion={datos.porPagar}
                documento={["factura", "facturas"]}
                contraparte={["proveedor", "proveedores"]}
                vacio="No hay facturas de proveedores por pagar."
                ruta={rutaCompras}
                textoVerTodo={puedeVer(MODULOS.PAGO_PROVEEDOR) ? "Ver todo en Compras" : "Ver todo en Control de aceite"}
              />
            )}
            {datos?.existencia && <Existencia seccion={datos.existencia} ruta={rutaCuadre} />}
          </Box>
        </Stack>
      )}

      {/* Se montan al abrirlos: cerrados no deben pedir clientes, proveedores ni productos. */}
      {modalVenta.abierto && <ModalNuevaVenta abierto alCerrar={modalVenta.cerrar} />}
      {modalCompra.abierto && <ModalNuevaCompra abierto alCerrar={modalCompra.cerrar} />}
    </>
  );
}

// --- Piezas ----------------------------------------------------------------------

const plural = (n: number, [uno, varios]: readonly [string, string]) => `${n} ${n === 1 ? uno : varios}`;

function haceDias(dias: number) {
  if (dias <= 0) return "de hoy";
  if (dias === 1) return "de ayer";
  return `de hace ${dias} días`;
}

function Seccion({
  titulo,
  cifra,
  aparte,
  nota,
  children,
  pie,
}: {
  titulo: string;
  cifra: string;
  /** Cifra aparte bajo la principal, p. ej. «Aceite: 10 cajas». */
  aparte?: string;
  nota: string;
  children: ReactNode;
  pie?: ReactNode;
}) {
  return (
    <Box
      component="section"
      aria-label={titulo}
      sx={(tema) => ({
        minWidth: 0,
        border: `1px solid ${tema.superficie.borde}`,
        borderRadius: 2,
        bgcolor: "background.paper",
        overflow: "hidden",
      })}
    >
      <Box sx={{ px: 2.25, pt: 2, pb: 1.75, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="h2" component="h2" sx={{ fontSize: 14, color: "text.secondary", fontWeight: 600 }}>
          {titulo}
        </Typography>
        <Typography className="cifras" sx={{ mt: 0.5, fontSize: 24, fontWeight: 600, lineHeight: 1.2 }}>
          {cifra}
        </Typography>
        {aparte && (
          <Typography className="cifras" sx={{ mt: 0.25, fontSize: 13, fontWeight: 500, color: "text.secondary" }}>
            {aparte}
          </Typography>
        )}
        <Typography sx={{ mt: 0.25, fontSize: 13, color: "text.secondary" }}>{nota}</Typography>
      </Box>
      {children}
      {pie}
    </Box>
  );
}

function FilaEnlace({
  ruta,
  principal,
  secundario,
  valor,
  extra,
}: {
  ruta: string | null;
  principal: ReactNode;
  secundario: ReactNode;
  valor?: ReactNode;
  extra?: ReactNode;
}) {
  const contenido = (
    <>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1.5 }}>
          <Typography noWrap sx={{ fontSize: 14, fontWeight: 600, minWidth: 0 }}>
            {principal}
          </Typography>
          {valor && (
            <Typography className="cifras" sx={{ flexShrink: 0, fontSize: 14, fontWeight: 600 }}>
              {valor}
            </Typography>
          )}
        </Stack>
        <Typography sx={{ mt: 0.25, fontSize: 13, lineHeight: 1.45, color: "text.secondary" }}>
          {secundario}
        </Typography>
        {extra}
      </Box>
      {ruta && (
        <Box component="span" sx={{ display: "flex", color: "text.secondary", flexShrink: 0 }}>
          <ChevronRight size={16} aria-hidden />
        </Box>
      )}
    </>
  );

  const estilos = (tema: import("@mui/material").Theme) => ({
    display: "flex",
    alignItems: "center",
    gap: 1.5,
    px: 2.25,
    py: 1.5,
    minHeight: 56,
    color: "text.primary",
    textDecoration: "none",
    borderBottom: `1px solid ${tema.superficie.bordeSuave}`,
    "&:last-of-type": { borderBottom: 0 },
  });

  if (!ruta) {
    return (
      <Box component="li" sx={(tema) => ({ ...estilos(tema), listStyle: "none" })}>
        {contenido}
      </Box>
    );
  }

  return (
    <Box component="li" sx={{ listStyle: "none" }}>
      <Box
        component={Link}
        to={ruta}
        sx={(tema) => ({
          ...estilos(tema),
          borderBottom: 0,
          transition: tema.transitions.create("background-color", { duration: 120 }),
          "&:hover": { bgcolor: "action.hover" },
          "&:focus-visible": { outline: `2px solid ${tema.palette.primary.main}`, outlineOffset: -2 },
        })}
      >
        {contenido}
      </Box>
    </Box>
  );
}

function Lista({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <Box
      component="ul"
      aria-label={etiqueta}
      sx={(tema) => ({
        m: 0,
        p: 0,
        "& > li + li": { borderTop: `1px solid ${tema.superficie.bordeSuave}` },
      })}
    >
      {children}
    </Box>
  );
}

function PieEnlace({ ruta, texto }: { ruta: string; texto: string }) {
  return (
    <Box
      component={Link}
      to={ruta}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.5,
        minHeight: 44,
        px: 2.25,
        borderTop: 1,
        borderColor: "divider",
        fontSize: 13,
        fontWeight: 600,
        color: "primary.main",
        textDecoration: "none",
        "&:hover": { textDecoration: "underline", textUnderlineOffset: 3 },
      }}
    >
      {texto}
      <ChevronRight size={14} aria-hidden />
    </Box>
  );
}

function Vacio({ children }: { children: string }) {
  return (
    <Typography sx={{ px: 2.25, py: 3, fontSize: 14, lineHeight: 1.55, color: "text.secondary" }}>
      {children}
    </Typography>
  );
}

function Deudas({
  titulo,
  seccion,
  documento,
  contraparte,
  vacio,
  ruta,
  textoVerTodo,
}: {
  titulo: string;
  seccion: SeccionDeudas;
  documento: readonly [string, string];
  contraparte: readonly [string, string];
  vacio: string;
  ruta: string;
  textoVerTodo: string;
}) {
  const faltan = seccion.contrapartes - seccion.filas.length;

  return (
    <Seccion
      titulo={titulo}
      cifra={formatearMonto(seccion.total)}
      nota={
        seccion.documentos === 0
          ? "Nada pendiente"
          : `${plural(seccion.documentos, documento)} de ${plural(seccion.contrapartes, contraparte)}`
      }
      pie={seccion.documentos > 0 && <PieEnlace ruta={ruta} texto={faltan > 0 ? `${textoVerTodo} (${faltan} más)` : textoVerTodo} />}
    >
      {seccion.filas.length === 0 ? (
        <Vacio>{vacio}</Vacio>
      ) : (
        <Lista etiqueta={`${titulo}, de mayor a menor saldo`}>
          {seccion.filas.map((fila) => (
            <FilaEnlace
              key={fila.id}
              ruta={ruta}
              principal={fila.nombre}
              valor={formatearMonto(fila.saldo)}
              secundario={`${plural(fila.documentos, documento)} · la más antigua ${haceDias(fila.diasMasAntigua)}`}
            />
          ))}
        </Lista>
      )}
    </Seccion>
  );
}

function Existencia({ seccion, ruta }: { seccion: SeccionExistencia; ruta: string | null }) {
  const faltan = seccion.lotes - seccion.porLote.length;

  return (
    <Seccion
      titulo="Existencia"
      cifra={formatearCantidad(seccion.total, "gal")}
      // Galones (solo productos en galones); lo demás, aparte y solo si hay en existencia.
      aparte={textoOtrasUnidades(seccion.otros)}
      nota={
        seccion.lotes === 0
          ? "No hay producto en existencia"
          : `${plural(seccion.lotes, ["lote", "lotes"])} · ${seccion.porProducto
              .map((p) => `${p.producto} ${formatearCantidad(p.disponible, p.unidad)}`)
              .join(" · ")}`
      }
      pie={ruta && seccion.lotes > 0 && (
        <PieEnlace ruta={ruta} texto={faltan > 0 ? `Ver todo en Cuadre (${faltan} más)` : "Ver todo en Cuadre"} />
      )}
    >
      {seccion.porLote.length === 0 ? (
        <Vacio>Todos los lotes están despachados.</Vacio>
      ) : (
        <Lista etiqueta="Lotes con existencia, del más antiguo al más nuevo">
          {seccion.porLote.map((lote) => (
            <FilaEnlace
              key={lote.loteId}
              ruta={ruta}
              principal={`${lote.producto ?? "Producto"} · Factura ${lote.numeroFactura ?? "s/n"}`}
              secundario={`${lote.proveedor ?? "Sin proveedor"} · ${formatearFecha(lote.fecha)}`}
              extra={
                <Box sx={{ mt: 1 }}>
                  <Box
                    role="meter"
                    aria-label={`Disponible del lote`}
                    aria-valuemin={0}
                    aria-valuemax={lote.comprada}
                    aria-valuenow={lote.disponible}
                    aria-valuetext={`${formatearCantidad(lote.disponible, lote.unidad)} de ${formatearCantidad(lote.comprada, lote.unidad)}`}
                    sx={(tema) => ({
                      height: 6,
                      borderRadius: 999,
                      bgcolor: tema.superficie.bordeSuave,
                      overflow: "hidden",
                    })}
                  >
                    <Box
                      sx={{
                        height: "100%",
                        width: `${Math.min(100, Math.max(0, lote.porcentajeDisponible))}%`,
                        borderRadius: 999,
                        bgcolor: "primary.main",
                      }}
                    />
                  </Box>
                  <Typography className="cifras" sx={{ mt: 0.5, fontSize: 12.5, color: "text.secondary" }}>
                    {formatearCantidad(lote.disponible, lote.unidad)} de {formatearCantidad(lote.comprada, lote.unidad)}
                  </Typography>
                </Box>
              }
            />
          ))}
        </Lista>
      )}
    </Seccion>
  );
}

function NoCuadran({ seccion, ruta }: { seccion: SeccionNoCuadran; ruta: string | null }) {
  return (
    <Box
      component="section"
      aria-label="Lotes que no cuadran"
      sx={(tema) => ({
        border: `1px solid ${tema.palette.warning.main}`,
        borderRadius: 2,
        bgcolor: tema.palette.mode === "light" ? tema.palette.warning[50] : "rgba(250, 180, 60, 0.08)",
        overflow: "hidden",
      })}
    >
      <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 2.25, pt: 1.75, pb: 1 }}>
        <Box component="span" sx={{ display: "flex", color: "warning.main" }}>
          <TriangleAlert size={18} aria-hidden />
        </Box>
        <Typography variant="h2" component="h2" sx={{ fontSize: 15 }}>
          {seccion.lotes === 1 ? "1 lote no cuadra" : `${seccion.lotes} lotes no cuadran`}
        </Typography>
      </Stack>
      <Typography sx={{ px: 2.25, pb: 1, fontSize: 13, color: "text.secondary", maxWidth: "70ch" }}>
        Lo comprado no coincide con lo vendido más lo disponible: la existencia se movió fuera del registro de ventas.
      </Typography>
      <Lista etiqueta="Lotes que no cuadran">
        {seccion.filas.map((lote) => (
          <FilaEnlace
            key={lote.loteId}
            ruta={ruta}
            principal={`${lote.producto ?? "Producto"} · Factura ${lote.numeroFactura ?? "s/n"}`}
            secundario={`${lote.proveedor ?? "Sin proveedor"} · ${formatearFecha(lote.fecha)}`}
            valor={`${lote.diferencia > 0 ? "Faltan" : "Sobran"} ${formatearCantidad(Math.abs(lote.diferencia), lote.unidad)}`}
          />
        ))}
      </Lista>
    </Box>
  );
}

/** El rol no ve ninguna sección: al menos, sus accesos. */
function SinSecciones() {
  const { puedeVer } = usePermisos();
  const modulos = NAVEGACION.filter((entrada) => puedeVer(entrada.modulo));

  if (modulos.length === 0) {
    return (
      <Typography sx={{ py: 4, fontSize: 14, color: "text.secondary" }}>
        Tu rol todavía no tiene módulos asignados. Pide al administrador que configure tus permisos.
      </Typography>
    );
  }

  return (
    <Seccion titulo="Tus módulos" cifra={plural(modulos.length, ["módulo", "módulos"])} nota="Tu rol no tiene pendientes que mostrar aquí.">
      <Lista etiqueta="Tus módulos">
        {modulos.map((entrada) => (
          <FilaEnlace key={entrada.modulo} ruta={entrada.ruta} principal={entrada.etiqueta} secundario={entrada.descripcion} />
        ))}
      </Lista>
    </Seccion>
  );
}
