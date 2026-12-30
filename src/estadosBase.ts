// Lógica pura de estados (sin React), para usarla también desde rules.ts.
import type { ClaseComida, DetalleEstado, EfectoBebida, VenenoActivo } from './types';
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
  // Estados que ponen los venenos de Envenenado (origen = el nombre del veneno) y la bebida (origen «Alcohol»).
  const otros: { nombre: string; deps?: string[]; sin: string[] }[] = [
    ...(estados.includes('envenenado') ? (det.envenenado?.venenos ?? []).map((v) => ({ nombre: v.nombre, deps: v.deps, sin: det.envenenado?.sinDep ?? [] })) : []),
    ...(estados.includes('alcohol') && det.alcohol?.inc ? [{ nombre: 'Alcohol', deps: ['inconsciente'], sin: det.alcohol.sinDep ?? [] }] : []),
  ];
  for (const v of otros) {
    const sin = v.sin;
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
    if (atr === 'SAB' && ef.has('lucidez')) out.push(L(`Tienes ventaja por Lucidez élfica (${det.lucidez?.fuente ?? 'bebida'}).`, 'Преимущество: эльфийская ясность.'));
    if (atr === 'CAR' && ef.has('encanto')) out.push(L(`Tienes ventaja por Encanto feérico (${det.encanto?.fuente ?? 'bebida'}).`, 'Преимущество: волшебное очарование.'));
  }
  if (tipo === 'ataque' || prueba) {
    if (ef.has('ebrio')) out.push(L('Desventaja: estás Ebrio.', 'Помеха: ты пьян.'));
    if (ef.has('intoxicado')) out.push(L(`Desventaja: estás Intoxicado (${det.intoxicado?.puntos ?? 1}).`, 'Помеха: интоксикация.'));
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

// ---------------------------------------------------------------- Comida (Sistema de carga v1.5)
/** Cada clase de comida: estado que da, modificador a cada dado de golpe, puntos para la media del día y ventaja contra el Agotamiento. */
export const CLASES_COMIDA: Record<ClaseComida, { es: string; estado: string; dg: number; puntos: number; ventaja?: boolean }> = {
  pobre: { es: 'Pobre', estado: 'Mal alimentado', dg: -1, puntos: 1 },
  comun: { es: 'Común', estado: 'Alimentado', dg: 0, puntos: 2 },
  comerciante: { es: 'Comerciante', estado: 'Alimentado +', dg: 1, puntos: 3 },
  noble: { es: 'Noble', estado: 'Alimentado ++', dg: 1, puntos: 4, ventaja: true },
  realeza: { es: 'Realeza', estado: 'Alimentado +++', dg: 2, puntos: 5, ventaja: true },
};
/** Comer menos de lo que te toca (Катя 28-dic): cada mitad que falta baja una categoría (media ración: −1; un cuarto: −2…).
 *  null = por debajo de Pobre: no alimenta (como no haber comido). */
export function claseReducida(clase: ClaseComida, necesario: number, comido: number): ClaseComida | null {
  if (comido <= 0) return null;
  const pasos = comido >= necesario - 1e-9 ? 0 : Math.ceil(Math.log2(necesario / comido) - 1e-9);
  const orden = Object.keys(CLASES_COMIDA) as ClaseComida[];
  const i = orden.indexOf(clase) - pasos;
  return i >= 0 ? orden[i] : null;
}
/** «Común» → 'comun'. */
export const claseComida = (txt?: string): ClaseComida | null => {
  const n = (txt ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return (n in CLASES_COMIDA ? n : null) as ClaseComida | null;
};
/** Máximo del contador de Desnutrido: 3 + mod. de CON (mínimo 1). */
export const maxDesnutrido = (modCon = 0) => Math.max(1, 3 + modCon);
/** Nombre del estado de comida («Mal alimentado», «Alimentado ++»…). */
export const nombreComida = (d?: DetalleEstado) => (d?.clase ? CLASES_COMIDA[d.clase].estado : 'Comida');
/** Media del día (v1.5): las comidas que faltan hasta 3 cuentan −1; hacia abajo. */
export function mediaDia(puntos: number[]): number {
  const l = [...puntos];
  while (l.length < 3) l.push(-1);
  return Math.floor(l.reduce((a, b) => a + b, 0) / l.length);
}
/** Lo que pasa al Amanecer según la media: dados de golpe del descanso largo y cambio de Desnutrido. */
export function efectoMedia(m: number): { dg: number; desnutrido: number } {
  // Катя 28-dic: sin comer (media 0 o menos) también quita dados: 2 menos (y Desnutrido +1).
  if (m <= 0) return { dg: -2, desnutrido: 1 };
  return [{ dg: -1, desnutrido: 0 }, { dg: 0, desnutrido: -1 }, { dg: 1, desnutrido: -2 }, { dg: 1, desnutrido: -3 }, { dg: 2, desnutrido: -4 }][Math.min(5, m) - 1];
}
/** Comida en mal estado: CD de la TS de CON y puntos de Intoxicado si falla (6 días o más: falla siempre). */
/** Катя 30-dic: los días 1–3 en mal estado no se notan; los días 4–5 sí («en mal estado») y desde el 6.º está podrida (se ve a simple vista). */
export const malSeVe = (dias: number) => dias >= 4;
export const estaPodrida = (dias: number) => dias >= 6;
export const malEstado = (dias: number) => ({ cd: dias >= 6 ? null : 8 + 2 * Math.max(1, dias), puntos: Math.min(6, Math.max(1, dias)) });
/** El DM (o el Amanecer) cambia un contador con máximo (Desnutrido, Deshidratado). 0 = se quita; al bajar del máximo se quitan los niveles de Agotamiento que dio. */
export function cambiarContador(d: DetalleEstado, n: number, max: number): { det: DetalleEstado | null; agotMenos: number } {
  const c = Math.min(max, n);
  const agotMenos = c < max ? d.agot ?? 0 : 0;
  if (c <= 0) return { det: null, agotMenos: d.agot ?? 0 };
  return { det: { ...d, contador: c, ...(agotMenos ? { agot: 0 } : {}) }, agotMenos };
}
/** Descanso largo con el contador al máximo: +1 nivel de Agotamiento dependiente (Desnutrido y Deshidratado). No se quita descansando. */
export function contadorDescansoLargo(d: DetalleEstado | undefined, max: number): { det: DetalleEstado | undefined; agotMas: number } {
  if (!d) return { det: d, agotMas: 0 };
  const alMax = (d.contador ?? 1) >= max;
  return { det: alMax ? { ...d, agot: (d.agot ?? 0) + 1 } : d, agotMas: alMax ? 1 : 0 };
}

// ---------------------------------------------------------------- Bebida (Sistema de carga v1.5)
/** Efectos de bebida: cada uno es un estado propio (id = el efecto). */
export const EFECTOS_BEBIDA: EfectoBebida[] = ['coraje', 'vigorizado', 'templado', 'fuegoEnano', 'lucidez', 'encanto', 'protegido'];
export const NOMBRE_EFECTO_BEBIDA: Record<EfectoBebida, string> = { coraje: 'Coraje', vigorizado: 'Vigorizado', templado: 'Templado', fuegoEnano: 'Fuego enano', lucidez: 'Lucidez élfica', encanto: 'Encanto feérico', protegido: 'Protegido' };
/** Bebidas de la pestaña Equipo de aventurero: Grado, efectos y dado de PG temporales (Vigorizado). Todo el alcohol da Coraje. */
export const BEBIDAS: { nombre: string; grado: number; efectos: EfectoBebida[]; pg?: string }[] = [
  { nombre: 'Agua', grado: 0, efectos: [] }, { nombre: 'Leche', grado: 0, efectos: [] }, { nombre: 'Zumo de frutas', grado: 0, efectos: [] },
  { nombre: 'Infusión de hierbas', grado: 0, efectos: ['protegido'] }, { nombre: 'Té de importación', grado: 0, efectos: [] },
  { nombre: 'Cerveza aguada', grado: 1, efectos: ['coraje'] }, { nombre: 'Cerveza común', grado: 1, efectos: ['coraje'] }, { nombre: 'Sidra', grado: 1, efectos: ['coraje'] },
  { nombre: 'Cerveza de abadía', grado: 1, efectos: ['coraje', 'vigorizado'], pg: '1d4' }, { nombre: 'Hidromiel', grado: 1, efectos: ['coraje', 'vigorizado'], pg: '1d4' },
  { nombre: 'Cerveza enana', grado: 2, efectos: ['coraje', 'vigorizado'], pg: '1d6' },
  { nombre: 'Vino peleón', grado: 1, efectos: ['coraje'] }, { nombre: 'Vino de mesa', grado: 1, efectos: ['coraje'] }, { nombre: 'Vino especiado', grado: 1, efectos: ['coraje', 'templado'] },
  { nombre: 'Vino de reserva', grado: 1, efectos: ['coraje'] }, { nombre: 'Vino fino', grado: 1, efectos: ['coraje'] }, { nombre: 'Vino élfico', grado: 1, efectos: ['coraje', 'lucidez'] },
  { nombre: 'Aguardiente', grado: 2, efectos: ['coraje'] }, { nombre: 'Ron', grado: 2, efectos: ['coraje'] }, { nombre: 'Ginebra', grado: 2, efectos: ['coraje'] },
  { nombre: 'Whisky', grado: 2, efectos: ['coraje'] }, { nombre: 'Licor añejo', grado: 2, efectos: ['coraje'] }, { nombre: 'Brandy', grado: 2, efectos: ['coraje'] },
  { nombre: 'Licor enano de fuego', grado: 3, efectos: ['coraje', 'fuegoEnano'] }, { nombre: 'Licor de las hadas', grado: 3, efectos: ['coraje', 'encanto'] },
];
export const bebidaDe = (nombre: string) => BEBIDAS.find((b) => b.nombre === nombre) ?? null;
/** Hidratación: usos de bebida sin alcohol al día, igual para todos los tamaños (Катя 28-dic: lo que cambia es cuánto gasta cada uso). */
export const usosHidratacion = (clima: string | undefined) => (clima === 'calidoExtremo' ? 16 : clima === 'calido' ? 12 : 8);
/** Cambio de Deshidratado al Amanecer: lo necesario → −2; la mitad o más → 0 el 1.er día, +1 el 2.º seguido; menos → +1. */
export function cierreBebida(bebido: number, necesario: number, sinLlegar = 0): { cambio: number; sinLlegar: number } {
  if (bebido >= necesario) return { cambio: -2, sinLlegar: 0 };
  if (bebido * 2 >= necesario) return sinLlegar >= 1 ? { cambio: 1, sinLlegar: 0 } : { cambio: 0, sinLlegar: 1 };
  return { cambio: 1, sinLlegar: 0 };
}

// ---------------------------------------------------------------- Deshidratado (Sistema de carga v1.4)
/** Máximo del contador de Deshidratado: 1 + mod. de CON (mínimo 1). */
export const maxDeshidratado = (modCon = 0) => Math.max(1, 1 + modCon);

