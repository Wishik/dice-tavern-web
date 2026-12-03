import { useEffect, useState } from 'react';
import { Etiqueta, Numero } from '../ui';
import { esRecuperable, probRecuperar, recuperablePorDefecto } from '../municion';
import { td } from '../datosRu';
import { baseCargada, cargarObjetos, normalizarTexto, type ObjetoBase } from '../data';
import { L } from '../i18n';
import type { Item, TamanoCinturon } from '../types';
import { CINTURON_ESPACIOS, HABILIDADES } from '../rules';
import { opcionesBono, soloFijo } from '../bonosObjetos';

const CARAS_BONO = [2, 4, 6, 8, 10, 12];
/** Mejoras con número y dados a la vez (como los bonus de conjuros). */
const DADO_Y_NUMERO = ['ataque', 'dano', 'ataqueConjuro', 'danoConjuro'];
/** Mejoras de conjuros: llevan «Se aplica a» (tipo, escuela, clase). */
const CONJ = ['ataqueConjuro', 'danoConjuro', 'cdConjuro'];
import { tr } from '../ru';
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
  if (it.tipo === 'cinturon') return <EditorCinturon it={it} set={set} />;
  if (it.tipo === 'municion') return <EditorMunicion it={it} set={set} />;
  return null;
}

/** Munición: recuperable o no (una flecha explosiva no se recupera) y probabilidad de que caiga al suelo al disparar. */
function EditorMunicion({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const rec = esRecuperable(it);
  const poner = (v: boolean) => set((y) => { if (v === recuperablePorDefecto(y.nombre)) delete y.recuperable; else y.recuperable = v; });
  return (
    <div className="editor-objeto">
      <h4>🏹 {L('Munición', 'Боеприпасы')}</h4>
      <Etiqueta texto={L('Después de disparar', 'После выстрела')}>
        <div className="segmentado">
          <button type="button" className={rec ? 'activo' : ''} onClick={() => poner(true)}>♻️ {L('Recuperable', 'Можно подобрать')}</button>
          <button type="button" className={!rec ? 'activo' : ''} onClick={() => poner(false)}>💥 {L('Se destruye', 'Уничтожается')}</button>
        </div>
      </Etiqueta>
      {rec && <Etiqueta texto={L('Probabilidad de que caiga al suelo (10–50 %)', 'Шанс упасть на пол (10–50 %)')}><Numero valor={probRecuperar(it)} min={10} max={50} set={(n) => set((y) => { y.probRecuperar = Math.max(10, Math.min(50, n)); })} /></Etiqueta>}
      <p className="nota pequena">{rec ? L('Cada disparo tiene esa probabilidad de dejar la pieza en el suelo para recogerla; si no, se rompe o se pierde.', 'С таким шансом каждый выстрел оставит снаряд на полу; иначе он ломается или теряется.') : L('Cada disparo la gasta para siempre.', 'Каждый выстрел тратит её навсегда.')}</p>
    </div>
  );
}

function EditorCinturon({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const nombre = (t: TamanoCinturon) => (t === 'pequeño' ? L('Pequeño', 'Малый') : t === 'mediano' ? L('Mediano', 'Средний') : L('Grande', 'Большой'));
  return (
    <div className="editor-objeto">
      <h4>🎗️ {L('Datos del cinturón', 'Параметры пояса')}</h4>
      <Etiqueta texto={L('Tamaño (espacios de acceso rápido)', 'Размер (ячейки быстрого доступа)')}>
        <div className="segmentado">
          {(Object.keys(CINTURON_ESPACIOS) as TamanoCinturon[]).map((t) => (
            <button key={t} type="button" className={(it.cinturon ?? 'pequeño') === t ? 'activo' : ''} onClick={() => set((y) => { y.cinturon = t; })}>{nombre(t)} ({CINTURON_ESPACIOS[t]})</button>
          ))}
        </div>
      </Etiqueta>
      <p className="nota pequena">{L('Póntelo en el hueco «Cinturón» del equipo para usar sus espacios.', 'Надень в слот «Пояс», чтобы пользоваться его ячейками.')}</p>
    </div>
  );
}

/**
 * Mejoras que da el objeto mientras lo llevas equipado: +1 a la CA, +1 al daño, +2 a Constitución,
 * +1 a las salvaciones de Constitución, +2 a Sigilo… Se pueden poner varias.
 */
export function EditorBonos({ it, set }: { it: Item; set: (f: (y: Item) => void) => void }) {
  const opciones = opcionesBono(HABILIDADES.map((h) => ({ id: h.id, nombre: tr(h.nombre) })));
  const grupos = [...new Set(opciones.map((o) => o.grupo))];
  const bonos = it.bonos ?? [];
  const quitar = (i: number) => set((y) => { const l = (y.bonos ?? []).filter((_, k) => k !== i); if (l.length) y.bonos = l; else delete y.bonos; });
  const esArma = it.tipo === 'arma';
  return (
    <div className="editor-objeto editor-bonos">
      <h4>✨ {L('Mejoras que da', 'Что даёт')}</h4>
      {bonos.length === 0 && <p className="nota pequena">{L('Ninguna. Añade una si da algo: +1 a la CA, al ataque, al daño, a una característica, a una salvación, a una habilidad…', 'Ничего. Добавь, если предмет что-то даёт: +1 к КД, атаке, урону, характеристике, спасброску, навыку…')}</p>}
      {bonos.map((b, i) => <div key={i} className="bono-con-filtro">{DADO_Y_NUMERO.includes(b.donde) ? (
        // Ataque y daño como los bonus de conjuros: número y dados a la vez; el daño, con su tipo (sin tipo = el del arma).
        <div key={i} className="fila-bono fila-bono-dano">
          <select className="campo donde-bono" value={b.donde} onChange={(e) => { const donde = e.target.value; set((y) => { const l = [...(y.bonos ?? [])]; l[i] = soloFijo(donde) ? { donde, valor: l[i].valor || 1 } : { ...l[i], donde, ...(donde === 'dano' || donde === 'danoConjuro' ? {} : { tipo: undefined }), ...(CONJ.includes(donde) ? {} : { filtro: undefined }) }; y.bonos = l; }); }}>
            {grupos.map((g) => <optgroup key={g} label={tr(g)}>{opciones.filter((o) => o.grupo === g).map((o) => <option key={o.id} value={o.id}>{L(o.es, o.ru)}</option>)}</optgroup>)}
          </select>
          <span className="selector-dano dado-bono">
            {(() => {
              const [n, c] = (b.dado ?? '0d4').split('d').map((x) => parseInt(x, 10));
              const fijar = (nn: number, cc: number) => set((y) => { const l = [...(y.bonos ?? [])]; const z = { ...l[i] }; if (nn > 0) z.dado = `${nn}d${cc}`; else delete z.dado; l[i] = z; y.bonos = l; });
              return <>
                <select className="campo" value={n} onChange={(e) => fijar(+e.target.value, c)}><option value={0}>{L('Sin dados', 'Без костей')}</option>{Array.from({ length: 10 }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}</option>)}</select>
                {n > 0 && <select className="campo" value={c} onChange={(e) => fijar(n, +e.target.value)}>{CARAS_BONO.map((k) => <option key={k} value={k}>d{k}</option>)}</select>}
              </>;
            })()}
            <select className="campo" value={b.valor} onChange={(e) => set((y) => { const l = [...(y.bonos ?? [])]; l[i] = { ...l[i], valor: +e.target.value }; y.bonos = l; })}>
              {Array.from({ length: 21 }, (_, k) => k - 10).map((v) => <option key={v} value={v}>{v > 0 ? `+${v}` : v === 0 ? L('+0', '+0') : v}</option>)}
            </select>
          </span>
          {(b.donde === 'dano' || b.donde === 'danoConjuro') && <select className="campo" value={b.tipo ?? ''} onChange={(e) => set((y) => { const l = [...(y.bonos ?? [])]; const z = { ...l[i] }; if (e.target.value) z.tipo = e.target.value; else delete z.tipo; l[i] = z; y.bonos = l; })}>
            <option value="">{b.donde === 'dano' ? L('Tipo: el del arma', 'Тип: как у оружия') : L('Tipo: el del conjuro', 'Тип: как у заклинания')}</option>
            {TIPOS_DANO.map(([es, ru]) => <option key={es} value={es}>{L(es, ru)}</option>)}
          </select>}
          <button type="button" className="btn pequeno peligro" title={L('Quitar', 'Убрать')} onClick={() => quitar(i)}>✕</button>
        </div>
      ) : (
        <div key={i} className="fila-bono">
          <select className="campo valor-bono" value={b.dado ? 'dados' : b.valor} onChange={(e) => {
            const v = e.target.value;
            set((y) => { const l = [...(y.bonos ?? [])]; l[i] = v === 'dados' ? { donde: l[i].donde, valor: 0, dado: '1d4' } : { donde: l[i].donde, valor: +v }; y.bonos = l; });
          }}>
            {Array.from({ length: 21 }, (_, k) => k - 10).filter((v) => v !== 0).map((v) => <option key={v} value={v}>{v > 0 ? `+${v}` : v}</option>)}
            {!soloFijo(b.donde) && <option value="dados">🎲 {L('Dados', 'Кости')}</option>}
          </select>
          {b.dado && (() => {
            const [n, c] = b.dado.split('d').map((x) => parseInt(x, 10));
            const fijar = (nn: number, cc: number) => set((y) => { const l = [...(y.bonos ?? [])]; l[i] = { ...l[i], dado: `${nn}d${cc}` }; y.bonos = l; });
            return (
              <span className="selector-dano dado-bono">
                <select className="campo" value={n} onChange={(e) => fijar(+e.target.value, c)}>{Array.from({ length: 10 }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}</option>)}</select>
                <select className="campo" value={c} onChange={(e) => fijar(n, +e.target.value)}>{CARAS_BONO.map((k) => <option key={k} value={k}>d{k}</option>)}</select>
              </span>
            );
          })()}
          <select className="campo donde-bono" value={b.donde} onChange={(e) => {
            const donde = e.target.value;
            // La CA, la CD, la velocidad y las características no se tiran: si tenía dado, pasa a +1.
            set((y) => { const l = [...(y.bonos ?? [])]; const z = soloFijo(donde) && l[i].dado ? { donde, valor: 1 } : { ...l[i], donde }; if (!CONJ.includes(donde)) delete z.filtro; if (DADO_Y_NUMERO.includes(donde) && !z.dado && !z.valor) z.valor = 1; l[i] = z; y.bonos = l; });
          }}>
            {grupos.map((g) => (
              <optgroup key={g} label={tr(g)}>
                {opciones.filter((o) => o.grupo === g).map((o) => <option key={o.id} value={o.id}>{L(o.es, o.ru)}</option>)}
              </optgroup>
            ))}
          </select>
          <button type="button" className="btn pequeno peligro" title={L('Quitar', 'Убрать')} onClick={() => quitar(i)}>✕</button>
        </div>
      )}
      {CONJ.includes(b.donde) && <EditorFiltroConjuro filtro={b.filtro} set={(fl) => set((y) => { const l = [...(y.bonos ?? [])]; const z = { ...l[i] }; if (fl) z.filtro = fl; else delete z.filtro; l[i] = z; y.bonos = l; })} />}
      </div>)}
      <button type="button" className="btn pequeno" onClick={() => set((y) => { y.bonos = [...(y.bonos ?? []), { donde: 'CA', valor: 1 }]; })}>+ {L('Añadir mejora', 'Добавить бонус')}</button>
      <p className="nota pequena">{esArma
        ? L('Cuenta mientras lo llevas equipado. El ataque y el daño de un arma solo valen para esa arma.', 'Действует, пока предмет надет. Атака и урон оружия — только для этого оружия.')
        : L('Cuenta mientras lo llevas equipado (en su hueco del equipo o en una mano).', 'Действует, пока предмет надет (в своём слоте или в руке).')}{' '}{L('Los dados (+1d4…) se tiran y se suman solos al ataque, al daño, a la salvación o a la habilidad; la CA, la CD, la velocidad y las características solo admiten números.', 'Кости (+1d4…) бросаются и прибавляются сами к атаке, урону, спасброску или навыку; КД, СЛ, скорость и характеристики — только числа.')}</p>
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
  const b = baseCargada()?.find((o) => o.tipo === 'arma' && o.nombre === (it.detalles?.['Tipo de arma'] ?? it.nombre));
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

function SelectorMagico({ it, set, que }: { it: Item; set: (f: (y: Item) => void) => void; que: string }) {
  return (
    <Etiqueta texto={L(`Bonificador mágico (${que})`, `Магический бонус (${que})`)}>
      <select className="campo" value={it.magico ?? 0} onChange={(e) => set((y) => { const v = +e.target.value; if (v) y.magico = v; else delete y.magico; })}>
        {[0, 1, 2, 3].map((v) => <option key={v} value={v}>{v ? `+${v}` : L('Ninguno', 'Нет')}</option>)}
      </select>
    </Etiqueta>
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
        <SelectorMagico it={it} set={set} que={L('ataque y daño', 'атака и урон')} />
      </div>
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
        <SelectorMagico it={it} set={set} que={L('CA', 'КД')} />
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
        <SelectorMagico it={it} set={set} que={L('CA', 'КД')} />
      </div>
    </div>
  );
}
