// Lógica pura de estados (sin React), para usarla también desde rules.ts.
import type { BebidaActiva, DetalleEstado, EfectoBebida, OpcionComida, VenenoActivo } from './types';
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
    ...(estados.includes('bebida') && (det.bebida?.ebrio || det.bebida?.incBebida) ? [{ nombre: 'Alcohol', deps: [...(det.bebida.ebrio ? ['envenenado'] : []), ...(det.bebida.incBebida ? ['inconsciente'] : [])], sin: det.bebida.sinDep ?? [] }] : []),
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
    const beb = estados.includes('bebida') ? det.bebida?.bebidas ?? [] : [];
    const venta = atr === 'SAB' ? beb.find((b) => b.efectos.includes('lucidez')) : atr === 'CAR' ? beb.find((b) => b.efectos.includes('encanto')) : undefined;
    if (venta) out.push(L(`Tienes ventaja por ${venta.nombre}.`, `Преимущество: ${venta.nombre}.`));
    // Coraje, Templado y Protegido: recordatorio en cualquier TS (Катя, 21-dic); los quita el DM al usarlos.
    const CONTRA: [EfectoBebida, string][] = [['coraje', 'Asustado'], ['templado', 'el frío extremo'], ['protegido', 'una enfermedad']];
    for (const [ef, contra] of CONTRA) { const b = beb.find((x) => x.efectos.includes(ef)); if (b) out.push(L(`Si es contra ${contra}, tienes ventaja (${NOMBRE_EFECTO_BEBIDA[ef]}, ${b.nombre}).`, `Если против: ${contra} — преимущество (${b.nombre}).`)); }
    const com = opcionComida(det.comida?.comida);
    if (atr === 'CON' && com?.ventaja) out.push(L(`Si es contra el Agotamiento, tienes ventaja (${com.es}).`, `Если против истощения — преимущество (${com.es}).`));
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

// ---------------------------------------------------------------- Estado de comida (Sistema de carga v1.3)
/** De peor a mejor. `baja`: cuánto baja el contador de Desnutrido; `dg`: dados de golpe de más o de menos en el siguiente descanso largo. */
export const OPCIONES_COMIDA: { id: OpcionComida; es: string; estado: string; baja: number; dg: number; ventaja?: boolean }[] = [
  { id: 'nada', es: 'Nada', estado: 'Desnutrido', baja: -1, dg: 0 },
  { id: 'pan', es: 'Pan duro y gachas', estado: 'Mal alimentado', baja: 0, dg: -1 },
  { id: 'raciones', es: 'Raciones de viaje', estado: 'Alimentado', baja: 1, dg: 0 },
  { id: 'embutido', es: 'Embutido, queso y frutos secos', estado: 'Alimentado +', baja: 2, dg: 1 },
  { id: 'selectas', es: 'Provisiones selectas', estado: 'Alimentado ++', baja: 3, dg: 1, ventaja: true },
  { id: 'manjares', es: 'Manjares', estado: 'Alimentado +++', baja: 4, dg: 2, ventaja: true },
];
const rangoComida = (o?: OpcionComida) => (o ? OPCIONES_COMIDA.findIndex((x) => x.id === o) : -1);
export const opcionComida = (o?: OpcionComida) => OPCIONES_COMIDA.find((x) => x.id === o);
/** Máximo del contador de Desnutrido: 3 + mod. de CON (mínimo 1). */
export const maxDesnutrido = (modCon = 0) => Math.max(1, 3 + modCon);
/** Nombre del estado según la opción («Desnutrido», «Alimentado ++»…). */
export const nombreComida = (d?: DetalleEstado) => opcionComida(d?.comida)?.estado ?? 'Comida';

/**
 * Aplica lo que ha comido. Devuelve el detalle nuevo (null = se quita el estado) y los niveles de Agotamiento que hay que quitar
 * (los que dio Desnutrido, en cuanto el contador baja del máximo).
 */
export function aplicarComida(d: DetalleEstado | undefined, o: OpcionComida, modCon = 0): { det: DetalleEstado | null; agotMenos: number } {
  const max = maxDesnutrido(modCon);
  if (d?.comida === 'nada') {
    const op = opcionComida(o)!;
    return cambiarContador(d, o === 'nada' ? (d.contador ?? 1) + 1 : (d.contador ?? 1) - op.baja, max);
  }
  if (o === 'nada') return { det: { ...(d ?? {}), modo: 'inf', comida: 'nada', contador: 1 }, agotMenos: 0 };
  // Si es peor que la que tiene, se ignora.
  if (rangoComida(o) <= rangoComida(d?.comida)) return { det: d ?? null, agotMenos: 0 };
  return { det: { ...(d ?? {}), modo: 'inf', comida: o }, agotMenos: 0 };
}
/** El DM sube o baja el contador de Desnutrido a mano (0 = se quita). */
export function cambiarContador(d: DetalleEstado, n: number, max: number): { det: DetalleEstado | null; agotMenos: number } {
  const c = Math.min(max, n);
  const agotMenos = c < max ? d.agot ?? 0 : 0;
  if (c <= 0) return { det: null, agotMenos: d.agot ?? 0 };
  return { det: { ...d, contador: c, ...(agotMenos ? { agot: 0 } : {}) }, agotMenos };
}
/**
 * Al terminar un descanso largo: los dados de golpe de más o de menos, y el estado se quita salvo Desnutrido;
 * Desnutrido al máximo da 1 nivel de Agotamiento (dependiente).
 */
export function comidaDescansoLargo(d: DetalleEstado | undefined, modCon = 0): { det: DetalleEstado | null; dg: number; agotMas: number } {
  if (!d?.comida) return { det: null, dg: 0, agotMas: 0 };
  if (d.comida === 'nada') {
    const alMax = (d.contador ?? 1) >= maxDesnutrido(modCon);
    return { det: alMax ? { ...d, agot: (d.agot ?? 0) + 1 } : d, dg: 0, agotMas: alMax ? 1 : 0 };
  }
  return { det: null, dg: opcionComida(d.comida)?.dg ?? 0, agotMas: 0 };
}

// ---------------------------------------------------------------- Estado de bebida (Sistema de carga v1.3)
export const NOMBRE_EFECTO_BEBIDA: Record<EfectoBebida, string> = { coraje: 'Coraje', vigorizado: 'Vigorizado', templado: 'Templado', fuego: 'Fuego enano', lucidez: 'Lucidez élfica', encanto: 'Encanto feérico', protegido: 'Protegido' };
export const TEXTO_EFECTO_BEBIDA: Record<EfectoBebida, string> = {
  coraje: 'Ventaja en la siguiente TS contra Asustado (la quita el DM al usarla).',
  vigorizado: 'PG temporales (no se suman a otros: se queda la cantidad más alta). Al acabar se pierden los que queden.',
  templado: 'Ventaja en la siguiente TS contra el frío extremo (la quita el DM al usarla).',
  fuego: 'Resistencia al daño de frío.',
  lucidez: 'Ventaja en la siguiente TS de SAB (aviso al tirar; se quita al tirar).',
  encanto: 'Ventaja en la siguiente TS de CAR (aviso al tirar; se quita al tirar).',
  protegido: 'Ventaja en la siguiente TS contra una enfermedad (24 horas; la quita el DM al usarla).',
};
/** Bebidas de la pestaña Equipo de aventurero: Grado, efectos y dado de PG temporales (Vigorizado). */
export const BEBIDAS: { nombre: string; grado: number; efectos: EfectoBebida[]; pg?: string }[] = [
  { nombre: 'Agua', grado: 0, efectos: [] }, { nombre: 'Leche', grado: 0, efectos: [] }, { nombre: 'Zumo de frutas', grado: 0, efectos: [] },
  { nombre: 'Infusión de hierbas', grado: 0, efectos: ['protegido'] }, { nombre: 'Té de importación', grado: 0, efectos: [] },
  { nombre: 'Cerveza aguada', grado: 1, efectos: [] }, { nombre: 'Cerveza común', grado: 1, efectos: [] }, { nombre: 'Sidra', grado: 1, efectos: [] },
  { nombre: 'Cerveza de abadía', grado: 1, efectos: ['vigorizado'], pg: '1d4' }, { nombre: 'Hidromiel', grado: 1, efectos: ['vigorizado'], pg: '1d4' },
  { nombre: 'Cerveza enana', grado: 2, efectos: ['vigorizado'], pg: '1d6' },
  { nombre: 'Vino peleón', grado: 1, efectos: [] }, { nombre: 'Vino de mesa', grado: 1, efectos: [] }, { nombre: 'Vino especiado', grado: 1, efectos: ['templado'] },
  { nombre: 'Vino de reserva', grado: 1, efectos: [] }, { nombre: 'Vino fino', grado: 1, efectos: [] }, { nombre: 'Vino élfico', grado: 1, efectos: ['lucidez'] },
  { nombre: 'Aguardiente', grado: 2, efectos: ['coraje'] }, { nombre: 'Ron', grado: 2, efectos: ['coraje'] }, { nombre: 'Ginebra', grado: 2, efectos: ['coraje'] },
  { nombre: 'Whisky', grado: 2, efectos: ['coraje'] }, { nombre: 'Licor añejo', grado: 2, efectos: ['coraje'] }, { nombre: 'Brandy', grado: 2, efectos: ['coraje'] },
  { nombre: 'Licor enano de fuego', grado: 3, efectos: ['coraje', 'fuego'] }, { nombre: 'Licor de las hadas', grado: 3, efectos: ['coraje', 'encanto'] },
];
/** 1 hora en asaltos (10 asaltos = 1 minuto). La infusión protege 24 horas. */
export const ASALTOS_HORA = 600;
export const contadorAlcohol = (d?: DetalleEstado) => (d?.bebidas ?? []).reduce((n, b) => n + b.grado, 0);
/** Nombre del estado Bebida (Катя, 22-dic): «Bebida», o sus efectos («Vigorizado · Coraje +2») y «(alcohol N)» si hay alcohol. */
export function nombreBebida(d?: DetalleEstado): string {
  const ef = efectosBebida(d).map((x) => NOMBRE_EFECTO_BEBIDA[x]);
  const base = !ef.length ? 'Bebida' : ef.slice(0, 2).join(' · ') + (ef.length > 2 ? ` +${ef.length - 2}` : '');
  const c = contadorAlcohol(d);
  return c > 0 ? `${base} (alcohol ${c})` : base;
}
export const efectosBebida = (d?: DetalleEstado) => [...new Set((d?.bebidas ?? []).flatMap((b) => b.efectos))];

/** Ebrio se quita bajo 3 e Inconsciente por la bebida bajo 6; sin bebidas se quita el estado (det null). */
function ajustarBebida(d: DetalleEstado): DetalleEstado | null {
  const c = contadorAlcohol(d);
  if (!(d.bebidas ?? []).length) return null;
  const nd = { ...d };
  if (c < 3) delete nd.ebrio;
  if (c < 6) delete nd.incBebida;
  return nd;
}
/** Añade una bebida. Devuelve el detalle y los avisos de TS (Ebrio desde 3, Inconsciente desde 6, si aún no lo está). */
export function anadirBebida(d: DetalleEstado | undefined, nombre: string, pg?: number, id = Math.random().toString(36).slice(2)): { det: DetalleEstado; avisos: string[] } {
  const b = BEBIDAS.find((x) => x.nombre === nombre);
  const nueva: BebidaActiva = { id, nombre, grado: b?.grado ?? 0, efectos: b?.efectos ?? [], asaltos: b?.efectos.includes('protegido') ? 24 * ASALTOS_HORA : ASALTOS_HORA, ...(pg ? { pg } : {}) };
  const det: DetalleEstado = { ...(d ?? {}), modo: 'inf', bebidas: [...(d?.bebidas ?? []), nueva] };
  const c = contadorAlcohol(det);
  const avisos: string[] = [];
  if (c >= 3 && !det.ebrio) avisos.push(`Contador de alcohol ${c}: TS de CON CD ${8 + c}. Si falla, márcale Ebrio.`);
  if (c >= 6 && !det.incBebida) avisos.push(`Contador de alcohol ${c}: TS de CON CD ${8 + c}. Si falla, márcale Inconsciente por la bebida.`);
  return { det, avisos };
}
/** Pasa el tiempo (en asaltos). Devuelve el detalle (null = se quita), las bebidas que terminan y los PG temporales de Vigorizado que se pierden. */
export function pasarBebida(d: DetalleEstado, asaltos: number): { det: DetalleEstado | null; fin: string[]; pgFin: number } {
  const quedan: BebidaActiva[] = [], fin: string[] = [];
  let pgFin = 0;
  for (const b of d.bebidas ?? []) {
    if (b.asaltos - asaltos > 0) quedan.push({ ...b, asaltos: b.asaltos - asaltos });
    else { fin.push(b.nombre); pgFin = Math.max(pgFin, b.pg ?? 0); }
  }
  return { det: ajustarBebida({ ...d, bebidas: quedan }), fin, pgFin };
}
/** Quita una bebida (✕) o solo un efecto suyo (los que quita el DM al usarlos). */
export function quitarBebida(d: DetalleEstado, id: string, efecto?: EfectoBebida): DetalleEstado | null {
  const bebidas = (d.bebidas ?? []).flatMap((b) => (b.id !== id ? [b] : efecto ? [{ ...b, efectos: b.efectos.filter((e) => e !== efecto) }] : []));
  return ajustarBebida({ ...d, bebidas });
}
/** Tras tirar una TS de SAB o CAR: se quitan Lucidez élfica o Encanto feérico (de todas las bebidas). */
export function gastarVentajaBebida(d: DetalleEstado, atr: string): DetalleEstado {
  const ef: EfectoBebida | null = atr === 'SAB' ? 'lucidez' : atr === 'CAR' ? 'encanto' : null;
  if (!ef) return d;
  return { ...d, bebidas: (d.bebidas ?? []).map((b) => ({ ...b, efectos: b.efectos.filter((e) => e !== ef) })) };
}

// ---------------------------------------------------------------- Deshidratado (Sistema de carga v1.4)
/** Máximo del contador de Deshidratado: 1 + mod. de CON (mínimo 1). */
export const maxDeshidratado = (modCon = 0) => Math.max(1, 1 + modCon);
/** Descanso largo con el contador al máximo: +1 nivel de Agotamiento dependiente. No se quita descansando. */
export function deshidratadoDescansoLargo(d: DetalleEstado | undefined, modCon = 0): { det: DetalleEstado | undefined; agotMas: number } {
  if (!d) return { det: d, agotMas: 0 };
  const alMax = (d.contador ?? 1) >= maxDeshidratado(modCon);
  return { det: alMax ? { ...d, agot: (d.agot ?? 0) + 1 } : d, agotMas: alMax ? 1 : 0 };
}
