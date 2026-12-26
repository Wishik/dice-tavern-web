/**
 * Estado de la campaña que ve la hoja del jugador (Sistema de carga v1.5): descanso en marcha y clima.
 * Lo pone la pantalla de la partida; sin partida, `descanso` es undefined (no se comprueba nada).
 */
export type EstadoDescanso = 'ninguno' | 'corto' | 'largo' | 'pausa';
let actual: { descanso?: EstadoDescanso; clima?: string } = {};
const oyentes = new Set<() => void>();
export const campanaActual = () => actual;
export function ponerCampana(c: { descanso?: EstadoDescanso; clima?: string }) { actual = c; oyentes.forEach((f) => f()); }
export const escucharCampana = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
/** ¿Hay un descanso en marcha (no en pausa)? undefined = la hoja no está en una campaña. */
export const descansoEnMarcha = (): boolean | undefined => (actual.descanso === undefined ? undefined : actual.descanso === 'corto' || actual.descanso === 'largo');
export const esPequena = (tamano?: string) => /^peque/i.test(tamano ?? '');
