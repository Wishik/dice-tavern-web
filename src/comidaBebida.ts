import type { AvisoTS, ClaseComida, DetalleEstado, DiaComida, EfectoBebida, Personaje } from './types';
import { CLASES_COMIDA, EFECTOS_BEBIDA, NOMBRE_EFECTO_BEBIDA, bebidaDe, malEstado } from './estadosBase';

/**
 * Comida y bebida automáticas (Sistema de carga v1.5). Trabaja sobre los estados del personaje
 * (estados, estadosDetalle, agotamiento y PG temporales: lo que el DM también puede guardar).
 * Claves de estadosDetalle que no son estados: «_dm» (TS pendientes del DM) y «_dia» (lo comido y bebido hoy).
 */
type P = Pick<Personaje, 'estados' | 'agotamiento' | 'pg'> & { estadosDetalle?: Personaje['estadosDetalle'] };

const det = (p: P) => (p.estadosDetalle ??= {});
const id36 = () => Math.random().toString(36).slice(2, 9);
/** Pone (o renueva) un estado con su detalle. */
export function ponerEstado(p: P, id: string, d: DetalleEstado) {
  if (!p.estados.includes(id)) p.estados = [...p.estados, id];
  det(p)[id] = { modo: 'inf', ...d };
}
/** Quita un estado (y los niveles de Agotamiento que dio). */
export function quitarEstado(p: P, id: string) {
  const d = det(p)[id];
  if (d?.agot) p.agotamiento = Math.max(0, (p.agotamiento ?? 0) - d.agot);
  p.estados = p.estados.filter((e) => e !== id);
  delete det(p)[id];
}
/** Lo comido y bebido desde el último Amanecer. */
export const diaDe = (p: P): DiaComida => det(p)._dia?.dia ?? { comidas: [], bebido: 0 };
const ponerDia = (p: P, d: DiaComida) => { det(p)._dia = { dia: d }; };
/** TS pendientes del DM. */
export const pendientes = (p: { estadosDetalle?: Personaje['estadosDetalle'] }): AvisoTS[] => p.estadosDetalle?._dm?.pend ?? [];
/** Añade una TS para el DM (Superada / Fallada). */
export const pedirTS = (p: P, a: Omit<AvisoTS, 'id'>) => ponerPend(p, [...pendientes(p), { id: id36(), ...a }]);
const ponerPend = (p: P, l: AvisoTS[]) => { if (l.length) det(p)._dm = { pend: l }; else delete det(p)._dm; };

const ORDINAL = ['1.ª', '2.ª', '3.ª', '4.ª', '5.ª', '6.ª', '7.ª', '8.ª', '9.ª'];
/** Aplica el estado de una comida (sustituye al anterior) y la apunta para la media del día. Devuelve el texto para el historial. */
export function comer(p: P, nombre: string, clase: ClaseComida, puntos = CLASES_COMIDA[clase].puntos, mala = false): string {
  const c = CLASES_COMIDA[clase];
  // Una comida normal vuelve la CD de la comida en mal estado a la de siempre (Катя 30-dic).
  if (!mala) delete det(p)._malSeguidas;
  ponerEstado(p, 'comida', { clase, descansos: 0, ...(c.ventaja ? { ventaja: true } : {}), fuente: nombre });
  const d = diaDe(p);
  ponerDia(p, { ...d, comidas: [...d.comidas, { nombre, puntos }] });
  return `ha comido ${nombre} (${ORDINAL[d.comidas.length] ?? `${d.comidas.length + 1}.ª`} comida del día)`;
}
/** Quiere comer algo en mal estado: el DM resuelve la TS (6 días o más: falla sola). Devuelve el texto. */
export function comerMalEstado(p: P, nombre: string, quien: string, dias: number): string {
  const m = malEstado(dias);
  // Comidas en mal estado seguidas: +2 a la CD por cada una de antes (Катя 30-dic); una comida normal lo reinicia.
  const seguidas = det(p)._malSeguidas?.contador ?? 0;
  det(p)._malSeguidas = { contador: seguidas + 1 };
  if (m.cd === null) {
    fallarMalEstado(p, nombre, m.puntos);
    // El DM también ve la ventana, aunque no haya TS (Катя 30-dic).
    ponerPend(p, [...pendientes(p), { id: id36(), tipo: 'malEstado', cd: null, noTira: 'podrida', comida: nombre, puntos: m.puntos, texto: `${quien} ha comido ${nombre} podrida: Intoxicado +${m.puntos} (sin TS)` }]);
    return `ha comido ${nombre} podrida: Intoxicado +${m.puntos}`;
  }
  const cd = m.cd + 2 * seguidas;
  const extra = seguidas ? ` (+${2 * seguidas} por ${seguidas === 1 ? '1 comida' : `${seguidas} comidas`} en mal estado seguidas)` : '';
  ponerPend(p, [...pendientes(p), { id: id36(), tipo: 'malEstado', cd, comida: nombre, puntos: m.puntos, texto: `${quien} quiere comer ${nombre} en mal estado (${dias} ${dias === 1 ? 'día' : 'días'}): TS de CON CD ${cd}${extra}` }]);
  return `quiere comer ${nombre} en mal estado (TS de CON CD ${cd}, la resuelve el DM)`;
}
function fallarMalEstado(p: P, nombre: string, puntos: number) {
  const d = diaDe(p);
  ponerDia(p, { ...d, comidas: [...d.comidas, { nombre: `${nombre} (en mal estado)`, puntos: -1 }] });
  ponerEstado(p, 'intoxicado', { puntos: (det(p).intoxicado?.puntos ?? 0) + puntos });
}

export const contadorAlcohol = (p: { estadosDetalle?: Personaje['estadosDetalle'] }) => p.estadosDetalle?.alcohol?.contador ?? 0;
/**
 * Beber 1 uso (o 2, si es sin alcohol durante un descanso). `pg`: lo que ha salido en el dado de Vigorizado.
 * Aplica los efectos como estados (beber lo mismo los renueva), suma el Grado al contador de alcohol,
 * cuenta la hidratación y deja al DM las TS de Ebrio (3+) e Inconsciente (6+). Devuelve lo que ha pasado.
 */
export function beber(p: P, nombre: string, quien: string, usos = 1, pg?: number): string[] {
  const b = bebidaDe(nombre);
  const out: string[] = [];
  for (const ef of b?.efectos ?? []) {
    if (ef === 'vigorizado') {
      const v = pg ?? 0;
      ponerEstado(p, ef, { fuente: nombre, pg: v });
      p.pg = { ...p.pg, temp: Math.max(p.pg.temp ?? 0, v) };
      out.push(`Vigorizado: ${v} PG temporales (no se suman: se queda el valor más alto)`);
    } else { ponerEstado(p, ef, { fuente: nombre }); out.push(NOMBRE_EFECTO_BEBIDA[ef]); }
  }
  const grado = b?.grado ?? 0;
  if (grado > 0) {
    const c = contadorAlcohol(p) + grado;
    ponerEstado(p, 'alcohol', { ...(det(p).alcohol ?? {}), contador: c });
    out.push(`Alcohol ${c}`);
    let pend = pendientes(p).filter((x) => x.tipo !== 'ebrio' && x.tipo !== 'inconsciente');
    if (c >= 3 && !p.estados.includes('ebrio')) pend = [...pend, { id: id36(), tipo: 'ebrio', cd: 8 + c, texto: `${quien}: contador de alcohol ${c}. TS de CON CD ${8 + c} para no quedar Ebrio` }];
    if (c >= 6 && !det(p).alcohol?.inc) pend = [...pend, { id: id36(), tipo: 'inconsciente', cd: 8 + c, texto: `${quien}: contador de alcohol ${c}. TS de CON CD ${8 + c} para no quedar Inconsciente` }];
    ponerPend(p, pend);
  } else {
    const d = diaDe(p);
    ponerDia(p, { ...d, bebido: d.bebido + usos });
  }
  return out;
}
/** El DM marca el contador de alcohol a mano (Ebrio se quita bajo 3; Inconsciente por el alcohol, bajo 6; a 0 se quita). */
export function cambiarAlcohol(p: P, n: number) {
  const c = Math.max(0, n);
  if (c < 3 && p.estados.includes('ebrio')) quitarEstado(p, 'ebrio');
  if (c <= 0) { quitarEstado(p, 'alcohol'); ponerPend(p, pendientes(p).filter((x) => x.tipo !== 'ebrio' && x.tipo !== 'inconsciente')); return; }
  const a = { ...(det(p).alcohol ?? {}), contador: c };
  if (c < 6) delete a.inc;
  ponerEstado(p, 'alcohol', a);
}
/** El DM resuelve una TS pendiente. Devuelve el texto para el historial. */
export function resolverAviso(p: P, id: string, superada: boolean): string {
  const a = pendientes(p).find((x) => x.id === id);
  ponerPend(p, pendientes(p).filter((x) => x.id !== id));
  if (!a) return '';
  if (a.tipo === 'ebrio') { if (!superada) ponerEstado(p, 'ebrio', { causa: 'Alcohol' }); return superada ? 'supera la TS contra Ebrio' : 'falla la TS: queda Ebrio'; }
  if (a.tipo === 'inconsciente') { if (!superada) det(p).alcohol = { ...(det(p).alcohol ?? { modo: 'inf' }), inc: true }; return superada ? 'supera la TS contra Inconsciente' : 'falla la TS: queda Inconsciente por el alcohol'; }
  if (a.tipo === 'clima') {
    // Катя 30-dic: superada → acumulado +1; fallada → Agotamiento (calor/frío) +1 y el acumulado no cambia.
    if (superada) { det(p)._clima = { ...(det(p)._clima ?? {}), contador: (det(p)._clima?.contador ?? 0) + 1 }; return `supera la TS de clima (${a.clima === 'calor' ? 'calor' : 'frío'})`; }
    const k = a.clima === 'calor' ? 'calor' : 'frio';
    det(p)._agot = { ...(det(p)._agot ?? {}), [k]: (det(p)._agot?.[k] ?? 0) + 1 };
    p.agotamiento = (p.agotamiento ?? 0) + 1;
    return `falla la TS de clima: Agotamiento (${a.clima === 'calor' ? 'calor' : 'frío'}) +1`;
  }
  if (superada) { comer(p, `${a.comida} (en mal estado)`, 'pobre', undefined, true); return `supera la TS: ${a.comida} cuenta como comida Pobre`; }
  fallarMalEstado(p, a.comida ?? 'comida', a.puntos ?? 1);
  return `falla la TS: Intoxicado +${a.puntos ?? 1}`;
}
/**
 * TS de clima: «No tira» (aclimatado). Cuenta como superada y el acumulado vuelve a 0. El Agotamiento de clima NO se quita solo:
 * el DM elige cuál quitar (frío, calor, los dos o ninguno) (Катя 30-dic tarde).
 */
export function noTiraAviso(p: P, id: string, quitar: { frio?: boolean; calor?: boolean } = {}): string {
  const a = pendientes(p).find((x) => x.id === id);
  ponerPend(p, pendientes(p).filter((x) => x.id !== id));
  if (!a || a.tipo !== 'clima') return '';
  det(p)._clima = { ...(det(p)._clima ?? {}), contador: 0 };
  const quitado: string[] = [];
  for (const k of ['frio', 'calor'] as const) {
    const n = det(p)._agot?.[k] ?? 0;
    if (!quitar[k] || !n) continue;
    p.agotamiento = Math.max(0, (p.agotamiento ?? 0) - n);
    det(p)._agot = { ...det(p)._agot, [k]: 0 };
    quitado.push(`Agotamiento (${k === 'calor' ? 'calor' : 'frío'}) −${n}`);
  }
  return `no tira la TS de clima${quitado.length ? `: se quita ${quitado.join(', ')}` : ''}`;
}
/** El DM sube o baja los puntos de Intoxicado (0 = se quita). */
export function cambiarIntoxicado(p: P, n: number) { if (n <= 0) quitarEstado(p, 'intoxicado'); else ponerEstado(p, 'intoxicado', { puntos: n }); }

/** Ventajas que se gastan con la primera tirada: contra el Agotamiento (comida), el miedo (Coraje), una enfermedad (Protegido), TS de SAB/CAR. */
export type Ventaja = 'agotamiento' | 'miedo' | 'enfermedad' | 'SAB' | 'CAR';
export function gastarVentaja(p: P, v: Ventaja) {
  if (v === 'agotamiento' && det(p).comida?.ventaja) det(p).comida = { ...det(p).comida, ventaja: false };
  const ef: EfectoBebida | null = v === 'miedo' ? 'coraje' : v === 'enfermedad' ? 'protegido' : v === 'SAB' ? 'lucidez' : v === 'CAR' ? 'encanto' : null;
  if (ef && p.estados.includes(ef)) quitarEstado(p, ef);
}
/** Líneas extra de salvación que salen por los estados (con su ventaja). */
export function lineasSalvacion(p: { estados: string[]; estadosDetalle?: Personaje['estadosDetalle'] }): { id: Ventaja; texto: string; atr: 'CON' | 'SAB'; por: string }[] {
  const d = p.estadosDetalle ?? {};
  const out: { id: Ventaja; texto: string; atr: 'CON' | 'SAB'; por: string }[] = [];
  if (p.estados.includes('comida') && d.comida?.ventaja) out.push({ id: 'agotamiento', texto: 'TS contra el Agotamiento (CON)', atr: 'CON', por: CLASES_COMIDA[d.comida.clase ?? 'noble'].estado });
  if (p.estados.includes('coraje')) out.push({ id: 'miedo', texto: 'TS contra el miedo', atr: 'SAB', por: `Coraje (${d.coraje?.fuente ?? 'bebida'})` });
  if (p.estados.includes('protegido')) out.push({ id: 'enfermedad', texto: 'TS contra una enfermedad (CON)', atr: 'CON', por: `Protegido (${d.protegido?.fuente ?? 'bebida'})` });
  return out;
}

/**
 * Al terminar un descanso (de cualquier tipo, efectivo o no): avanza la comida (se quita al 2.º descanso), se pierden su ventaja
 * y los efectos de bebida (Vigorizado: los PG temporales que queden). `intox`: puntos de Intoxicado que quita; `alcohol`: −3 o a 0.
 */
export function finDescanso(p: P, o: { intox: number; alcohol: 'nada' | 'menos3' | 'cero' }): string[] {
  const out: string[] = [];
  const com = det(p).comida;
  if (p.estados.includes('comida') && com) {
    const n = (com.descansos ?? 0) + 1;
    if (n >= 2) { quitarEstado(p, 'comida'); out.push('Se acaba el estado de comida (2 descansos).'); } else det(p).comida = { ...com, descansos: n, ventaja: false };
  }
  for (const ef of EFECTOS_BEBIDA) {
    if (!p.estados.includes(ef)) continue;
    if (ef === 'vigorizado') { const pg = det(p).vigorizado?.pg ?? 0; if ((p.pg.temp ?? 0) <= pg) p.pg = { ...p.pg, temp: 0 }; }
    quitarEstado(p, ef);
    out.push(`Se acaba ${NOMBRE_EFECTO_BEBIDA[ef]}.`);
  }
  if (o.alcohol !== 'nada' && contadorAlcohol(p) > 0) { cambiarAlcohol(p, o.alcohol === 'cero' ? 0 : contadorAlcohol(p) - 3); out.push(`Alcohol: ${contadorAlcohol(p)}.`); }
  if (o.intox && p.estados.includes('intoxicado')) { cambiarIntoxicado(p, (det(p).intoxicado?.puntos ?? 0) - o.intox); out.push(`Intoxicado −${o.intox}.`); }
  return out;
}

/** Pasa los estados de comida y bebida de la v1.3 (DM a mano) a los de la v1.5. */
export function migrarComidaBebida(p: P) {
  const d = det(p) as Record<string, DetalleEstado & { comida?: unknown; bebidas?: { grado: number }[]; ebrio?: boolean; incBebida?: boolean }>;
  const com = d.comida;
  if (com && typeof com.comida === 'string') {
    const viejo = com.comida as string;
    const { comida: _c, ...resto } = com;
    if (viejo === 'nada') { delete d.comida; p.estados = p.estados.filter((e) => e !== 'comida'); ponerEstado(p, 'desnutrido', { contador: resto.contador ?? 1, ...(resto.agot ? { agot: resto.agot } : {}) }); }
    else {
      const clase = ({ pan: 'pobre', raciones: 'comun', embutido: 'comerciante', selectas: 'noble', manjares: 'realeza' } as Record<string, ClaseComida>)[viejo] ?? 'comun';
      d.comida = { modo: 'inf', clase, descansos: 0 };
    }
  }
  const beb = d.bebida;
  if (beb) {
    const c = (beb.bebidas ?? []).reduce((n, b) => n + (b.grado ?? 0), 0);
    delete d.bebida;
    p.estados = p.estados.filter((e) => e !== 'bebida');
    if (c > 0) ponerEstado(p, 'alcohol', { contador: c, ...(beb.incBebida ? { inc: true } : {}) });
    if (beb.ebrio) ponerEstado(p, 'ebrio', { causa: 'Alcohol' });
  }
}
