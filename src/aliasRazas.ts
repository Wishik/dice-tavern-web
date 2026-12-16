import alias from './aliasRazas.json';
import type { Personaje } from './types';

/**
 * Nombres antiguos de razas y rasgos (antes de pasar todo al «Manual DnD 2024 adaptado», dic. 2025).
 * Los personajes guardados se pasan solos a los nombres nuevos al abrirlos.
 */
const RAZAS: Record<string, string> = alias.razas;
const RASGOS: Record<string, Record<string, string>> = alias.rasgos;
const GENERICOS: Record<string, string> = alias.genericos;

export const nombreRaza = (n: string) => RAZAS[n] ?? n;
/** Nombre actual de un rasgo de raza (o genérico) para esa raza. */
export const nombreRasgo = (raza: string, n: string) => RASGOS[raza]?.[n] ?? GENERICOS[n] ?? n;

export function migrarRaza(out: Personaje) {
  if (!out.raza) return;
  out.raza = nombreRaza(out.raza);
  const ren = (n: string) => nombreRasgo(out.raza, n);
  const unico = (l: string[]) => [...new Set(l)];
  // Tiefling: los antiguos rasgos «Legado de …» son ahora «Magia tiefling» con el ancestro infernal elegido.
  const legados = (l: string[]) => {
    const leg = l.find((n) => n.startsWith('Legado de '));
    if (out.raza !== 'Tiefling' || !leg) return l;
    out.elecciones = { ...(out.elecciones ?? {}) };
    if (!out.elecciones['raza:legado']?.length) out.elecciones['raza:legado'] = [leg];
    return l.map((n) => (n.startsWith('Legado de ') || n === 'Magia tiefling' ? 'Magia tiefling' : n));
  };
  out.rasgosRaza = unico(legados((out.rasgosRaza ?? []).map(ren)));
  if (out.ocultos?.rasgosRaza) out.ocultos = { ...out.ocultos, rasgosRaza: unico(legados(out.ocultos.rasgosRaza.map(ren))) };
  const clave = (k: string) => (k.startsWith('raza:') ? `raza:${ren(k.slice(5))}` : k);
  if (out.eliminados) out.eliminados = out.eliminados.map(clave);
  if (out.ocultos?.derivados) out.ocultos = { ...out.ocultos, derivados: out.ocultos.derivados.map(clave) };
}
