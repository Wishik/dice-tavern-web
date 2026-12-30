import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { L, idioma } from '../i18n';
import { td } from '../datosRu';
import { ListaDatos, Modal, TextoLargo } from '../ui';
import { HABILIDADES, bonoCompetencia } from '../rules';
import { NOMBRE_ATRIBUTO, type Atributo } from '../types';
import { datosObjeto } from '../carga';
import { cargar, cargarObjetos, normalizarTexto, type Clase, type Conjuro, type Dote, type ObjetoBase, type Razas, type RasgoDef, type Trasfondo } from '../data';
import { imagenRaza } from '../imagenesRazas';
import { ESTADOS } from '../estados';
import { FichaConjuro } from './TabMagia';
import { BloqueMonstruo, type Monstruo } from './Combate';

/** Una entrada de la enciclopedia: nombre, una línea debajo y su ficha al abrirla. */
export interface Entrada { id: string; nombre: string; sub?: string; buscar?: string; /** Filtros fijos: {«Nivel»: ['Nivel 3'], «Clase»: ['Mago', 'Brujo']…}. */ filtros?: Record<string, string[]>; ver: () => ReactNode }
interface Montura { nombre: string; tamano: string; ca: number; pg: number; dadosPG: string; velocidad: Record<string, number | string>; caracteristicas: Record<string, number>; rasgos: RasgoDef[]; precio: string }

export type Apartado = { id: string; es: string; ru: string; icono: string };
const CATEGORIAS: Apartado[] = [
  { id: 'razas', es: 'Razas', ru: 'Расы', icono: '🧝' },
  { id: 'rasgosRaza', es: 'Rasgos de raza (a elegir)', ru: 'Расовые черты (на выбор)', icono: '🧬' },
  { id: 'clases', es: 'Clases', ru: 'Классы', icono: '⚔️' },
  { id: 'subclases', es: 'Subclases', ru: 'Подклассы', icono: '🎓' },
  { id: 'trasfondos', es: 'Trasfondos', ru: 'Предыстории', icono: '📜' },
  { id: 'dotes', es: 'Dotes', ru: 'Черты', icono: '⭐' },
  { id: 'conjuros', es: 'Conjuros', ru: 'Заклинания', icono: '✨' },
  { id: 'objetos', es: 'Objetos', ru: 'Предметы', icono: '🎒' },
  { id: 'monturas', es: 'Monturas', ru: 'Скакуны', icono: '🐴' },
  { id: 'criaturas', es: 'Criaturas', ru: 'Существа', icono: '🐉' },
  { id: 'estados', es: 'Estados', ru: 'Состояния', icono: '😵' },
  { id: 'guardar', es: 'Cómo se guardan los objetos', ru: 'Как хранятся предметы', icono: '📦' },
];

const mayus = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- Ventanas flotantes
/** Pila de ventanas abiertas: al cerrar una se vuelve a la anterior (y debajo sigue la página). */
type Flotante = { titulo: string; ver: () => ReactNode };
let pila: Flotante[] = [];
const oyentes = new Set<(l: Flotante[]) => void>();
const avisar = () => oyentes.forEach((f) => f(pila));
export const abrirFlotante = (x: Flotante) => { pila = [...pila, x]; avisar(); };
const cerrarFlotante = () => { pila = pila.slice(0, -1); avisar(); };
export function Flotantes() {
  const [l, setL] = useState<Flotante[]>(pila);
  useEffect(() => { oyentes.add(setL); return () => { oyentes.delete(setL); pila = []; }; }, []);
  const x = l[l.length - 1];
  if (!x) return null;
  return <Modal titulo={x.titulo} onClose={cerrarFlotante}><div className="con-flotante">{x.ver()}</div></Modal>;
}
/** Palabra que se toca para ver su información en una ventana flotante. */
function Ver({ titulo, children, ver }: { titulo: string; children?: ReactNode; ver: (() => ReactNode) | null }) {
  if (!ver) return <span className="con-chip sin-info">{children ?? titulo}</span>;
  return <button type="button" className="con-chip" onClick={() => abrirFlotante({ titulo, ver })}>{children ?? titulo}</button>;
}
const Chips = ({ children }: { children: ReactNode }) => <div className="con-chips">{children}</div>;

/** Lo que hace cada habilidad y característica (resumen propio). */
const DESC_HAB: Record<string, [string, string]> = {
  arcano: ['INT', 'Saber sobre magia, conjuros, objetos mágicos, símbolos arcanos, planos de existencia y criaturas mágicas.'],
  historia: ['INT', 'Recordar hechos del pasado: reinos, guerras, personajes célebres, leyendas y civilizaciones perdidas.'],
  investigacion: ['INT', 'Buscar pistas y deducir: examinar un lugar, encontrar trampas o mecanismos ocultos, sacar conclusiones de lo que ves.'],
  medicina: ['SAB', 'Estabilizar a un compañero moribundo, diagnosticar una enfermedad o saber de qué murió alguien.'],
  naturaleza: ['INT', 'Saber sobre terrenos, plantas, animales, el clima y los ciclos naturales.'],
  religion: ['INT', 'Saber sobre dioses, ritos, oraciones, jerarquías religiosas, símbolos sagrados y cultos.'],
  supervivencia: ['SAB', 'Seguir rastros, cazar, orientarte, prever el tiempo y evitar peligros naturales.'],
  acrobacias: ['DES', 'Mantener el equilibrio, dar volteretas, saltos ágiles y escapar de situaciones complicadas con soltura.'],
  atletismo: ['FUE', 'Trepar, saltar lejos, nadar contra corriente, forcejear y empujar o derribar.'],
  juegoManos: ['DES', 'Trucos de manos: robar un bolsillo, esconder un objeto encima o hacer un juego de prestidigitación.'],
  percepcion: ['SAB', 'Ver, oír u olfatear lo que te rodea: notar a alguien escondido, una emboscada o un detalle fuera de lugar.'],
  sigilo: ['DES', 'Moverte sin ser visto ni oído y esconderte.'],
  engano: ['CAR', 'Mentir de forma convincente, disfrazar tus intenciones o hacer creer algo falso.'],
  interpretacion: ['CAR', 'Entretener a un público con música, baile, actuación o una buena historia.'],
  intimidacion: ['CAR', 'Influir en alguien con amenazas, gestos hostiles o violencia.'],
  perspicacia: ['SAB', 'Leer a una persona: notar si miente, qué siente o qué va a hacer.'],
  persuasion: ['CAR', 'Convencer con tacto, buenos modales o buenos argumentos.'],
  animales: ['SAB', 'Calmar a un animal, entender sus intenciones, domarlo o guiar una montura en una maniobra difícil.'],
};
const ALIAS_HAB: Record<string, string> = { 'conocimiento arcano': 'arcano', 'c. arcano': 'arcano', 'trato con animales': 'animales', 't. con animales': 'animales' };
const habilidadDe = (nombre: string) => { const n = normalizarTexto(nombre); return ALIAS_HAB[n] ?? HABILIDADES.find((h) => normalizarTexto(h.nombre) === n)?.id; };
const verHabilidad = (nombre: string) => {
  const id = habilidadDe(nombre); const d = id && DESC_HAB[id];
  return d ? () => <><p className="nota">{L('Característica', 'Характеристика')}: <b>{NOMBRE_ATRIBUTO[d[0] as Atributo]}</b></p><p>{d[1]}</p></> : null;
};
const DESC_ATR: Record<string, string> = {
  FUE: 'Fuerza física: levantar, empujar, golpear con armas cuerpo a cuerpo y Atletismo.',
  DES: 'Agilidad, reflejos y equilibrio: armas a distancia y sutiles, CA con armadura ligera, iniciativa, Acrobacias, Sigilo y Juego de manos.',
  CON: 'Salud y aguante: suma a los PG en cada nivel y a mantener la concentración en un conjuro.',
  INT: 'Razonamiento y memoria: C. Arcano, Historia, Investigación, Naturaleza y Religión. Característica de conjuros del mago.',
  SAB: 'Percepción e intuición: Percepción, Perspicacia, Medicina, Supervivencia y Trato con animales. Conjuros de clérigo, druida y explorador.',
  CAR: 'Presencia y fuerza de voluntad: Engaño, Interpretación, Intimidación y Persuasión. Conjuros de bardo, brujo, hechicero y paladín.',
};
const verAtributo = (a: string) => DESC_ATR[a] ? () => <><p>{DESC_ATR[a]}</p><p className="nota pequena">{L('Si tienes competencia en su salvación, sumas tu bonificador por competencia a esas tiradas.', 'При владении спасброском прибавляется бонус мастерства.')}</p></> : null;

/** Busca un rasgo por nombre aunque cambie un poco («Sentir el peligro» ↔ «Sentido del peligro»). */
const raiz = (t: string) => normalizarTexto(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['del', 'los', 'las', 'con', 'por'].includes(w)).map((w) => w.slice(0, 5));
function buscarRasgo<T extends { nombre: string }>(l: T[], nombre: string): T | undefined {
  const n = normalizarTexto(nombre);
  const exacto = l.find((r) => normalizarTexto(r.nombre) === n); if (exacto) return exacto;
  const k = raiz(nombre).join(' ');
  return l.find((r) => raiz(r.nombre).join(' ') === k) ?? l.find((r) => normalizarTexto(r.nombre).startsWith(n) || n.startsWith(normalizarTexto(r.nombre)));
}
const verTexto = (texto?: string) => (texto ? () => <TextoLargo texto={texto} /> : null);
/** Lista de rasgos como palabras que se tocan (sin todo el texto en la página). */
const chipsRasgos = (l: { nombre: string; texto: string; nivel?: number }[]) => <Chips>{l.map((r, i) => <Ver key={i} titulo={td(r.nombre)} ver={verTexto(r.texto)}>{r.nivel ? <small>{r.nivel} · </small> : null}{td(r.nombre)}</Ver>)}</Chips>;

type Raza1 = Razas['razas'][number];
/** Ficha completa de una raza. `enteros`: los rasgos fijos con todo su texto (no como palabras que se tocan). */
export function FichaRaza({ x, enteros }: { x: Raza1; enteros?: boolean }) {
  return <>
    {imagenRaza(x.nombre) && <img className="imagen-raza" src={imagenRaza(x.nombre)} alt="" loading="lazy" />}
    <TextoLargo texto={x.descripcion} />
    <ListaDatos datos={{ 'Características': x.caracteristicas, 'Tamaño': x.tamano, 'Velocidad': x.velocidad, 'Idiomas': x.idiomas }} />
    <h4 className="con-sub">{L('Rasgos fijos', 'Постоянные черты')}</h4>
    {enteros ? x.rasgosFijos.map((r) => <div key={r.nombre} className="rasgo-entero"><h5 className="apartado-texto">{td(r.nombre)}</h5><TextoLargo texto={r.texto} /></div>) : chipsRasgos(x.rasgosFijos)}
    {(x.rasgosAElegir > 0 || x.rasgosUnicos?.length > 0 || x.rasgosAdicionales) && <>
      <h4 className="con-sub">{L('Rasgos seleccionables', 'Черты на выбор')}</h4>
      <p className="nota">{x.rasgosAdicionales ? td(x.rasgosAdicionales) : L(`Elige ${x.rasgosAElegir} rasgos de entre la lista de Rasgos Únicos de la raza y la lista de Rasgos Genéricos.`, `Выбери ${x.rasgosAElegir} черты из списка уникальных черт расы и списка общих черт.`)}</p>
      {x.rasgosUnicos?.length > 0 && <><h5 className="con-sub-2">{L('Rasgos únicos', 'Уникальные черты')}</h5>{chipsRasgos(x.rasgosUnicos)}</>}
    </>}
  </>;
}

/** Ficha completa de una clase, con su tabla de evolución (los rasgos se tocan para leerlos). */
export function FichaClase({ x }: { x: Clase }) {
        const verRasgo = (n: string) => { const r = buscarRasgo(x.rasgos, n) ?? buscarRasgo(x.subclases.flatMap((s) => s.rasgos), n); return r ? verTexto(r.texto) : null; };
        // «Rasgo de subclase»: lo que da cada subclase a ese nivel.
        const verSubNivel = (n: number) => () => <>{x.subclases.map((s) => { const l = s.rasgos.filter((r) => r.nivel === n); return l.length ? <div key={s.nombre}><h4 className="con-sub">{td(s.nombre)}</h4>{chipsRasgos(l)}</div> : null; })}</>;
        const subclase = (s: Clase['subclases'][number]) => () => <><TextoLargo texto={s.descripcion} /><h4 className="con-sub">{L('Rasgos', 'Умения')}</h4>{chipsRasgos(s.rasgos)}</>;
        return <>
          <TextoLargo texto={x.descripcion} />
          <ListaDatos datos={{ 'Característica principal': x.atributos.caracteristicaPrincipal, 'Dado de golpe': x.atributos.dadoGolpe, 'Armas': x.atributos.armas, 'Armaduras': x.atributos.armaduras, 'Herramientas': x.atributos.herramientas, 'Equipo': x.atributos.equipo }} />
          <h4 className="con-sub">{L('Salvaciones', 'Спасброски')}</h4>
          <Chips>{x.atributos.salvaciones.map((a) => <Ver key={a} titulo={NOMBRE_ATRIBUTO[a as Atributo] ?? a} ver={verAtributo(a)} />)}</Chips>
          <h4 className="con-sub">{L(`Habilidades (eliges ${x.atributos.habilidadesN})`, `Навыки (выбираешь ${x.atributos.habilidadesN})`)}</h4>
          <Chips>{x.atributos.habilidades.filter((h) => h !== '*').map((h) => <Ver key={h} titulo={h} ver={verHabilidad(h)} />)}</Chips>
          <h4 className="con-sub">{L('Tabla de la clase', 'Таблица класса')} <small className="nota">{L('(toca un rasgo para leerlo)', '(нажми на умение)')}</small></h4>
          <div className="con-tabla-marco"><table className="con-tabla-clase">
            <thead><tr><th>{L('Nv', 'Ур')}</th><th>{L('BC', 'БМ')}</th><th className="col-rasgos">{L('Rasgos', 'Умения')}</th>{x.columnas.map((k) => <th key={k}>{td(k)}</th>)}</tr></thead>
            <tbody>{x.tabla.map((t) => (
              <tr key={t.nivel}>
                <td className="num col-nivel" data-etq={L('Nivel', 'Уровень')}>{t.nivel}</td><td className="num" data-etq={L('BC', 'БМ')}>+{bonoCompetencia(t.nivel)}</td>
                <td className="col-rasgos">{String(t.rasgos || '').split(/,\s*/).filter((r) => r && r !== '—' && r !== '-').map((r, i) => <Ver key={i} titulo={td(r)} ver={/rasgo de subclase/i.test(r) ? verSubNivel(t.nivel) : verRasgo(r)}>{td(r)}</Ver>)}</td>
                {x.columnas.map((k) => <td key={k} className="num" data-etq={td(k)}>{String((t as unknown as Record<string, unknown>)[k] ?? '—')}</td>)}
              </tr>
            ))}</tbody>
          </table></div>
          {x.subclases.length > 0 && <><h4 className="con-sub">{L('Subclases', 'Подклассы')}</h4><Chips>{x.subclases.map((s) => <Ver key={s.nombre} titulo={td(s.nombre)} ver={subclase(s)} />)}</Chips></>}
        </>;
      }

/** Ficha completa de un trasfondo. */
export function FichaTrasfondo({ x, dotes: d }: { x: Trasfondo; dotes: Dote[] }) {
  const verDote = (n: string) => { const y = buscarRasgo(d, n); return y ? verTexto(y.descripcion) : null; };
  return <>
    <TextoLargo texto={x.descripcion} />
    {x.habilidades.length > 0 && <><h4 className="con-sub">{L('Habilidades', 'Навыки')}</h4><Chips>{x.habilidades.map((h) => <Ver key={h} titulo={h} ver={verHabilidad(h)} />)}</Chips></>}
    {x.dotes.length > 0 && <><h4 className="con-sub">{L('Dotes', 'Черты')}</h4><Chips>{x.dotes.map((n) => <Ver key={n} titulo={td(n)} ver={verDote(n)} />)}</Chips></>}
  </>;
}

/** Carga y prepara las entradas de una categoría. */
async function entradas(cat: string): Promise<Entrada[]> {
  switch (cat) {
    case 'razas': {
      const r = await cargar<Razas>('razas');
      return r.razas.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: [td(x.tamano), td(x.velocidad)].filter(Boolean).join(' · '), ver: () => <FichaRaza x={x} /> }));
    }
    case 'rasgosRaza': {
      const r = await cargar<Razas>('razas');
      const de = (l: RasgoDef[], sub: string) => l.map((x) => ({ id: `${sub}:${x.nombre}`, nombre: td(x.nombre), sub, ver: () => <TextoLargo texto={x.texto} /> }));
      return [...de(r.rasgosGenericos.excluyentes, L('Excluyente', 'Исключающая')), ...de(r.rasgosGenericos.noExcluyentes, L('No excluyente', 'Не исключающая'))];
    }
    case 'clases': {
      const c = await cargar<Clase[]>('clases');
      return c.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: `${L('Dado de golpe', 'Кость хитов')} ${x.atributos.dadoGolpe}`, ver: () => <FichaClase x={x} /> }));
    }
    case 'subclases': {
      const c = await cargar<Clase[]>('clases');
      return c.flatMap((x) => x.subclases.map((s) => ({ id: `${x.nombre}:${s.nombre}`, nombre: td(s.nombre), sub: td(x.nombre), ver: () => <><TextoLargo texto={s.descripcion} /><h4 className="con-sub">{L('Rasgos', 'Умения')}</h4>{chipsRasgos(s.rasgos)}</> })));
    }
    case 'trasfondos': {
      const [t, d] = await Promise.all([cargar<Trasfondo[]>('trasfondos'), cargar<Dote[]>('dotes')]);
      return t.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: x.habilidades.join(', '), ver: () => <FichaTrasfondo x={x} dotes={d} /> }));
    }
    case 'dotes': {
      const d = await cargar<Dote[]>('dotes');
      return d.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: mayus(td(x.categoria)), ver: () => <TextoLargo texto={x.descripcion} /> }));
    }
    case 'conjuros': {
      const s = await cargar<Conjuro[]>('spells');
      return [...s].sort((a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre, 'es')).map((x) => ({ id: `${x.nombre}:${x.nivel}`, nombre: td(x.nombre),
        filtros: { [L('Nivel', 'Уровень')]: [x.nivel ? String(x.nivel) : L('Truco', 'Заговор')], [L('Clase', 'Класс')]: x.clases.map((k) => mayus(td(k))), [L('Escuela', 'Школа')]: [mayus(td(x.escuela))] }, sub: `${x.nivel ? L(`Nivel ${x.nivel}`, `${x.nivel} уровень`) : L('Truco', 'Заговор')} · ${mayus(td(x.escuela))}`, buscar: `${x.clases.join(' ')} ${x.escuela}`, ver: () => <FichaConjuro c={x} /> }));
    }
    case 'objetos': {
      const o = await cargarObjetos();
      // Subtipos que comparten varios objetos (Gema, Veneno, Tienda…); los que son el propio nombre no sirven de filtro.
      const cuenta = new Map<string, number>(); o.forEach((x) => { if (x.subtipo) cuenta.set(x.subtipo, (cuenta.get(x.subtipo) ?? 0) + 1); });
      return o.map((x: ObjetoBase) => ({ id: `${x.categoria}:${x.nombre}`, nombre: td(x.nombre), filtros: { [L('Categoría', 'Категория')]: [mayus(td(x.categoria))], ...(x.tipoM ? { [L('Tipo', 'Тип')]: [td(x.tipoM)] } : {}), ...(x.subtipo && (cuenta.get(x.subtipo) ?? 0) > 1 ? { [L('Subtipo', 'Подтип')]: [td(x.subtipo)] } : {}) }, sub: [mayus(td(x.categoria)), x.precio].filter(Boolean).join(' · '), buscar: `${x.categoria} ${x.tipoM ?? ''} ${x.subtipo ?? ''}`, ver: () => <>
        <ListaDatos datos={{ 'Categoría': mayus(x.categoria), 'Precio': x.precioTexto ?? x.precio, ...datosObjeto(x) }} />
        {x.descripcion && <TextoLargo texto={x.descripcion} />}
      </> }));
    }
    case 'monturas': {
      const m = await cargar<Montura[]>('monturas');
      return m.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: [td(x.tamano), x.precio].filter(Boolean).join(' · '), ver: () => <>
        <ListaDatos datos={{ 'Tamaño': x.tamano, 'CA': String(x.ca), 'PG': `${x.pg} (${x.dadosPG})`, 'Velocidad': Object.entries(x.velocidad).filter(([, v]) => v).map(([k, v]) => `${k} ${v} pies`).join(', '),
          'Características': Object.entries(x.caracteristicas).map(([k, v]) => `${k} ${v}`).join(' · '), 'Precio': x.precio }} />
        <h4 className="con-sub">{L('Rasgos', 'Черты')}</h4>{chipsRasgos(x.rasgos)}
      </> }));
    }
    case 'criaturas': {
      const m = await cargar<Monstruo[]>('monstruos');
      const ru = idioma() === 'ru';
      return m.map((x) => ({ id: x.id, nombre: ru ? x.ru : x.es, sub: `${ru ? x.tipo[1] : x.tipo[0]} · ${L('VD', 'ПО')} ${x.vd < 1 && x.vd > 0 ? `1/${Math.round(1 / x.vd)}` : x.vd}`, buscar: x.en, ver: () => <BloqueMonstruo m={x} /> }));
    }
    case 'guardar':
      // Ayuda del inventario (Катя 30-dic).
      return [
        { id: 'reglas', nombre: '📏 Las dos reglas', ver: () => <ul>
          <li>Si todo es del mismo tipo, se guarda junto y se aprovecha el volumen (pequeño = 20, diminuto = 1; 100 de volumen por hueco).</li>
          <li>Si mezclas tipos, cada tipo va en sus propios huecos: 5 pequeños o 100 diminutos por hueco.</li>
          <li>«Mismo tipo»: en cofres, cestas y barriles, la misma categoría (todo armas, todo armaduras…); en bolsas y sacos, el mismo tipo y subtipo.</li>
          <li>Sueltos en la mochila, solo se apilan objetos idénticos: 2 pequeños o 50 diminutos por hueco. Si los metes en un contenedor solo de ese tipo, se aprovecha el volumen.</li>
          <li>Las monedas tienen ½ de volumen: en una bolsa de 100 caben 200. Lo mediano o mayor nunca se apila y ocupa sus huecos.</li>
        </ul> },
        { id: 'verde', nombre: '✅ Etiqueta verde: solo un tipo', ver: () => <>
          <p>Todo lo de dentro es del mismo tipo (o son riquezas, que siempre van juntas). En los cofres, cestas y barriles basta la misma categoría: todo armas, todo armaduras… Se cuenta todo junto por volumen: los objetos salen en un solo bloque, una línea por objeto, y en la cabecera los cuadraditos se llenan según el volumen usado, con «340 / 400 vol.» al lado.</p>
          <p className="nota">Ejemplo: Cofre grande (400 de volumen) con Espada larga, Cimitarra y Daga ×5 → «Solo armas: todo junto, se aprovecha el volumen» · ■■■◧ 340 / 400 vol.</p>
        </> },
        { id: 'amarilla', nombre: '🔀 Etiqueta amarilla: mezcla', ver: () => <>
          <p>Hay objetos de tipos distintos: cada tipo va en sus propios huecos. Un objeto mediano o mayor sale en su propio bloque con un cuadradito por hueco que ocupa. Lo pequeño o diminuto del mismo tipo comparte hueco: sale en un bloque con cuántos lleva de cuántos caben («Frasco · 2 de 5») y una línea por objeto. En la mezcla no se habla de volumen: solo de objetos y huecos.</p>
          <p className="nota">Ejemplo: Cofre grande con Espada larga (■■), Cimitarra (■) y 2 frascos (◧ Frasco · 2 de 5) → 4 de 4 huecos.</p>
        </> },
        { id: 'cubos', nombre: '■ Los cuadraditos', ver: () => <ul>
          <li>Cada cuadradito es un hueco.</li>
          <li>■ Lleno: ese hueco está ocupado (o lleno del todo).</li>
          <li>◧ A medias: se rellena de abajo arriba según lo que lleva (2 de 5 = 40 %). Solo caben más objetos de ese mismo grupo.</li>
          <li>□ Vacío, solo el borde: hueco libre.</li>
          <li>Los cuadraditos de cada objeto o grupo suman los llenos de la cabecera. En la mochila, el borde se pone rojo donde empieza cada tramo de carga.</li>
        </ul> },
        { id: 'aviso', nombre: '⚠️ Aviso al guardar', ver: () => <p>Si al meter o sacar algo el contenedor cambia de modo o de huecos, la app te lo dice antes: «Si metes esta poción, el cofre pasará a mezcla y ocupará 1 hueco más».</p> },
      ];
    case 'estados':
      return ESTADOS.map((x) => ({ id: x.id, nombre: `${x.icono} ${L(x.es, x.ru)}`, ver: () => <p>{L(x.efEs, x.efRu)}</p> }));
  }
  return [];
}

/** «Conocimientos»: enciclopedia de todo lo que hay (razas, clases, dotes, conjuros, objetos…). Se elige un apartado, se busca y cada entrada se abre al tocarla. */
export function Conocimientos({ apartados = CATEGORIAS, cargarEntradas = entradas, clave = 'dicetavern.conocimientos', version = 0, arriba, titulo }: {
  apartados?: Apartado[]; cargarEntradas?: (cat: string) => Promise<Entrada[]>; clave?: string;
  /** Al cambiar, se vuelve a cargar la lista (sin cerrar lo abierto). */ version?: number;
  /** Botones encima de la lista (p. ej. «Crear»). */ arriba?: (cat: string) => ReactNode; titulo?: string;
} = {}) {
  const [cat, setCat] = useState(() => { try { const v = localStorage.getItem(clave) || ''; return apartados.some((x) => x.id === v) ? v : ''; } catch { return ''; } });
  const [lista, setLista] = useState<Entrada[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  /** Varios valores por filtro (Катя 30-dic): dentro de un filtro vale cualquiera; entre filtros, todos. */
  const [filtro, setFiltro] = useState<Record<string, string[]>>({});
  const [abiertas, setAbiertas] = useState<string[]>([]);
  useEffect(() => {
    try { localStorage.setItem(clave, cat); } catch { /* sin almacenamiento */ }
    setLista(null); setAbiertas([]); setQ(''); setFiltro({}); setError('');
  }, [cat, clave]);
  useEffect(() => {
    if (!cat) return;
    let vivo = true;
    cargarEntradas(cat).then((l) => vivo && setLista(l)).catch((e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [cat, version, cargarEntradas]);
  const filtradas = useMemo(() => {
    const t = normalizarTexto(q.trim());
    const activos = Object.entries(filtro).filter(([, v]) => v.length);
    const l = activos.length && lista ? lista.filter((e) => activos.every(([k, v]) => v.some((x) => e.filtros?.[k]?.includes(x)))) : lista;
    return !t || !l ? l : l.filter((e) => normalizarTexto(`${e.nombre} ${e.id} ${e.sub ?? ''} ${e.buscar ?? ''}`).includes(t));
  }, [lista, q, filtro]);
  // Opciones de cada filtro, en el orden en que salen.
  const grupos = useMemo(() => {
    const m = new Map<string, string[]>();
    // Cada filtro ofrece solo lo que queda con los demás filtros puestos (p. ej. los tipos de la categoría elegida).
    const otrosOk = (e: Entrada, k: string) => Object.entries(filtro).every(([f, v]) => !v.length || f === k || v.some((x) => e.filtros?.[f]?.includes(x)));
    for (const e of lista ?? []) for (const [k, vs] of Object.entries(e.filtros ?? {})) { const l = m.get(k) ?? []; if (otrosOk(e, k)) vs.forEach((v) => { if (!l.includes(v)) l.push(v); }); m.set(k, l); }
    return [...m.entries()].map(([k, l]) => [k, k === L('Clase', 'Класс') || k === L('Escuela', 'Школа') || k === L('Tipo', 'Тип') ? [...l].sort((a, b) => a.localeCompare(b, 'es')) : l] as const);
  }, [lista, filtro]);
  const alternarFiltro = (k: string, v: string) => setFiltro((f) => { const l = f[k] ?? []; return { ...f, [k]: l.includes(v) ? l.filter((x) => x !== v) : [...l, v] }; });
  const alternar = (id: string) => setAbiertas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const c = apartados.find((x) => x.id === cat);
  return (
    <div className="conocimientos tarjeta">
      <Flotantes />
      {!cat && <h3 className="con-cabecera">{titulo ?? L('¿Qué quieres consultar?', 'Что хочешь посмотреть?')}</h3>}
      {cat && c && <div className="con-cabecera fila">
        <button type="button" className="btn con-atras" onClick={() => setCat('')}>‹ {L('Apartados', 'Разделы')}</button>
        <h3>{c.icono} {L(c.es, c.ru)}</h3>
      </div>}
      {!cat && <div className="con-portada">{apartados.map((x) => <button key={x.id} type="button" className="btn" onClick={() => setCat(x.id)}><span>{x.icono}</span> {L(x.es, x.ru)}</button>)}</div>}
      {cat && <>
        {arriba?.(cat)}
        <input className="campo con-buscar" type="search" value={q} placeholder={L(`Buscar en ${c ? c.es.toLowerCase() : ''}…`, `Поиск: ${c ? c.ru.toLowerCase() : ''}…`)} onChange={(e) => setQ(e.target.value)} />
        {grupos.map(([k, l]) => (l.length > 1 || (filtro[k] ?? []).length > 0) && <details key={k} className="con-filtros grupo-filtro" open={grupos.length === 1 || l.length <= 8 || undefined}>
          <summary><span className="etq-filtro">{k}</span>{(filtro[k] ?? []).length ? <b> · {filtro[k].join(', ')}</b> : <span className="nota pequena"> · {L('todos', 'все')}</span>}</summary>
          <button type="button" className={`chip-filtro ${!(filtro[k] ?? []).length ? 'activo' : ''}`} onClick={() => setFiltro({ ...filtro, [k]: [] })}>{L('Todos', 'Все')}</button>
          {[...l, ...(filtro[k] ?? []).filter((g) => !l.includes(g))].map((g) => <button key={g} type="button" className={`chip-filtro ${(filtro[k] ?? []).includes(g) ? 'activo' : ''}`} onClick={() => alternarFiltro(k, g)}>{g}</button>)}
        </details>)}
        {error && <p className="error">{error}</p>}
        {!lista && !error && <p className="vacio">{L('Cargando…', 'Загрузка…')}</p>}
        {filtradas && <p className="nota pequena">{filtradas.length} {L('entradas', 'записей')}{q ? L(' con esa búsqueda', ' по запросу') : ''}</p>}
        <ul className="con-lista">
          {filtradas?.map((e) => {
            const ab = abiertas.includes(e.id);
            return (
              <li key={e.id} className={ab ? 'abierta' : ''}>
                <button type="button" className="con-titulo" aria-expanded={ab} onClick={() => alternar(e.id)}>
                  <span className="flecha-plegar">{ab ? '▾' : '▸'}</span><strong>{e.nombre}</strong>{e.sub && <small>{e.sub}</small>}
                </button>
                {ab && <div className="con-cuerpo">{e.ver()}</div>}
              </li>
            );
          })}
        </ul>
      </>}
    </div>
  );
}
