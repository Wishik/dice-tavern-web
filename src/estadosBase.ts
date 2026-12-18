// Lógica pura de estados (sin React), para usarla también desde rules.ts.
import type { DetalleEstado, VenenoActivo } from './types';
type DetallesEstados = Record<string, DetalleEstado>;

/** Estados que pone otro estado (Катя, A5). Al quitar el de origen se quitan; si además se pusieron aparte, se quedan. */
export const DEPENDIENTES: Record<string, string[]> = {
  paralizado: ['incapacitado'], aturdido: ['incapacitado'], petrificado: ['incapacitado'],
  inconsciente: ['derribado', 'incapacitado'], moribundo: ['inconsciente'],
};
/** Estados que salen solos por otros: id → estados de origen (los puestos a mano). No incluye los que ya están puestos aparte. */
export function dependientes(estados: string[], det: DetallesEstados = {}): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const origen of estados) {
    const sin = det[origen]?.sinDep ?? [];
    const pila = [...(DEPENDIENTES[origen] ?? [])];
    const vistos = new Set<string>();
    while (pila.length) {
      const d = pila.shift()!;
      if (vistos.has(d) || sin.includes(d)) continue;
      vistos.add(d);
      if (!estados.includes(d)) (out[d] ??= []).includes(origen) || out[d].push(origen);
      pila.push(...(DEPENDIENTES[d] ?? []));
    }
  }
  // Estados que ponen los venenos de Envenenado: origen = el nombre del veneno.
  if (estados.includes('envenenado')) for (const v of det.envenenado?.venenos ?? []) {
    const sin = det.envenenado?.sinDep ?? [];
    const pila = [...(v.deps ?? [])];
    const vistos = new Set<string>();
    while (pila.length) {
      const d = pila.shift()!;
      if (vistos.has(d) || sin.includes(d)) continue;
      vistos.add(d);
      if (!estados.includes(d)) (out[d] ??= []).includes(v.nombre) || out[d].push(v.nombre);
      pila.push(...(DEPENDIENTES[d] ?? []));
    }
  }
  return out;
}
/** Todos los estados que tiene ahora (puestos + dependientes). */
export const estadosEfectivos = (estados: string[], det: DetallesEstados = {}) => [...estados, ...Object.keys(dependientes(estados, det))];

/** Deslumbrado: −2 al ataque, que se resta solo (dice.useDados lo busca por este texto). */
export const AVISO_DESLUMBRADO = (L: L2) => L('Deslumbrado: ya se resta −2 a la tirada de ataque.', 'Ослеплён светом: −2 к атаке уже учтено.');
type Tipo = 'prueba' | 'salvacion' | 'habilidad' | 'ataque';
type L2 = (es: string, ru: string) => string;
/** Recordatorios de los estados al tirar (Катя: avisos activos; solo indican, nunca obligan). Los que empiezan por «Ventaja»/«Desventaja» marcan el modo sugerido. */
/** Quita los estados causados por esos nombres (Катя, 18-dic: si el causante sale del combate, muere o queda moribundo). null si no cambia nada. */
export function sinCausados(estados: string[], det: DetallesEstados, nombres: string[]): { estados: string[]; det: DetallesEstados } | null {
  const quitar = estados.filter((id) => { const c = det[id]?.causa; return !!c && nombres.includes(c); });
  if (!quitar.length) return null;
  const d = { ...det };
  for (const id of quitar) delete d[id];
  return { estados: estados.filter((id) => !quitar.includes(id)), det: d };
}

/** Hechizado (Катя): recordatorio al atacar y al lanzar un conjuro: no puede dañar a quien le hechizó. */
export function avisoHechizado(L: L2, estados: string[], det: DetallesEstados): string | null {
  if (!estados.includes('hechizado') && !dependientes(estados, det).hechizado) return null;
  const q = det.hechizado?.causa;
  return q ? L(`No puedes atacar a ${q} porque estás Hechizado (tampoco dañarle con conjuros).`, `Нельзя атаковать ${q}: ты очарован (и вредить заклинаниями тоже).`)
    : L('No puedes atacar a quien te hechizó porque estás Hechizado (tampoco dañarle con conjuros).', 'Нельзя атаковать того, кто тебя очаровал (и вредить заклинаниями тоже).');
}

export function avisosEstados(L: L2, estados: string[], det: DetallesEstados, tipo: Tipo, atr: string | null, iniciativa = false, habilidad?: string): string[] {
  const ef = new Set([...estados, ...Object.keys(dependientes(estados, det))]);
  const out: string[] = [];
  const c = (id: string) => det[id]?.causa;
  const prueba = tipo === 'prueba' || tipo === 'habilidad';
  if (tipo === 'ataque') {
    if (ef.has('incapacitado')) out.push(L('Estás Incapacitado: no puedes hacer acciones (pregunta al DM).', 'Ты недееспособен: действия недоступны (спроси мастера).'));
    if (ef.has('agarrado')) out.push(L(`Desventaja: estás Agarrado${c('agarrado') ? ` por ${c('agarrado')}` : ''} (salvo si atacas a quien te agarra).`, `Помеха: ты схвачен${c('agarrado') ? ` (${c('agarrado')})` : ''} (кроме атак по тому, кто держит).`));
    if (ef.has('apresado')) out.push(L('Desventaja: estás Apresado.', 'Помеха: ты опутан.'));
    if (ef.has('cegado')) out.push(L('Desventaja: estás Cegado.', 'Помеха: ты ослеплён.'));
    if (ef.has('derribado')) out.push(L('Desventaja: estás Derribado.', 'Помеха: ты сбит с ног.'));
    if (ef.has('deslumbrado')) out.push(AVISO_DESLUMBRADO(L));
    const hech = avisoHechizado(L, estados, det);
    if (hech) out.push(hech);
    if (ef.has('invisible')) out.push(L('Ventaja: eres Invisible (contra quien no te vea).', 'Преимущество: ты невидим (против тех, кто тебя не видит).'));
  }
  if (tipo === 'ataque' || prueba) {
    // Envenenado: desventaja si es genérico o si algún veneno lo da (los que solo ponen otro estado, como Hiel de basilisco, no).
    const vs = det.envenenado?.venenos ?? [];
    if (ef.has('envenenado') && (!vs.length || vs.some((v) => !v.sinEfecto))) out.push(L(`Desventaja: estás Envenenado${vs.length ? ` (${vs.filter((v) => !v.sinEfecto).map((v) => v.nombre).join(', ')})` : ''}.`, 'Помеха: ты отравлен.'));
    if (ef.has('asustado')) out.push(L(`Desventaja si ves ${c('asustado') ? `a ${c('asustado')}` : 'la fuente del miedo'}: estás Asustado.`, `Помеха, если видишь ${c('asustado') ?? 'источник страха'}: ты испуган.`));
  }
  // Cegado, Deslumbrado y Ensordecido NO van en pruebas (no se sabe cuáles dependen de la vista o el oído; Катя, 18-dic).
  if (iniciativa) {
    if (ef.has('incapacitado')) out.push(L('Desventaja: estás Incapacitado.', 'Помеха: ты недееспособен.'));
    if (ef.has('invisible')) out.push(L('Ventaja: eres Invisible.', 'Преимущество: ты невидим.'));
  }
  if (tipo === 'salvacion') {
    const falla = ['paralizado', 'aturdido', 'inconsciente', 'petrificado'].filter((id) => ef.has(id));
    const NOM: Record<string, [string, string]> = { paralizado: ['Paralizado', 'парализован'], aturdido: ['Aturdido', 'ошеломлён'], inconsciente: ['Inconsciente', 'без сознания'], petrificado: ['Petrificado', 'окаменел'] };
    if ((atr === 'FUE' || atr === 'DES') && falla.length) out.push(L(`Fallo automático (${falla.map((x) => NOM[x][0]).join(', ')}): esta tirada es un fallo automático.`, `Автоматический провал (${falla.map((x) => NOM[x][1]).join(', ')}).`));
    if (atr === 'DES' && ef.has('apresado')) out.push(L('Desventaja: estás Apresado.', 'Помеха: ты опутан.'));
  }
  return out;
}

/** Velocidades tras los estados (Катя: los penalizadores van a TODAS las velocidades; una puede quedar a 0 y otra no).
 * Agotamiento −5 pies por nivel; Ralentizado, la reducción mayor; Agarrado, Apresado e Incapacitado (o lo que lo ponga), 0. */
export function velocidadesEfectivas(base: Record<string, number>, estados: string[], det: DetallesEstados, agotamiento: number, L: L2): { lista: { nombre: string; base: number; final: number }[]; motivos: string[]; cero: string[] } {
  const ef = new Set([...estados, ...Object.keys(dependientes(estados, det))]);
  const motivos: string[] = [];
  const cero = ['agarrado', 'apresado', 'incapacitado'].filter((x) => ef.has(x));
  const NOM: Record<string, string> = { agarrado: L('Agarrado', 'Схвачен'), apresado: L('Apresado', 'Опутан'), incapacitado: L('Incapacitado', 'Недееспособен') };
  if (cero.length) motivos.push(`${cero.map((x) => NOM[x]).join(', ')}: 0`);
  if (agotamiento > 0) motivos.push(L(`Agotamiento ${agotamiento}: −${agotamiento * 5} pies`, `Истощение ${agotamiento}: −${agotamiento * 5} фт`));
  const ral = ef.has('ralentizado') ? det.ralentizado : undefined;
  if (ral?.ralent?.length) motivos.push(L(`Ralentizado: ${ral.ralent.map((r) => (r.mitad ? 'a la mitad' : `−${r.pies ?? 0} pies`)).join(' / ')} (la mayor)`, `Замедлен: ${ral.ralent.map((r) => (r.mitad ? 'вдвое' : `−${r.pies ?? 0} фт`)).join(' / ')}`));
  const lista = Object.entries(base).filter(([, v]) => v > 0).map(([nombre, v]) => {
    if (cero.length) return { nombre, base: v, final: 0 };
    let f = v;
    if (ral?.ralent?.length) f -= Math.max(...ral.ralent.map((r) => Math.min(v, r.mitad ? v - Math.floor(v / 2 / 5) * 5 : (r.pies ?? 0))));
    f -= agotamiento * 5;
    return { nombre, base: v, final: Math.max(0, f) };
  });
  return { lista, motivos, cero: cero.map((x) => NOM[x]) };
}

/** Venenos con duración de la tabla del Sistema de carga v1.2 (Катя, D). `env`: pone Envenenado (va dentro); si no, solo pone sus estados con el veneno de causante. */
export interface DatosVeneno extends VenenoActivo { env: boolean; estados?: string[] }
const T = (cd: number, desv?: boolean) => ({ atr: 'CON' as const, cd, ...(desv ? { desv } : {}) });
const MIN = { modo: 'asaltos' as const, dur: 10 };
export const VENENOS: DatosVeneno[] = [
  { nombre: 'Polvo irritante', env: false, estados: ['cegado'], modo: 'turnos', dur: 1 },
  { nombre: 'Ponzoña lenta', env: true, ...MIN, ts: T(11), dano: '1d6' },
  { nombre: 'Savia urticante', env: true, modo: 'inf', nota: '10 minutos' },
  { nombre: 'Adormidera', env: false, estados: ['inconsciente'], modo: 'inf', nota: '1 hora; despierta si recibe daño o si lo sacuden (acción)' },
  { nombre: 'Veneno debilitante', env: true, ...MIN, ts: T(11) },
  { nombre: 'Sangre de asesino', env: true, modo: 'inf', nota: '24 horas' },
  { nombre: 'Sangre negra', env: true, ...MIN, ts: T(13), dano: '2d6' },
  { nombre: 'Veneno drow', env: true, modo: 'inf', nota: '1 hora; si falló por 5 o más, además Inconsciente' },
  { nombre: 'Malicia', env: true, deps: ['cegado'], ...MIN, ts: T(14) },
  { nombre: 'Tintura pálida', env: true, modo: 'inf', nota: '2d6 cada 24 horas; termina tras superar 3 TS (una al día)' },
  { nombre: 'Cicuta de pantano', env: true, modo: 'inf', nota: '24 horas' },
  { nombre: 'Mucosidad de reptador', env: true, deps: ['apresado'], ...MIN, ts: T(13) },
  { nombre: 'Torpor', env: true, deps: ['incapacitado'], modo: 'inf', nota: '4d6 horas' },
  { nombre: 'Fuego verde', env: true, ...MIN, ts: T(16), dano: '4d6' },
  { nombre: 'Niebla de lamento', env: true, ...MIN },
  { nombre: 'Hiel de basilisco', env: false, estados: ['paralizado'], ...MIN, ts: T(16) },
  { nombre: 'Néctar de sumisión', env: false, estados: ['hechizado'], modo: 'inf', nota: '1 hora; termina si quien se lo dio o sus aliados le causan daño' },
  { nombre: 'Sueño eterno', env: false, estados: ['inconsciente'], modo: 'inf', nota: 'hasta Restablecimiento menor o una antitoxina' },
  { nombre: 'Plaga negra', env: true, ...MIN, ts: T(19), dano: '6d6' },
  { nombre: 'Toque de la viuda', env: false, estados: ['paralizado'], ...MIN, ts: T(19, true) },
  { nombre: 'Sangre de gorgona', env: false, estados: ['apresado'], modo: 'turnos', dur: 1, ts: T(19), nota: 'al final de su siguiente turno repite la TS: si falla, Petrificado 1 hora; si la supera, termina' },
  { nombre: 'Aliento de la reina', env: true, modo: 'inf', nota: '1 hora' },
  { nombre: 'Silencio del rey', env: true, modo: 'inf', nota: 'hasta un descanso largo' },
];
const restante = (v: { modo?: string; dur?: number }) => (v.modo === 'inf' || !v.dur ? Infinity : v.modo === 'turnos' ? v.dur * 1.0001 : v.dur);
/** Aplica un veneno: dentro de Envenenado (el mismo dos veces se queda con la duración más larga) o solo sus estados con el veneno de causante. */
export function aplicarVeneno(nombre: string, estados: string[], det: DetallesEstados): { estados: string[]; det: DetallesEstados } {
  const v = VENENOS.find((x) => x.nombre === nombre);
  if (!v) return { estados, det };
  // Todos van dentro del único estado Envenenado (Катя, 18-dic); los que no envenenan solo ponen su estado («Paralizado (por Hiel de basilisco)»).
  const { env, estados: suyos, ...resto } = v;
  const activo: VenenoActivo = { ...resto, deps: [...(resto.deps ?? []), ...(suyos ?? [])], ...(env ? {} : { sinEfecto: true }) };
  const lista = det.envenenado?.venenos ?? [];
  const ya = lista.find((x) => x.nombre === nombre);
  const nueva = ya ? lista.map((x) => (x.nombre === nombre && restante(activo) > restante(x) ? { ...activo } : x)) : [...lista, { ...activo }];
  return { estados: estados.includes('envenenado') ? estados : [...estados, 'envenenado'], det: { ...det, envenenado: { modo: 'inf', ...(det.envenenado ?? {}), venenos: nueva } } };
}
/** Resta 1 a los venenos del modo dado; quita los que acaban (y Envenenado si ya no queda ninguno y lo pusieron los venenos). */
export function pasarVenenos(modo: string, det: DetalleEstado | undefined): { det: DetalleEstado; fin: string[]; vacio: boolean } | null {
  const l = det?.venenos;
  if (!l?.length) return null;
  const fin: string[] = [];
  const nl = l.flatMap((v) => {
    if ((v.modo ?? 'inf') !== modo || !v.dur) return [v];
    if (v.dur - 1 <= 0) { fin.push(v.nombre); return []; }
    return [{ ...v, dur: v.dur - 1 }];
  });
  if (nl.length === l.length && !fin.length && !nl.some((v, i) => v !== l[i])) return null;
  return { det: { ...det, venenos: nl }, fin, vacio: nl.length === 0 };
}
