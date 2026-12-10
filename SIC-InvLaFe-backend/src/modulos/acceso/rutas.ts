import { Router } from "express";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { limitarIntentos } from "../../middleware/limite-intentos.js";
import {
  getSesion,
  postCambiarContrasena,
  postComprobarEnlace,
  postIniciarSesion,
  postRecuperarContrasena,
  postRestablecerContrasena,
} from "./controlador.js";

/**
 * Rutas de acceso: las que hacen falta para entrar y para poder empezar a
 * trabajar, antes de tener permiso sobre ningún módulo.
 *
 * `iniciar-sesion` va **sin autenticación**, por motivos evidentes, y existe
 * únicamente para el login por nombre de usuario: quien entra con su correo
 * sigue hablando directamente con Supabase desde el navegador, así que ese
 * camino funciona aunque este servidor esté caído.
 *
 * La recuperación por correo (`recuperar-contrasena`, `comprobar-enlace` y
 * `restablecer-contrasena`) también va sin sesión: es para quien no puede
 * entrar. Cada una con su propio límite de intentos.
 *
 * `cambiar-contrasena` sí exige sesión, pero ningún permiso: es una acción
 * sobre uno mismo.
 */
export const rutasAcceso: Router = Router();

// 10 intentos cada 5 minutos por IP. Da margen de sobra a quien se equivoca
// tecleando y corta en seco la prueba automatizada de contraseñas.
rutasAcceso.post(
  "/iniciar-sesion",
  limitarIntentos({ maximo: 10, ventanaMs: 5 * 60 * 1000 }),
  postIniciarSesion,
);

// Pocos: cada petición puede acabar en un correo.
rutasAcceso.post(
  "/recuperar-contrasena",
  limitarIntentos({ maximo: 5, ventanaMs: 15 * 60 * 1000 }),
  postRecuperarContrasena,
);

// Cada una con su propio contador: recargar la pantalla del enlace no debe
// gastar los intentos de guardar la contraseña. El token tiene 256 bits, así
// que el límite no protege contra adivinarlo, sino contra el abuso.
rutasAcceso.post(
  "/comprobar-enlace",
  limitarIntentos({ maximo: 30, ventanaMs: 15 * 60 * 1000 }),
  postComprobarEnlace,
);
rutasAcceso.post(
  "/restablecer-contrasena",
  limitarIntentos({ maximo: 20, ventanaMs: 15 * 60 * 1000 }),
  postRestablecerContrasena,
);

rutasAcceso.post("/cambiar-contrasena", exigirAutenticacion, postCambiarContrasena);

rutasAcceso.get("/sesion", exigirAutenticacion, getSesion);
