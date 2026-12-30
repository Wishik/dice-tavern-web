import { useEffect, useState } from 'react';
import { Etiqueta } from '../ui';
import { esRecuperable, recuperablePorDefecto } from '../municion';
import { td } from '../datosRu';
import { baseCargada, cargarObjetos, normalizarTexto, type ObjetoBase } from '../data';
import { L } from '../i18n';
import { CALIDADES, type BonoItem, type Item } from '../types';
import { indiceCalidad } from '../huecos';
import { HABILIDADES } from '../rules';
import { SelectorMejora, iconoMejora } from './SelectorMejora';
import { fijoBono, opcionesBono, porcBono, soloFijo } from '../bonosObjetos';
import { CampoBono } from './CampoBono';
import { ARTESANO, INSTRUMENTOS } from '../elecciones';
import { EditorConjuroObjeto } from './ConjuroObjeto';

/** Mejoras de ataque y daño de armas y conjuros: número y dados a la vez. */
const esAtaqueODano = (d: string) => /^(ataque|dano)(:|$)|^arma:(ataque|dano)$|^(ataque|dano|cura)Conjuro$/.test(d);
/** Mejoras de daño: llevan tipo de daño (sin tipo = el del arma o el del conjuro). */
const esDano = (d: string) => /^dano(:|$)|^arma:dano$|^danoConjuro$/.test(d);
/** Mejoras de conjuros: llevan «Se aplica a» (tipo, escuela, clase). */
const CONJ = ['ataqueConjuro', 'danoConjuro', 'curaConjuro', 'cdConjuro', 'conjBono'];
const MAXIMOS = ['pgMax', 'pmMax'];
/** Competencias con nombre (armas, armaduras y escudos, herramientas): desplegable con los grupos y cada objeto del manual. */
export const CATS_COMP: Record<string, string[]> = {
  'comp:armas': ['Armas sencillas', 'Armas marciales', 'Armas exóticas', 'Armas sencillas cuerpo a cuerpo', 'Armas sencillas a distancia', 'Armas marciales cuerpo a cuerpo', 'Armas marciales a distancia', 'Armas exóticas cuerpo a cuerpo', 'Armas exóticas a distancia', 'Armas improvisadas'],
  'comp:armaduras': ['Armaduras ligeras', 'Armaduras medias', 'Armaduras pesadas', 'Escudos'],
  'comp:herramientas': ['Instrumentos musicales', 'Herramientas de artesano', 'Juegos', 'Vehículos terrestres', 'Vehículos acuáticos'],
};
const COMP_TEXTO: Record<string, true> = { 'comp:armas': true, 'comp:armaduras': true, 'comp:herramientas': true };
/** Opciones sueltas de cada competencia, sacadas de la base de objetos del manual. */
export function sueltasComp(donde: string, base: ObjetoBase[] | null): { grupo: string; l: string[] }[] {
  const nombres = (f: (o: ObjetoBase) => boolean) => [...new Set((base ?? []).filter(f).map((o) => o.nombre))].sort((x, y) => x.localeCompare(y, 'es'));
  if (donde === 'comp:armas') return [{ grupo: L('Armas', 'Оружие'), l: nombres((o) => o.tipo === 'arma') }];
  if (donde === 'comp:armaduras') return [{ grupo: L('Armaduras', 'Доспехи'), l: nombres((o) => o.tipo === 'armadura') }, { grupo: L('Escudos', 'Щиты'), l: nombres((o) => o.tipo === 'escudo') }];
  return [{ grupo: L('Herramientas', 'Инструменты'), l: [...new Set([...nombres((o) => o.tipo === 'herramienta' && o.categoria !== 'instrumentos musicales'), ...ARTESANO.map((x) => x.valor)])].sort((x, y) => x.localeCompare(y, 'es')) },
    { grupo: L('Instrumentos', 'Инструменты музыкальные'), l: INSTRUMENTOS.map((x) => x.valor) }];
}
function SelectorCompetencia({ donde, valor, set }: { donde: string; valor: string; set: (v: string) => void }) {
  const [base, setBase] = useState<ObjetoBase[] | null>(baseCargada());
  useEffect(() => { if (!base) cargarObjetos().then(setBase); }, [base]);
  const grupos = sueltasComp(donde, base);
  const todas = [...CATS_COMP[donde], ...grupos.flatMap((g) => g.l)];
  return (
    <select className="campo nota-bono" value={valor} onChange={(e) => set(e.target.value)}>
      <option value="">{L('— Elige —', '— Выбери —')}</option>
      {valor && !todas.includes(valor) && <option value={valor}>{valor}</option>}
      <optgroup label={L('Grupos', 'Группы')}>{CATS_COMP[donde].map((x) => <option key={x} value={x}>{td(x)}</option>)}</optgroup>
      {grupos.map((g) => <optgroup key={g.grupo} label={g.grupo}>{g.l.map((x) => <option key={x} value={x}>{td(x)}</option>)}</optgroup>)}
    </select>
  );
}
/** «-1d4» ↔ signo, cantidad y caras. */
import { tr } from '../ru';
import { CERRADURAS, cerraduraDe, TIPOS_CONTENEDOR, TRAMOS, ajustarContenedor, litrosDe, nombreContenedor, tipoContenedor, tramoCercano } from '../contenedoresTam';
import { textoPC } from '../monedero';
import { capacidadU } from '../huecos';
import { leerPrecio } from '../rules';
import { Numero } from '../ui';
import type { Tamano } from '../types';
import { EditorFiltroConjuro } from './Desglose';

/**
 * Campos de combate de un objeto propio: daño y propiedades de un arma, CA de una armadura o escudo,
 * y bonificador mágico. Todo se guarda en `detalles` con el mismo formato que la base de objetos,
 * así Combate y la CA lo leen igual que un arma del manual.
 */
export function EditorObjeto({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  if (it.tipo === 'arma') return <EditorArma it={it} set={set} />;
  if (it.tipo === 'armadura') return <EditorArmadura it={it} set={set} />;
  if (it.tipo === 'escudo') return <EditorEscudo it={it} set={set} />;
  if (it.tipo === 'cinturon' || it.tipo === 'mochila') return <EditorCinturon it={it} set={set} />;
  if (tipoContenedor(it)) return <EditorContenedor it={it} set={set} />;
  if (it.tipo === 'ropa') return <EditorRopa it={it} set={set} />;
  return null;
}

/** Munición: recuperable (cada disparo tiene al azar un 10–50 % de caer al suelo) o se destruye (una flecha explosiva). */
export function SelectorRecuperable({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const rec = esRecuperable(it);
  const poner = (v: boolean) => set((y) => { if (v === recuperablePorDefecto(y.nombre)) delete y.recuperable; else y.recuperable = v; });
  return (
    <div className="selector-recuperable">
      <Etiqueta texto={L('Después de disparar', 'После выстрела')}>
        <div className="segmentado">
          <button type="button" className={rec ? 'activo' : ''} onClick={() => poner(true)}>♻️ {L('Recuperable', 'Можно подобрать')}</button>
          <button type="button" className={!rec ? 'activo' : ''} onClick={() => poner(false)}>💥 {L('Se destruye', 'Уничтожается')}</button>
        </div>
      </Etiqueta>
      <p className="nota pequena">{rec ? L('En cada disparo hay entre un 10 y un 50 % (al azar) de que quede en el suelo para recogerla; si no, se pierde.', 'При каждом выстреле шанс 10–50 % (случайно), что снаряд останется на полу; иначе он теряется.') : L('Cada disparo la gasta para siempre.', 'Каждый выстрел тратит её навсегда.')}</p>
    </div>
  );
}

function EditorCinturon({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const mochila = it.tipo === 'mochila';
  return (
    <div className="editor-objeto">
      <h4>{mochila ? '🎒' : '🎗️'} {L('Calidad', 'Качество')}</h4>
      <div className="segmentado">
        {CALIDADES.map((c, i) => (
          <button key={c.id} type="button" className={indiceCalidad(it.calidad) === i ? 'activo' : ''} onClick={() => set((y) => { y.calidad = c.id; })}>
            {L(c.es, c.ru)} ({mochila ? `+${i + 1} FUE` : `${c.cinturon} ${L('huecos', 'яч.')}`})
          </button>
        ))}
      </div>
      <p className="nota pequena">{mochila
        ? L('La calidad marca cuántos huecos de FUE puedes usar (si tu FUE llega: 12, 14, 16, 18, 20). Póntela en el hueco «Mochila» del equipo.', 'Качество задаёт, сколько ячеек Силы можно использовать (если хватает Силы: 12, 14, 16, 18, 20). Надень в слот «Рюкзак».')
        : L('La calidad marca los huecos de acceso rápido. Póntelo en el hueco «Cinturón» del equipo.', 'Качество задаёт ячейки быстрого доступа. Надень в слот «Пояс».')}</p>
    </div>
  );
}

/**
 * Mejoras que da el objeto mientras lo llevas equipado: +1 a la CA, +1 al daño, +2 a Constitución,
 * +1 a las salvaciones de Constitución, +2 a Sigilo… Se pueden poner varias.
 */
export function EditorBonos({ it, set: setOrig }: { it: Item; set: (f: (y: Item) => void) => void }) {
  // Cualquier cambio deja el objeto en el formato nuevo de mejoras (ver migrarObjetos).
  const set = (f: (y: Item) => void) => setOrig((y) => { f(y); y.bonosV2 = true; });
  const opciones = opcionesBono(HABILIDADES.map((h) => ({ id: h.id, nombre: tr(h.nombre) })));
  const bonos = it.bonos ?? [];
  const cambiar = (i: number, f: (b: BonoItem) => BonoItem) => set((y) => { const l = [...(y.bonos ?? [])]; l[i] = f({ ...l[i] }); y.bonos = l; });
  const quitar = (i: number) => set((y) => { const l = (y.bonos ?? []).filter((_, k) => k !== i); if (l.length) y.bonos = l; else delete y.bonos; });
  const esArma = it.tipo === 'arma' || it.tipo === 'municion';
  /** Al cambiar de mejora se limpian los campos que la nueva no usa. */
  const nuevoDonde = (b: BonoItem, donde: string): BonoItem => {
    if (donde === 'nota') return { donde, valor: 0, texto: b.texto ?? '' };
    if (donde.startsWith('comp:hab:') || donde.startsWith('comp:salv:') || donde.startsWith('pericia:')) return { donde, valor: 0 };
    if (COMP_TEXTO[donde]) return { donde, valor: 0, texto: '' };
    if (donde === 'conjuro') return { donde, valor: 0, ...(b.conjuro ? { conjuro: b.conjuro } : {}) };
    if (MAXIMOS.includes(donde)) { const pc = MAXIMOS.includes(b.donde) ? porcBono(b) : 0; return { donde, valor: MAXIMOS.includes(b.donde) ? fijoBono(b) : b.valor, ...(pc ? { porc: pc } : {}) }; }
    const z: BonoItem = { donde, valor: b.donde === 'nota' ? 0 : fijoBono(b), ...(b.dado && !soloFijo(donde) ? { dado: b.dado } : {}) };
    if (esDano(donde) && b.tipo) z.tipo = b.tipo;
    if (CONJ.includes(donde) && b.filtro) z.filtro = b.filtro;
    return z;
  };
  // Mejora que se está eligiendo: índice de la fila, o 'nueva' para añadir una.
  const [eligiendo, setEligiendo] = useState<number | 'nueva' | null>(null);
  const selectorDonde = (b: BonoItem, i: number) => {
    const o = opciones.find((x) => x.id === b.donde);
    return (
      <button type="button" className="campo donde-bono boton-mejora" onClick={() => setEligiendo(i)}>
        <span className="chip-icono">{iconoMejora(o?.grupo ?? '')}</span><span className="texto-mejora">{o ? L(o.es, o.ru) : b.donde}</span><span className="flecha-mejora">▾</span>
      </button>
    );
  };
  /** [±][X]d[Y] [±][Z], [±][%] [±][Z] o solo [±][Z], según la mejora. */
  const campoValor = (b: BonoItem, i: number) => {
    const modo = MAXIMOS.includes(b.donde) ? 'pct' : soloFijo(b.donde) ? 'fijo' : 'dado';
    const v = { dado: b.dado, valor: fijoBono(b), porc: porcBono(b) || undefined };
    return <CampoBono key={`${i}-${modo}`} modo={modo} v={v} set={(n) => cambiar(i, (x) => {
      const z: BonoItem = { ...x, valor: n.valor };
      delete z.pct; delete z.porc; delete z.dado;
      if (modo === 'pct' && n.porc) z.porc = n.porc;
      if (modo === 'dado' && n.dado) z.dado = n.dado;
      return z;
    })} />;
  };
  return (
    <div className="editor-objeto editor-bonos">
      <h4>✨ {L('Mejoras que da', 'Что даёт')}</h4>
      {bonos.length === 0 && <p className="nota pequena">{L('Ninguna. Añade una si da algo: PG, CA, ataque, daño, conjuros, velocidad, características, salvaciones, habilidades, competencias, ataques o conjuros por turno, un conjuro o una nota.', 'Ничего. Добавь, если предмет что-то даёт: хиты, КД, атаку, урон, заклинания, скорость, характеристики, спасброски, навыки или заметку.')}</p>}
      {bonos.map((b, i) => (
        <div key={i} className="bono-con-filtro">
          <div className={`fila-bono ${esAtaqueODano(b.donde) ? 'fila-bono-dano' : ''}`}>
            {selectorDonde(b, i)}
            {b.donde.startsWith('comp:hab:') || b.donde.startsWith('comp:salv:') ? <span className="nota pequena sin-valor">{L('Te hace competente mientras lo llevas equipado.', 'Даёт владение, пока предмет надет.')}</span>
              : b.donde.startsWith('pericia:') ? <span className="nota pequena sin-valor">{L('Pericia (y competencia, si no la tenías) mientras lo llevas equipado.', 'Компетентность (и владение, если не было), пока предмет надет.')}</span>
              : COMP_TEXTO[b.donde] ? <SelectorCompetencia donde={b.donde} valor={b.texto ?? ''} set={(v) => cambiar(i, (x) => ({ ...x, texto: v }))} />
              : b.donde === 'conjuro' ? null
              : b.donde === 'nota' ? <input className="campo nota-bono" value={b.texto ?? ''} placeholder={L('Ej.: Resistencia al daño de fuego', 'Напр.: сопротивление огню')} onChange={(e) => cambiar(i, (x) => ({ ...x, texto: e.target.value }))} />
              : campoValor(b, i)}
            {esDano(b.donde) && <select className="campo" value={b.tipo ?? ''} onChange={(e) => cambiar(i, (x) => { const z = { ...x }; if (e.target.value) z.tipo = e.target.value; else delete z.tipo; return z; })}>
              <option value="">{b.donde === 'danoConjuro' ? L('Tipo: el del conjuro', 'Тип: как у заклинания') : L('Tipo: el del arma', 'Тип: как у оружия')}</option>
              {TIPOS_DANO.map(([es, ru]) => <option key={es} value={es}>{L(es, ru)}</option>)}
            </select>}
            <button type="button" className="btn pequeno peligro" title={L('Quitar', 'Убрать')} onClick={() => quitar(i)}>✕</button>
          </div>
          {b.donde === 'conjuro' && <EditorConjuroObjeto c={b.conjuro} set={(c) => cambiar(i, (x) => { const z = { ...x }; if (c) z.conjuro = c; else delete z.conjuro; return z; })} />}
          {CONJ.includes(b.donde) && <EditorFiltroConjuro filtro={b.filtro} set={(fl) => cambiar(i, (x) => { const z = { ...x }; if (fl) z.filtro = fl; else delete z.filtro; return z; })} />}
          {MAXIMOS.includes(b.donde) && <p className="nota pequena">{L(`El % se calcula sobre ${b.donde === 'pgMax' ? 'los PG máximos' : 'el maná máximo'} base (sin otros bonus) y se redondea a la baja; luego se suma el número.`, '% считается от базового максимума (без других бонусов), округляется вниз; потом прибавляется число.')}</p>}
        </div>
      ))}
      <button type="button" className="btn pequeno" onClick={() => setEligiendo('nueva')}>+ {L('Añadir mejora', 'Добавить бонус')}</button>
      {eligiendo !== null && <SelectorMejora opciones={opciones} actual={eligiendo === 'nueva' ? undefined : bonos[eligiendo]?.donde} onClose={() => setEligiendo(null)}
        onElegir={(id) => { if (eligiendo === 'nueva') set((y) => { y.bonos = [...(y.bonos ?? []), nuevoDonde({ donde: id, valor: 0 }, id)]; }); else cambiar(eligiendo, (x) => nuevoDonde(x, id)); }} />}
      <p className="nota pequena">{L('Solo cuenta mientras el objeto está equipado en su casilla (armas y escudos en las manos). Pulsa ± para cambiar entre más y menos; escribe cuántos dados y el número. Los dados se tiran y se suman solos. «Del arma» vale solo para esta arma; «con armas» para todas las que uses.', 'Действует, только пока предмет надет в своём слоте (оружие и щиты — в руках). ± меняет плюс и минус; впиши число костей и число. Кости бросаются сами. «Оружия» — только это оружие; «оружием» — любое.')}</p>
    </div>
  );
}

const CARAS = [4, 6, 8, 10, 12, 20];
const TIPOS_DANO: [string, string][] = [
  ['Contundente', 'дробящий'], ['Cortante', 'рубящий'], ['Perforante', 'колющий'], ['Ácido', 'кислота'], ['Frío', 'холод'], ['Fuego', 'огонь'],
  ['Fuerza', 'силовое поле'], ['Necrótico', 'некротический'], ['Psíquico', 'психический'], ['Radiante', 'излучение'], ['Relámpago', 'молния'], ['Trueno', 'звук'], ['Veneno', 'яд'], ['Verdadero', 'чистый'],
];
/** Categorías de arma: [nombre, ruso, categoría en la base del manual]. */
export const CATS_ARMA: [string, string, string][] = [
  ['Arma sencilla cuerpo a cuerpo', 'Простое, ближний бой', 'armas sencillas cuerpo a cuerpo'], ['Arma sencilla a distancia', 'Простое, дальний бой', 'armas sencillas a distancia'],
  ['Arma marcial cuerpo a cuerpo', 'Воинское, ближний бой', 'armas marciales cuerpo a cuerpo'], ['Arma marcial a distancia', 'Воинское, дальний бой', 'armas marciales a distancia'],
  ['Arma exótica cuerpo a cuerpo', 'Экзотическое, ближний бой', 'armas exóticas cuerpo a cuerpo'], ['Arma exótica a distancia', 'Экзотическое, дальний бой', 'armas exóticas a distancia'],
];
export const CATS_ARMADURA: [string, string, string, string][] = [
  ['ligera', 'Armadura ligera', 'Лёгкий доспех', 'armaduras ligeras'], ['media', 'Armadura media', 'Средний доспех', 'armaduras medias'], ['pesada', 'Armadura pesada', 'Тяжёлый доспех', 'armaduras pesadas'],
];
/** Categoría de un arma: la guardada o, si viene del manual, la de la base. */
export function categoriaArma(it: Item): string {
  const c = it.detalles?.['Categoría'];
  if (c === 'Arma exótica') return CATS_ARMA[4][0];
  if (c) return c;
  const n = it.detalles?.['Tipo de arma'] ?? it.nombre;
  const b = baseCargada()?.find((o) => o.tipo === 'arma' && (o.nombre === n || o.nombre === n.replace(/\s*\(.*\)\s*$/, '')));
  return CATS_ARMA.find((x) => x[2] === b?.categoria)?.[0] ?? CATS_ARMA[0][0];
}
export const tipoArmadura = (it: Item) => { const ca = it.detalles?.['Clase de armadura'] ?? ''; return /m[aá]x/i.test(ca) ? 'media' : /destreza/i.test(ca) || !ca ? 'ligera' : 'pesada'; };
const escribirCA = (b: number, t: string) => t === 'ligera' ? `${b} + modificador de Destreza` : t === 'media' ? `${b} + modificador de Destreza (máx.2)` : `${b}`;
/** Valor del desplegable «Categoría»: las armas y armaduras van con su subcategoría. */
export const valorCategoria = (it: Item) => it.tipo === 'arma' ? `arma|${categoriaArma(it)}` : it.tipo === 'armadura' ? `armadura|${tipoArmadura(it)}` : it.tipo === 'pocion' ? 'consumible' : it.tipo;
/** Pone la subcategoría elegida (el tipo ya está puesto). */
export function ponerSubcategoria(y: Item, sub: string) {
  y.detalles = { ...(y.detalles ?? {}) };
  if (y.tipo === 'arma') { if (y.detalles['Categoría'] !== sub) delete y.detalles['Tipo de arma']; y.detalles['Categoría'] = sub; }
  if (y.tipo === 'armadura') {
    if (tipoArmadura(y) !== sub) delete y.detalles['Tipo de armadura'];
    y.detalles['Clase de armadura'] = escribirCA(parseInt(y.detalles['Clase de armadura'] ?? '', 10) || (sub === 'ligera' ? 11 : sub === 'media' ? 12 : 14), sub);
  }
}

/** Elegir el arma o armadura exacta del manual (daga, hacha, cota de malla…), con buscador: copia sus datos. */
function ElegirBase({ titulo, cat, actual, onElegir }: { titulo: string; cat: string; actual?: string; onElegir: (o: ObjetoBase) => void }) {
  const [base, setBase] = useState<ObjetoBase[] | null>(baseCargada());
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => { if (!base) cargarObjetos().then(setBase); }, [base]);
  const lista = (base ?? []).filter((o) => o.categoria === cat && (!q.trim() || normalizarTexto(o.nombre).includes(normalizarTexto(q.trim())) || normalizarTexto(td(o.nombre)).includes(normalizarTexto(q.trim()))));
  return (
    <Etiqueta texto={titulo}>
      <button type="button" className="campo elegir-base" onClick={() => setAbierto(!abierto)}>{actual ? td(actual) : L('— Elige —', '— Выбери —')} ▾</button>
      {abierto && <div className="buscador">
        <input className="campo" autoFocus value={q} placeholder={L('Buscar…', 'Поиск…')} onChange={(e) => setQ(e.target.value)} />
        <ul className="resultados">
          {lista.map((o) => <li key={o.nombre}><button type="button" onClick={() => { onElegir(o); setAbierto(false); setQ(''); }}>
            <span className="res-conjuro"><strong>{td(o.nombre)}</strong><small>{[o.detalles?.['Daño'], o.detalles?.['Propiedades'], o.detalles?.['Clase de armadura'] && `${L('CA', 'КД')} ${o.detalles['Clase de armadura']}`, o.precio].filter((x) => x && x !== '--').join(' · ')}</small></span>
          </button></li>)}
          {base && !lista.length && <li className="vacio">{L('Nada con ese nombre.', 'Ничего не найдено.')}</li>}
          {!base && <li className="vacio">{L('Cargando…', 'Загрузка…')}</li>}
        </ul>
      </div>}
    </Etiqueta>
  );
}
/** Propiedades que se marcan; las que llevan algo entre paréntesis lo sacan de «distancia» o «dado versátil». */
const PROPS: { id: string; es: string; ru: string; re: RegExp }[] = [
  { id: 'Ligera', es: 'Ligera', ru: 'Лёгкое', re: /\bliger[ao]\b/i },
  { id: 'Sutil', es: 'Sutil', ru: 'Фехтовальное', re: /\bsutil\b/i },
  { id: 'Pesada', es: 'Pesada', ru: 'Тяжёлое', re: /\bpesad[ao]\b/i },
  { id: 'A dos manos', es: 'A dos manos', ru: 'Двуручное', re: /dos manos/i },
  { id: 'Gran alcance', es: 'Gran alcance', ru: 'Досягаемость', re: /gran alcance/i },
  { id: 'Recarga', es: 'Recarga', ru: 'Перезарядка', re: /\brecarga\b/i },
  { id: 'Arrojadiza', es: 'Arrojadiza', ru: 'Метательное', re: /arrojadiz/i },
  { id: 'Munición', es: 'Munición', ru: 'Боеприпасы', re: /munici[oó]n/i },
  { id: 'Versátil', es: 'Versátil', ru: 'Универсальное', re: /vers[aá]til/i },
];

const leerDano = (s: string) => {
  const m = s.trim().match(/^(\d*)d(\d+)\s*(.*)$/i);
  if (m) return { n: parseInt(m[1] || '1', 10), caras: parseInt(m[2], 10), tipo: m[3] };
  const k = s.trim().match(/^(\d+)\s*(.*)$/);
  return { n: 0, caras: k ? parseInt(k[1], 10) : 6, tipo: k ? k[2] : '' };
};
const escribirDano = (n: number, caras: number, tipo: string) => `${n ? `${n}d${caras}` : caras}${tipo ? ` ${tipo}` : ''}`;

function SelectorDado({ valor, set, fijo }: { valor: { n: number; caras: number }; set: (n: number, caras: number) => void; fijo?: boolean }) {
  return (
    <span className="selector-dano">
      <select className="campo" value={valor.n} onChange={(e) => set(+e.target.value, valor.n === 0 && +e.target.value ? 6 : valor.caras)}>
        {fijo && <option value={0}>{L('Fijo', 'Число')}</option>}
        {Array.from({ length: 12 }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}</option>)}
      </select>
      {valor.n === 0
        ? <input className="campo" inputMode="numeric" value={valor.caras} onChange={(e) => set(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)} />
        : <select className="campo" value={valor.caras} onChange={(e) => set(valor.n, +e.target.value)}>{CARAS.map((c) => <option key={c} value={c}>d{c}</option>)}</select>}
    </span>
  );
}

const tipoRu = (t: string) => TIPOS_DANO.find(([es]) => es.toLowerCase() === t.toLowerCase());
/** «Cortante o perforante» → ['Cortante', 'Perforante'] (con el nombre bien escrito de la lista). */
const tiposDe = (t: string) => t.split(/\s+o\s+|\s*[,/]\s*/i).map((x) => tipoRu(x.trim())?.[0] ?? '').filter(Boolean);
const unirTipos = (l: string[]) => l.map((x, i) => (i ? x.toLowerCase() : x)).join(' o ');

function EditorArma({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const det = it.detalles ?? {};
  const dano = leerDano(det['Daño'] ?? '1d6 Cortante');
  const props = det['Propiedades'] ?? '';
  const extra = leerDano(it.danoExtra ?? '');
  const rango = props.match(/\((?:alcance\s*)?(\d+\s*\/\s*\d+)\)/i)?.[1] ?? '';
  const versatil = props.match(/vers[aá]til\s*\((\d+d\d+)\)/i)?.[1] ?? '';
  const marcadas = PROPS.filter((x) => x.re.test(props)).map((x) => x.id);
  const setDet = (k: string, v: string) => set((y) => { y.detalles = { ...(y.detalles ?? {}), [k]: v }; if (!v) delete y.detalles[k]; });
  /** Rehace «Propiedades» a partir de las casillas, la distancia y el dado versátil. */
  const armar = (ids: string[], r: string, v: string) => ids.map((id) =>
    id === 'Arrojadiza' ? `Arrojadiza (${r || '20/60'})` : id === 'Munición' ? `Munición (alcance ${r || '80/320'})` : id === 'Versátil' ? `Versátil (${v || '1d8'})` : id).join(', ');
  const cambiarProps = (ids: string[], r = rango, v = versatil) => setDet('Propiedades', armar(ids, r, v));
  const conDistancia = marcadas.includes('Arrojadiza') || marcadas.includes('Munición');
  return (
    <div className="editor-objeto">
      <h4>⚔️ {L('Datos del arma', 'Параметры оружия')}</h4>
      <div className="rejilla-campos">
        <ElegirBase titulo={L('Tipo de arma', 'Вид оружия')} cat={CATS_ARMA.find((x) => x[0] === categoriaArma(it))?.[2] ?? ''} actual={det['Tipo de arma']}
          onElegir={(o) => set((y) => { y.detalles = { ...(y.detalles ?? {}), ...o.detalles, 'Categoría': categoriaArma(it), 'Tipo de arma': o.nombre }; if (!y.precio) y.precio = o.precio; })} />
        <Etiqueta texto={L('Daño', 'Урон')}><SelectorDado fijo valor={dano} set={(n, c) => setDet('Daño', escribirDano(n, c, dano.tipo))} /></Etiqueta>
      </div>
      {!det['Tipo de arma'] && <p className="nota pequena aviso-bloqueo">⚠️ {L('Elige el tipo de arma (el arma base: daga, espadón…). Sirve para saber si eres competente con ella.', 'Выбери вид оружия (базовое: кинжал, двуручный меч…). По нему определяется владение.')}</p>}
      <Etiqueta texto={L('Tipo de daño (puedes marcar varios: «cortante o perforante»)', 'Тип урона (можно несколько: «рубящий или колющий»)')}>
        <div className="chips-estados">
          {TIPOS_DANO.map(([es, ru]) => {
            const lista = tiposDe(dano.tipo);
            const on = lista.includes(es);
            const nueva = on ? lista.filter((t) => t !== es) : [...lista, es];
            return <button key={es} type="button" className={`chip pot${on ? ' activo' : ''}`} onClick={() => { if (nueva.length) setDet('Daño', escribirDano(dano.n, dano.caras, unirTipos(nueva))); }}>{on ? '✓ ' : ''}{L(es, ru)}</button>;
          })}
        </div>
      </Etiqueta>
      <Etiqueta texto={L('Propiedades', 'Свойства')}>
        <div className="chips-estados">
          {PROPS.map((x) => {
            const on = marcadas.includes(x.id);
            return <button key={x.id} type="button" className={`chip pot${on ? ' activo' : ''}`} onClick={() => cambiarProps(on ? marcadas.filter((m) => m !== x.id) : [...marcadas, x.id])}>{on ? '✓ ' : ''}{L(x.es, x.ru)}</button>;
          })}
        </div>
      </Etiqueta>
      <div className="rejilla-campos">
        {conDistancia && <Etiqueta texto={L('Distancia (pies)', 'Дистанция (фт)')}><input className="campo" value={rango} placeholder="20/60" onChange={(e) => cambiarProps(marcadas, e.target.value.replace(/[^\d/]/g, ''))} /></Etiqueta>}
        {marcadas.includes('Versátil') && <Etiqueta texto={L('Daño a dos manos', 'Урон двумя руками')}>
          <SelectorDado valor={leerDano(versatil || '1d8')} set={(n, c) => cambiarProps(marcadas, rango, `${n || 1}d${c}`)} />
        </Etiqueta>}
      </div>
      <p className="nota pequena">{L('Equípalo en una mano o ponlo en el cinturón y saldrá en Combate. Allí eliges con qué característica atacas.', 'Возьми в руку или повесь на пояс — оно появится во вкладке «Бой». Там же выбирается характеристика атаки.')}</p>
    </div>
  );
}

function EditorArmadura({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const det = it.detalles ?? {};
  const ca = det['Clase de armadura'] ?? '11 + modificador de Destreza';
  const base = parseInt(ca, 10) || 10;
  const tipo = tipoArmadura(it);
  const escribir = escribirCA;
  const setDet = (k: string, v: string) => set((y) => { y.detalles = { ...(y.detalles ?? {}), [k]: v }; });
  return (
    <div className="editor-objeto">
      <h4>🛡️ {L('Datos de la armadura', 'Параметры доспеха')}</h4>
      <div className="rejilla-campos">
        <ElegirBase titulo={L('Tipo de armadura', 'Вид доспеха')} cat={CATS_ARMADURA.find((x) => x[0] === tipo)![3]} actual={det['Tipo de armadura']}
          onElegir={(o) => set((y) => { y.detalles = { ...(y.detalles ?? {}), ...o.detalles, 'Tipo de armadura': o.nombre }; if (!y.precio) y.precio = o.precio; })} />
        <Etiqueta texto={L('CA base', 'Базовый КД')}><input className="campo" inputMode="numeric" value={base} onChange={(e) => setDet('Clase de armadura', escribir(parseInt(e.target.value.replace(/\D/g, ''), 10) || 10, tipo))} /></Etiqueta>
        <Etiqueta texto={L('Fuerza mínima', 'Мин. Сила')}><input className="campo" inputMode="numeric" value={/^\d+$/.test(det['Fuerza'] ?? '') ? det['Fuerza'] : ''} placeholder="—" onChange={(e) => setDet('Fuerza', e.target.value.replace(/\D/g, '') || '--')} /></Etiqueta>
      </div>
      <label className="check-linea"><input type="checkbox" checked={/desventaja/i.test(det['Sigilo'] ?? '')} onChange={(e) => setDet('Sigilo', e.target.checked ? 'Desventaja' : '--')} /> {L('Desventaja en Sigilo', 'Помеха на Скрытность')}</label>
      <p className="nota pequena">{L('Póntela en «Armadura» y la CA se calcula sola.', 'Надень в слот «Доспех» — КД посчитается сам.')}</p>
    </div>
  );
}

function EditorEscudo({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const b = parseInt((it.detalles?.['Clase de armadura'] ?? '+2').replace(/[^\d-]/g, ''), 10) || 2;
  return (
    <div className="editor-objeto">
      <h4>🔰 {L('Datos del escudo', 'Параметры щита')}</h4>
      <div className="rejilla-campos">
        <ElegirBase titulo={L('Tipo de escudo', 'Вид щита')} cat="escudos" actual={it.detalles?.['Tipo de escudo']}
          onElegir={(o) => set((y) => { y.detalles = { ...(y.detalles ?? {}), ...o.detalles, 'Tipo de escudo': o.nombre }; if (!y.precio) y.precio = o.precio; })} />
        <Etiqueta texto={L('CA que da', 'Бонус КД')}><input className="campo" inputMode="numeric" value={b} onChange={(e) => set((y) => { y.detalles = { ...(y.detalles ?? {}), 'Clase de armadura': `+${parseInt(e.target.value.replace(/\D/g, ''), 10) || 2}` }; })} /></Etiqueta>
      </div>
    </div>
  );
}

/** Bolsa, saco, cesta, cofre o barril: se elige el tamaño y la capacidad en unidades (Катя 29-dic). */
function EditorContenedor({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const tipo = tipoContenedor(it)!;
  const t = TIPOS_CONTENEDOR[tipo];
  const tam = (it.tamano && t.tamanos.includes(it.tamano) ? it.tamano : t.tamanos[0]) as Tamano;
  const cap = capacidadU(it);
  // Катя 30-dic: el tamaño se elige por tramos y el objeto se llama «Bolsa pequeña», «Cofre mediano»…
  const valor = `${tam}:${TRAMOS[tam].includes(cap) ? cap : tramoCercano(tam, cap)}`;
  useEffect(() => { if (!TRAMOS[tam].includes(cap) || it.nombre !== nombreContenedor(tipo, tam)) set((y) => { ajustarContenedor(y, tam, tramoCercano(tam, cap), TRAMOS[tam].includes(cap)); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rejilla-campos">
      <Etiqueta texto={L('Tamaño y capacidad', 'Размер и вместимость')}>
        <select className="campo" value={valor} onChange={(e) => { const [n, c] = e.target.value.split(':'); set((y) => { ajustarContenedor(y, n as Tamano, Number(c)); }); }}>
          {t.tamanos.flatMap((x) => TRAMOS[x].map((c) => <option key={`${x}:${c}`} value={`${x}:${c}`}>{nombreContenedor(tipo, x)} · {L('volumen', 'объём')} {c}</option>))}
        </select>
      </Etiqueta>
      {t.cerradura && <Etiqueta texto={L('Cerradura', 'Замок')}>
        <select className="campo" value={cerraduraDe(it).nombre} onChange={(e) => { const v = e.target.value; set((y) => { y.detalles = { ...(y.detalles ?? {}), Cerradura: v }; ajustarContenedor(y, tam, cap); }); }}>
          {CERRADURAS.map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre} · CD {c.cd} · +{textoPC(c.pc)}</option>)}
        </select>
      </Etiqueta>}
      <p className="nota pequena ancho-completo">{L(`Volumen: cada 100 es un hueco y cada hueco lleva un solo tipo de objeto. Moneda ½, diminuto 1, pequeño 20, mediano 100, grande 200, enorme 300${t.clase === 'rigido' ? ' (en este rígido, lo mediano o mayor ocupa el 80 %)' : ''}. Precio: ${it.precio}${t.litros ? ` · ${litrosDe(cap)} L` : ''}.`, `Цена: ${it.precio}`)}</p>
    </div>
  );
}

/** Ropa: los bolsillos ocultos y el forro acorazado se eligen al adquirirla (Катя 29-dic); suman su precio. */
function EditorRopa({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const q = CALIDADES[indiceCalidad(it.calidad)];
  const pc = (s: string) => { const r = leerPrecio(s); return r ? Math.round(r.cantidad * ({ PC: 1, PP: 10, PE: 20, PO: 100, PL: 1000, PM: 10000 } as Record<string, number>)[r.moneda]) : 0; };
  const sumar = (y: Item, delta: number) => { const t = Math.max(0, pc(y.precio) + delta); y.precio = t % 100 === 0 ? `${t / 100}po` : t % 10 === 0 ? `${t / 10}pp` : `${t}pc`; };
  const oculto = (k: number) => !!it.bolsillos?.[k]?.oculto;
  const alternarBolsillo = (k: number) => set((y) => {
    y.bolsillos = [0, 1].map((j) => y.bolsillos?.[j] ?? { item: null });
    const si = !y.bolsillos[k].oculto;
    y.bolsillos[k] = { ...y.bolsillos[k], oculto: si };
    sumar(y, (si ? 1 : -1) * q.ropa.bolsillo * 100);
  });
  return (
    <div className="ancho-completo">
      <p className="nota pequena">{L('Se elige ahora, al adquirirla (después ya no se puede cambiar):', 'Выбирается сейчас, при покупке:')}</p>
      {[0, 1].map((k) => <label key={k} className="casilla"><input type="checkbox" checked={oculto(k)} onChange={() => alternarBolsillo(k)} /> {L(`Bolsillo ${k + 1} oculto (+${q.ropa.bolsillo} po, CD ${q.ropa.cd})`, `Карман ${k + 1} потайной (+${q.ropa.bolsillo} зм)`)}</label>)}
      <label className="casilla"><input type="checkbox" checked={!!it.acorazada} onChange={() => set((y) => { y.acorazada = !y.acorazada; sumar(y, (y.acorazada ? 1 : -1) * 35000); })} /> {L('Forro acorazado (+350 po; −2 al daño contundente, perforante o cortante no mágico; −5 pies)', 'Бронированная подкладка (+350 зм)')}</label>
    </div>
  );
}
