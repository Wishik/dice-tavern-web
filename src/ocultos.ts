import type { Personaje } from './types';
import { RASGOS_FIJOS } from './fijos';

/**
 * Rasgos que no se guardan en la hoja (los fijos de la raza, los de clase y subclase): se ocultan o se quitan por clave.
 * Claves: «raza:<rasgo>» y «clase:<rasgo>» (nombre del rasgo tal cual sale en los datos).
 * Un rasgo oculto o quitado no existe a todos los efectos; los ocultos se pueden volver a mostrar.
 */
export const claveRaza = (n: string) => `raza:${n}`;
export const claveClase = (n: string) => `clase:${n}`;
export const inactivo = (p: Personaje, clave: string) => !!(p.eliminados?.includes(clave) || p.ocultos?.derivados?.includes(clave));
/** Rasgos fijos de la raza que siguen activos. */
export const fijosRaza = (p: Personaje) => (RASGOS_FIJOS[p.raza] ?? []).filter((n) => !inactivo(p, claveRaza(n)));
export const rasgoClaseActivo = (p: Personaje, n: string) => !inactivo(p, claveClase(n));
/** ¿Hay algo oculto? (para el botón «Ocultos»). */
export const numOcultos = (p: Personaje) => (p.ocultos?.dotes?.length ?? 0) + (p.ocultos?.rasgos?.length ?? 0) + (p.ocultos?.rasgosRaza?.length ?? 0) + (p.ocultos?.derivados?.length ?? 0);
