import { alpha, Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { ArrowDown, ArrowLeft, ArrowUp, Ellipsis, Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import {
  BARRA_PREDETERMINADA,
  HUECOS_BARRA_INFERIOR,
  resolverBarra,
  type ClaveDestino,
  type DestinoBarra,
} from "../app/navegacion";

interface Props {
  /** Inicio y los módulos que el rol puede ver, en el orden del menú. */
  disponibles: readonly DestinoBarra[];
  /** La barra tal como se ve ahora. */
  actual: readonly DestinoBarra[];
  alGuardar: (destinos: ClaveDestino[]) => void;
  alRestaurar: () => void;
  alVolver: () => void;
  /** Mensaje para el aviso en voz alta que comparte con la hoja «Más». */
  anunciar: (mensaje: string) => void;
}

/**
 * Elegir y ordenar los accesos de la barra inferior.
 *
 * Para ordenar hay botones de subir y bajar en lugar de arrastrar: arrastrar
 * es impreciso con el dedo y no existe con teclado ni con lector de pantalla.
 * Nada se aplica hasta «Guardar»; salir con «Volver» descarta el borrador.
 */
export function PersonalizarBarra({ disponibles, actual, alGuardar, alRestaurar, alVolver, anunciar }: Props) {
  const [borrador, setBorrador] = useState<DestinoBarra[]>(() => [...actual]);
  const [confirmando, setConfirmando] = useState(false);
  const [enfocar, setEnfocar] = useState<string | null>(null);
  const controles = useRef(new Map<string, HTMLElement>());
  const idTitulo = useId();
  const idEnBarra = useId();
  const idDisponibles = useId();
  const idLleno = useId();

  const registrar = (clave: string) => (elemento: HTMLElement | null) => {
    if (elemento) controles.current.set(clave, elemento);
    else controles.current.delete(clave);
  };

  // El foco se coloca después de pintar, cuando el control ya está en su sitio.
  useEffect(() => {
    if (!enfocar) return;
    controles.current.get(enfocar)?.focus();
    setEnfocar(null);
  }, [enfocar]);

  // Se compara por clave: la barra vuelve a crear los objetos en cada render.
  const lleno = borrador.length >= HUECOS_BARRA_INFERIOR;
  const enBorrador = new Set(borrador.map((destino) => destino.clave));
  const fuera = disponibles.filter((destino) => !enBorrador.has(destino.clave));
  const cambiado =
    borrador.length !== actual.length || borrador.some((destino, i) => destino.clave !== actual[i]?.clave);
  const predeterminada = resolverBarra(BARRA_PREDETERMINADA, disponibles);

  function mover(indice: number, paso: -1 | 1) {
    const destino = borrador[indice];
    const nuevo = indice + paso;
    if (!destino || nuevo < 0 || nuevo >= borrador.length) return;
    const siguiente = [...borrador];
    siguiente.splice(indice, 1);
    siguiente.splice(nuevo, 0, destino);
    setBorrador(siguiente);
    // Sigue en el mismo botón; si ya no se puede seguir en esa dirección, al otro.
    const enBorde = nuevo === 0 || nuevo === siguiente.length - 1;
    const mismo = paso === -1 ? "subir" : "bajar";
    const otro = paso === -1 ? "bajar" : "subir";
    setEnfocar(`${destino.clave}:${enBorde ? otro : mismo}`);
    anunciar(`${destino.etiqueta}, posición ${nuevo + 1} de ${siguiente.length}.`);
  }

  function quitar(indice: number) {
    const destino = borrador[indice];
    if (!destino) return;
    const siguiente = borrador.filter((_, i) => i !== indice);
    setBorrador(siguiente);
    // El foco pasa a la fila que ocupa su lugar, o a la anterior.
    const vecino = siguiente[indice] ?? siguiente[indice - 1];
    setEnfocar(vecino ? `${vecino.clave}:quitar` : `${destino.clave}:agregar`);
    anunciar(`${destino.etiqueta} se quitó de la barra. Quedan ${siguiente.length} de ${HUECOS_BARRA_INFERIOR}.`);
  }

  function agregar(destino: DestinoBarra) {
    if (lleno) {
      anunciar("La barra está llena. Quita uno para agregar otro.");
      return;
    }
    const siguiente = [...borrador, destino];
    setBorrador(siguiente);
    // Se sigue en la lista de disponibles, para agregar otro sin volver a buscar.
    const restantes = fuera.filter((d) => d.clave !== destino.clave);
    const indice = fuera.findIndex((d) => d.clave === destino.clave);
    const vecino = restantes[indice] ?? restantes[indice - 1];
    setEnfocar(vecino ? `${vecino.clave}:agregar` : `${destino.clave}:quitar`);
    anunciar(`${destino.etiqueta} se agregó en la posición ${siguiente.length} de ${HUECOS_BARRA_INFERIOR}.`);
  }

  function restaurar() {
    alRestaurar();
    setBorrador(predeterminada);
    setConfirmando(false);
    // «Guardar» queda deshabilitado (no hay cambios): el foco vuelve al botón de origen.
    setEnfocar("accion:restaurar");
    anunciar("Se restauró la barra predeterminada.");
  }

  return (
    <Stack sx={{ height: "100%", minHeight: 0 }} aria-labelledby={idTitulo} role="region">
      <Stack
        direction="row"
        sx={{ alignItems: "center", gap: 0.5, flexShrink: 0, px: 1, pt: "max(8px, env(safe-area-inset-top))", pb: 0.5 }}
      >
        <IconButton aria-label="Volver a más módulos" onClick={alVolver} sx={{ width: 44, height: 44 }}>
          <ArrowLeft size={20} />
        </IconButton>
        <Typography id={idTitulo} variant="h2" component="h2" sx={{ fontSize: 17 }}>
          Personalizar barra
        </Typography>
      </Stack>

      <Box className="custom-scrollbar" sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 2, pb: 2 }}>
        <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2 }}>
          <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: "text.secondary" }}>
            Elige {HUECOS_BARRA_INFERIOR} accesos. «Más» va siempre al final.
          </Typography>
          <Typography className="cifras" sx={{ flexShrink: 0, fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
            {borrador.length} de {HUECOS_BARRA_INFERIOR}
          </Typography>
        </Stack>

        <VistaPrevia destinos={borrador} />

        <TituloLista id={idEnBarra}>En la barra</TituloLista>
        {borrador.length === 0 ? (
          <Typography sx={{ px: 0.5, py: 1.5, fontSize: 14, color: "text.secondary" }}>
            La barra está vacía. Agrega al menos un acceso.
          </Typography>
        ) : (
          <Lista etiquetadaPor={idEnBarra}>
            {borrador.map((destino, i) => (
              <Fila key={destino.clave} destino={destino} posicion={i + 1}>
                <IconButton
                  ref={registrar(`${destino.clave}:subir`)}
                  aria-label={`Subir ${destino.etiqueta}`}
                  disabled={i === 0}
                  onClick={() => mover(i, -1)}
                  sx={{ width: 44, height: 44 }}
                >
                  <ArrowUp size={18} />
                </IconButton>
                <IconButton
                  ref={registrar(`${destino.clave}:bajar`)}
                  aria-label={`Bajar ${destino.etiqueta}`}
                  disabled={i === borrador.length - 1}
                  onClick={() => mover(i, 1)}
                  sx={{ width: 44, height: 44 }}
                >
                  <ArrowDown size={18} />
                </IconButton>
                <Button
                  ref={registrar(`${destino.clave}:quitar`)}
                  aria-label={`Quitar ${destino.etiqueta} de la barra`}
                  onClick={() => quitar(i)}
                  color="inherit"
                  startIcon={<Minus size={16} />}
                  sx={{ minHeight: 44, px: 1.25 }}
                >
                  Quitar
                </Button>
              </Fila>
            ))}
          </Lista>
        )}

        <TituloLista id={idDisponibles}>Disponibles</TituloLista>
        {lleno && fuera.length > 0 && (
          <Typography id={idLleno} sx={{ px: 0.5, pb: 1, fontSize: 13, color: "text.secondary" }}>
            Quita uno para agregar otro.
          </Typography>
        )}
        {fuera.length === 0 ? (
          <Typography sx={{ px: 0.5, py: 1.5, fontSize: 14, color: "text.secondary" }}>
            Todos los accesos a los que tienes permiso ya están en la barra.
          </Typography>
        ) : (
          <Lista etiquetadaPor={idDisponibles}>
            {fuera.map((destino) => (
              <Fila key={destino.clave} destino={destino}>
                <Button
                  ref={registrar(`${destino.clave}:agregar`)}
                  aria-label={`Agregar ${destino.etiqueta} a la barra`}
                  // Deshabilitado sin salir del recorrido con Tab: así el
                  // lector puede llegar y oír por qué no se puede.
                  aria-disabled={lleno || undefined}
                  aria-describedby={lleno ? idLleno : undefined}
                  onClick={() => agregar(destino)}
                  color="primary"
                  startIcon={<Plus size={16} />}
                  sx={{
                    minHeight: 44,
                    px: 1.25,
                    "&[aria-disabled='true']": { color: "text.disabled", cursor: "not-allowed" },
                  }}
                >
                  Agregar
                </Button>
              </Fila>
            ))}
          </Lista>
        )}

        <Button
          ref={registrar("accion:restaurar")}
          color="inherit"
          startIcon={<RotateCcw size={16} />}
          aria-expanded={confirmando}
          onClick={() => {
            setConfirmando(true);
            setEnfocar("confirmar:restaurar");
          }}
          sx={{ mt: 2.5, minHeight: 44, px: 1.25, color: "text.secondary" }}
        >
          Restaurar barra predeterminada
        </Button>

        {confirmando && (
          <Box
            role="group"
            aria-label="Confirmar restauración"
            sx={(tema) => ({
              mt: 1,
              p: 2,
              borderRadius: 2,
              border: `1px solid ${tema.superficie.borde}`,
              bgcolor: alpha(tema.palette.primary.main, tema.palette.mode === "light" ? 0.05 : 0.1),
            })}
          >
            <Typography sx={{ fontSize: 14, lineHeight: 1.5 }}>
              ¿Volver a {listaLegible(predeterminada.map((d) => d.etiqueta))}? Se descartan los cambios que hiciste aquí.
            </Typography>
            <Stack direction="row" sx={{ mt: 1.5, gap: 1, justifyContent: "flex-end" }}>
              <Button
                ref={registrar("confirmar:cancelar")}
                color="inherit"
                onClick={() => {
                  setConfirmando(false);
                  setEnfocar("accion:restaurar");
                }}
                sx={{ minHeight: 44 }}
              >
                Cancelar
              </Button>
              <Button
                ref={registrar("confirmar:restaurar")}
                variant="contained"
                onClick={restaurar}
                sx={{ minHeight: 44 }}
              >
                Restaurar
              </Button>
            </Stack>
          </Box>
        )}
      </Box>

      <Stack
        direction="row"
        sx={{
          flexShrink: 0,
          gap: 1,
          borderTop: 1,
          borderColor: "divider",
          px: 2,
          pt: 1.5,
          pb: "max(12px, env(safe-area-inset-bottom))",
          "& > *": { flex: 1 },
        }}
      >
        <Button
          variant="contained"
          disabled={!cambiado || borrador.length === 0}
          onClick={() => alGuardar(borrador.map((d) => d.clave))}
          sx={{ minHeight: 48 }}
        >
          {borrador.length === 0 ? "Agrega al menos un acceso" : cambiado ? "Guardar" : "Sin cambios"}
        </Button>
      </Stack>
    </Stack>
  );
}

function listaLegible(partes: string[]) {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}

function TituloLista({ id, children }: { id: string; children: string }) {
  return (
    <Typography id={id} component="h3" sx={{ mt: 2.5, mb: 0.75, px: 0.5, fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
      {children}
    </Typography>
  );
}

function Lista({ etiquetadaPor, children }: { etiquetadaPor: string; children: React.ReactNode }) {
  return (
    <Box
      component="ul"
      aria-labelledby={etiquetadaPor}
      sx={(tema) => ({
        m: 0,
        p: 0,
        listStyle: "none",
        border: `1px solid ${tema.superficie.borde}`,
        borderRadius: 2,
        overflow: "hidden",
        "& > li + li": { borderTop: `1px solid ${tema.superficie.bordeSuave}` },
      })}
    >
      {children}
    </Box>
  );
}

function Fila({
  destino,
  posicion,
  children,
}: {
  destino: DestinoBarra;
  posicion?: number;
  children: React.ReactNode;
}) {
  return (
    <Stack component="li" direction="row" sx={{ alignItems: "center", gap: 1, minHeight: 56, pl: 1.5, pr: 0.5 }}>
      {posicion !== undefined && (
        <Typography className="cifras" aria-hidden sx={{ width: 14, fontSize: 13, fontWeight: 600, color: "text.secondary" }}>
          {posicion}
        </Typography>
      )}
      <Box component="span" sx={{ display: "flex", color: "text.secondary" }}>
        <destino.icono size={20} aria-hidden />
      </Box>
      <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 500, lineHeight: 1.3 }}>
        {posicion !== undefined && <Box component="span" sx={visualmenteOculto}>{`${posicion}. `}</Box>}
        {destino.etiqueta}
      </Typography>
      <Stack direction="row" sx={{ alignItems: "center", flexShrink: 0 }}>
        {children}
      </Stack>
    </Stack>
  );
}

const visualmenteOculto = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

/** Cómo va a quedar la barra, con los huecos libres marcados. */
function VistaPrevia({ destinos }: { destinos: readonly DestinoBarra[] }) {
  const huecos = Array.from({ length: HUECOS_BARRA_INFERIOR }, (_, i) => destinos[i] ?? null);
  const descripcion = [...destinos.map((d) => d.etiquetaCorta ?? d.etiqueta), "Más"].join(", ");

  return (
    <Box
      role="img"
      aria-label={`Vista previa de la barra: ${descripcion}.`}
      sx={(tema) => ({
        mt: 2,
        display: "grid",
        gridTemplateColumns: `repeat(${HUECOS_BARRA_INFERIOR + 1}, minmax(0, 1fr))`,
        gap: 0.5,
        p: 0.75,
        borderRadius: 2,
        border: `1px solid ${tema.superficie.borde}`,
        bgcolor: tema.superficie.lateral,
      })}
    >
      {[...huecos, "mas" as const].map((destino, i) => (
        <Stack
          key={destino === "mas" ? "mas" : (destino?.clave ?? `vacio-${i}`)}
          sx={{
            alignItems: "center",
            justifyContent: "center",
            gap: 0.25,
            height: 52,
            borderRadius: 1.5,
            color: "text.secondary",
            border: destino === null ? 1 : 0,
            borderStyle: "dashed",
            borderColor: "divider",
          }}
        >
          {destino === "mas" ? (
            <>
              <Ellipsis size={18} aria-hidden />
              <Typography sx={{ fontSize: 11, lineHeight: 1.2 }}>Más</Typography>
            </>
          ) : destino ? (
            <>
              <destino.icono size={18} aria-hidden />
              <Typography noWrap sx={{ maxWidth: "100%", fontSize: 11, lineHeight: 1.2, color: "text.primary" }}>
                {destino.etiquetaCorta ?? destino.etiqueta}
              </Typography>
            </>
          ) : null}
        </Stack>
      ))}
    </Box>
  );
}
