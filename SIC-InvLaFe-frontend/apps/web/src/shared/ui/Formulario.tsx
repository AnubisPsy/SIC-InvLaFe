import {
  Checkbox,
  FormControlLabel,
  FormHelperText,
  InputAdornment,
  NativeSelect,
  OutlinedInput,
  Typography,
  type InputBaseProps,
  type NativeSelectProps,
  type SxProps,
  type Theme,
} from "@mui/material";
import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { revisarEscrituraDecimal } from "@invlafe/core";
import { useId, useState } from "react";
import { ALTURA_CONTROL } from "./medidas";

export function Etiqueta({
  htmlFor,
  requerido,
  children,
  className,
}: {
  htmlFor?: string;
  requerido?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Typography
      component="label"
      htmlFor={htmlFor}
      className={className}
      sx={{ display: "block", mb: 0.75, fontSize: 13, fontWeight: 500, lineHeight: 1.4, color: "text.primary" }}
    >
      {children}
      {requerido && (
        <>
          <Typography component="span" aria-hidden sx={{ ml: 0.5, fontSize: 13, color: "error.main" }}>
            *
          </Typography>
          <span className="solo-lector"> (obligatorio)</span>
        </>
      )}
    </Typography>
  );
}

/**
 * Envoltorio de campo: etiqueta, control y mensaje de error o ayuda.
 *
 * Genera el `id` y lo enlaza con `htmlFor` y `aria-describedby`, de forma que
 * el lector de pantalla anuncie el error sin que cada formulario tenga que
 * acordarse de cablearlo.
 */
export function Campo({
  etiqueta,
  error,
  ayuda,
  requerido,
  className,
  children,
}: {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  requerido?: boolean;
  className?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const idMensaje = `${id}-mensaje`;
  const mensaje = error ?? ayuda;

  return (
    <div className={className}>
      <Etiqueta htmlFor={id} requerido={requerido}>
        {etiqueta}
      </Etiqueta>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": mensaje ? idMensaje : undefined,
      })}
      {mensaje && (
        <FormHelperText id={idMensaje} error={Boolean(error)} sx={{ mx: 0, mt: 0.75, lineHeight: 1.45 }}>
          {mensaje}
        </FormHelperText>
      )}
    </div>
  );
}

export interface PropsEntrada extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  sx?: SxProps<Theme>;
  /** Texto o icono al final del campo, dentro del borde (p. ej. la unidad). */
  endAdornment?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
}

export function Entrada({
  error = false,
  className,
  sx,
  inputMode,
  enterKeyHint,
  spellCheck,
  ...resto
}: PropsEntrada) {
  return (
    <OutlinedInput
      fullWidth
      error={error}
      className={className}
      sx={[{ height: ALTURA_CONTROL }, ...(Array.isArray(sx) ? sx : [sx])]}
      // OutlinedInput deja en su contenedor lo que no conoce; estos atributos
      // solo sirven en el <input>, donde el celular elige el teclado.
      slotProps={{ input: { inputMode, enterKeyHint, spellCheck } }}
      {...(resto as InputBaseProps)}
    />
  );
}

/**
 * Campo para cantidades, precios y montos. Es de texto con teclado decimal
 * (`inputMode="decimal"`), no `type="number"`: ese tipo deja escribir «e», «-»
 * y «+», y el navegador entrega "" cuando el texto no es un número, así el
 * formulario nunca se entera de lo que la persona ve escrito.
 *
 * Cada tecla o pegado se revisa antes de entrar: lo inválido no llega al
 * campo y debajo aparece el motivo, que se va con la siguiente tecla válida.
 * Acepta coma decimal y pegar montos con separador de miles («1,250.50»).
 * El valor sale normalizado («1250.50»), listo para `parsearNumero`.
 */
export function CampoDecimal({
  etiqueta,
  valor,
  alCambiar,
  error,
  ayuda,
  requerido,
  unidad,
  moneda = false,
  decimales = 2,
  disabled,
  placeholder,
  className,
  inputRef,
}: {
  etiqueta: string;
  valor: string;
  alCambiar: (valor: string) => void;
  error?: string;
  ayuda?: string;
  requerido?: boolean;
  /** Se muestra dentro del campo, al final («gal», «LPS»). */
  unidad?: string;
  /** Es dinero: los avisos muestran los montos con moneda («LPS 9,999,999,999.99»). */
  moneda?: boolean;
  decimales?: number;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const [rechazo, setRechazo] = useState<string | null>(null);

  return (
    <Campo
      etiqueta={etiqueta}
      error={rechazo ?? error}
      ayuda={ayuda}
      requerido={requerido}
      className={className}
    >
      {(props) => (
        <Entrada
          {...props}
          inputRef={inputRef}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={valor}
          error={Boolean(rechazo ?? error)}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(evento) => {
            const revision = revisarEscrituraDecimal(evento.target.value, decimales, { monto: moneda });
            if (revision.valida) {
              setRechazo(null);
              alCambiar(revision.texto);
            } else {
              // El campo es controlado: al no actualizar el estado, React
              // devuelve el texto anterior y el carácter inválido no aparece.
              setRechazo(revision.motivo);
            }
          }}
          onBlur={() => setRechazo(null)}
          endAdornment={
            unidad ? (
              <InputAdornment position="end" sx={{ "& p": { fontSize: 13 } }}>
                {unidad}
              </InputAdornment>
            ) : undefined
          }
          sx={{ "& input": { fontVariantNumeric: "tabular-nums" } }}
        />
      )}
    </Campo>
  );
}

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
}

export interface PropsSelector
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  opciones: readonly OpcionSelector[];
  marcador?: string;
  /**
   * El marcador se puede volver a elegir: en un filtro, «Todos» es una opción
   * más. En un formulario queda deshabilitado (hay que elegir algo).
   */
  marcadorSeleccionable?: boolean;
  error?: boolean;
  sx?: SxProps<Theme>;
}

export function Selector({
  opciones,
  marcador = "Selecciona una opción",
  marcadorSeleccionable = false,
  error = false,
  className,
  sx,
  ...resto
}: PropsSelector) {
  return (
    <NativeSelect
      fullWidth
      error={error}
      className={className}
      // La altura va aquí y no en `input`: NativeSelect copia su propio `sx`
      // sobre el campo interno y borraría el que trajera.
      sx={[{ height: ALTURA_CONTROL }, ...(Array.isArray(sx) ? sx : [sx])]}
      input={<OutlinedInput />}
      {...(resto as NativeSelectProps)}
    >
      <option value="" disabled={!marcadorSeleccionable}>
        {marcador}
      </option>
      {opciones.map((opcion) => (
        <option key={opcion.valor} value={opcion.valor}>
          {opcion.etiqueta}
        </option>
      ))}
    </NativeSelect>
  );
}

export interface PropsAreaTexto
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
  sx?: SxProps<Theme>;
}

export function AreaTexto({ error = false, className, sx, ...resto }: PropsAreaTexto) {
  return (
    <OutlinedInput
      fullWidth
      multiline
      minRows={4}
      error={error}
      className={className}
      sx={sx}
      {...(resto as InputBaseProps)}
    />
  );
}

export function Casilla({
  checked,
  onChange,
  etiqueta,
  disabled,
  className,
  nombreAccesible,
}: {
  checked: boolean;
  onChange: (valor: boolean) => void;
  etiqueta?: ReactNode;
  /** Para casillas sin etiqueta visible, como las de una tabla. */
  nombreAccesible?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <FormControlLabel
      className={className}
      disabled={disabled}
      control={
        <Checkbox
          checked={checked}
          onChange={(evento) => onChange(evento.target.checked)}
          slotProps={nombreAccesible ? { input: { "aria-label": nombreAccesible } } : undefined}
        />
      }
      label={etiqueta}
      sx={{ ml: -1, "& .MuiFormControlLabel-label": { fontSize: 14 } }}
    />
  );
}
