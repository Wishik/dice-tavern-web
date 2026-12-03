import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { L, idioma } from '../i18n';
import { td } from '../datosRu';
import { ListaDatos, TextoLargo } from '../ui';
import { cargar, cargarObjetos, normalizarTexto, type Clase, type Conjuro, type Dote, type ObjetoBase, type Razas, type RasgoDef, type Trasfondo } from '../data';
import { imagenRaza } from '../imagenesRazas';
import { ESTADOS } from '../estados';
import { FichaConjuro } from './TabMagia';
import { BloqueMonstruo, type Monstruo } from './Combate';

/** Una entrada de la enciclopedia: nombre, una línea debajo y su ficha al abrirla. */
interface Entrada { id: string; nombre: string; sub?: string; buscar?: string; ver: () => ReactNode }
interface Montura { nombre: string; tamano: string; ca: number; pg: number; dadosPG: string; velocidad: Record<string, number | string>; caracteristicas: Record<string, number>; rasgos: RasgoDef[]; precio: string }

const CATEGORIAS: { id: string; es: string; ru: string; icono: string }[] = [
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
];

const mayus = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const rasgos = (l: { nombre: string; texto: string; nivel?: number }[]) => l.map((r, i) => (
  <div key={i} className="con-rasgo"><h4>{r.nivel ? `${L('Nivel', 'Уровень')} ${r.nivel} · ` : ''}{td(r.nombre)}</h4><TextoLargo texto={r.texto} /></div>
));

/** Carga y prepara las entradas de una categoría. */
async function entradas(cat: string): Promise<Entrada[]> {
  switch (cat) {
    case 'razas': {
      const r = await cargar<Razas>('razas');
      return r.razas.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: [td(x.tamano), td(x.velocidad)].filter(Boolean).join(' · '), ver: () => <>
        {imagenRaza(x.nombre) && <img className="imagen-raza" src={imagenRaza(x.nombre)} alt="" loading="lazy" />}
        <TextoLargo texto={x.descripcion} />
        <ListaDatos datos={{ 'Características': x.caracteristicas, 'Tamaño': x.tamano, 'Velocidad': x.velocidad, 'Idiomas': x.idiomas }} />
        {rasgos(x.rasgosFijos)}
        {x.rasgosUnicos?.length > 0 && <><h4 className="con-sub">{L('Rasgos propios a elegir', 'Свои черты на выбор')}</h4>{rasgos(x.rasgosUnicos)}</>}
        {x.rasgosAdicionales && <p className="nota">{td(x.rasgosAdicionales)}</p>}
      </> }));
    }
    case 'rasgosRaza': {
      const r = await cargar<Razas>('razas');
      const de = (l: RasgoDef[], sub: string) => l.map((x) => ({ id: `${sub}:${x.nombre}`, nombre: td(x.nombre), sub, ver: () => <TextoLargo texto={x.texto} /> }));
      return [...de(r.rasgosGenericos.excluyentes, L('Excluyente', 'Исключающая')), ...de(r.rasgosGenericos.noExcluyentes, L('No excluyente', 'Не исключающая'))];
    }
    case 'clases': {
      const c = await cargar<Clase[]>('clases');
      return c.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: `${L('Dado de golpe', 'Кость хитов')} ${x.atributos.dadoGolpe}`, ver: () => <>
        <TextoLargo texto={x.descripcion} />
        <ListaDatos datos={{ 'Característica principal': x.atributos.caracteristicaPrincipal, 'Dado de golpe': x.atributos.dadoGolpe, 'Salvaciones': x.atributos.salvaciones.join(', '),
          'Habilidades': `${x.atributos.habilidadesN}: ${x.atributos.habilidades.join(', ')}`, 'Armas': x.atributos.armas, 'Armaduras': x.atributos.armaduras, 'Herramientas': x.atributos.herramientas, 'Equipo': x.atributos.equipo }} />
        <h4 className="con-sub">{L('Por nivel', 'По уровням')}</h4>
        <ul className="con-tabla">{x.tabla.map((t) => <li key={t.nivel}><b>{t.nivel}</b> {td(String(t.rasgos || '—'))}</li>)}</ul>
        <h4 className="con-sub">{L('Rasgos', 'Умения')}</h4>{rasgos(x.rasgos)}
        {x.subclases.length > 0 && <p className="nota">{L('Subclases', 'Подклассы')}: {x.subclases.map((s) => td(s.nombre)).join(', ')}</p>}
      </> }));
    }
    case 'subclases': {
      const c = await cargar<Clase[]>('clases');
      return c.flatMap((x) => x.subclases.map((s) => ({ id: `${x.nombre}:${s.nombre}`, nombre: td(s.nombre), sub: td(x.nombre), ver: () => <><TextoLargo texto={s.descripcion} />{rasgos(s.rasgos)}</> })));
    }
    case 'trasfondos': {
      const t = await cargar<Trasfondo[]>('trasfondos');
      return t.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: x.habilidades.join(', '), ver: () => <>
        <TextoLargo texto={x.descripcion} />
        <ListaDatos datos={{ 'Habilidades': x.habilidades.join(', '), 'Dotes': x.dotes.join(', ') }} />
      </> }));
    }
    case 'dotes': {
      const d = await cargar<Dote[]>('dotes');
      return d.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: mayus(td(x.categoria)), ver: () => <TextoLargo texto={x.descripcion} /> }));
    }
    case 'conjuros': {
      const s = await cargar<Conjuro[]>('spells');
      return [...s].sort((a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre, 'es')).map((x) => ({ id: `${x.nombre}:${x.nivel}`, nombre: td(x.nombre),
        sub: `${x.nivel ? L(`Nivel ${x.nivel}`, `${x.nivel} уровень`) : L('Truco', 'Заговор')} · ${mayus(td(x.escuela))}`, buscar: `${x.clases.join(' ')} ${x.escuela}`, ver: () => <FichaConjuro c={x} /> }));
    }
    case 'objetos': {
      const o = await cargarObjetos();
      return o.map((x: ObjetoBase) => ({ id: `${x.categoria}:${x.nombre}`, nombre: td(x.nombre), sub: [mayus(td(x.categoria)), x.precio].filter(Boolean).join(' · '), buscar: x.categoria, ver: () => <>
        <ListaDatos datos={{ 'Categoría': mayus(x.categoria), 'Precio': x.precio, ...(x.detalles ?? {}) }} />
        {x.descripcion && <TextoLargo texto={x.descripcion} />}
      </> }));
    }
    case 'monturas': {
      const m = await cargar<Montura[]>('monturas');
      return m.map((x) => ({ id: x.nombre, nombre: td(x.nombre), sub: [td(x.tamano), x.precio].filter(Boolean).join(' · '), ver: () => <>
        <ListaDatos datos={{ 'Tamaño': x.tamano, 'CA': String(x.ca), 'PG': `${x.pg} (${x.dadosPG})`, 'Velocidad': Object.entries(x.velocidad).filter(([, v]) => v).map(([k, v]) => `${k} ${v} pies`).join(', '),
          'Características': Object.entries(x.caracteristicas).map(([k, v]) => `${k} ${v}`).join(' · '), 'Precio': x.precio }} />
        {rasgos(x.rasgos)}
      </> }));
    }
    case 'criaturas': {
      const m = await cargar<Monstruo[]>('monstruos');
      const ru = idioma() === 'ru';
      return m.map((x) => ({ id: x.id, nombre: ru ? x.ru : x.es, sub: `${ru ? x.tipo[1] : x.tipo[0]} · ${L('VD', 'ПО')} ${x.vd < 1 && x.vd > 0 ? `1/${Math.round(1 / x.vd)}` : x.vd}`, buscar: x.en, ver: () => <BloqueMonstruo m={x} /> }));
    }
    case 'estados':
      return ESTADOS.map((x) => ({ id: x.id, nombre: `${x.icono} ${L(x.es, x.ru)}`, ver: () => <p>{L(x.efEs, x.efRu)}</p> }));
  }
  return [];
}

/** «Conocimientos»: enciclopedia de todo lo que hay (razas, clases, dotes, conjuros, objetos…). Se elige un apartado, se busca y cada entrada se abre al tocarla. */
export function Conocimientos() {
  const [cat, setCat] = useState(() => { try { return localStorage.getItem('dicetavern.conocimientos') || ''; } catch { return ''; } });
  const [lista, setLista] = useState<Entrada[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [abiertas, setAbiertas] = useState<string[]>([]);
  useEffect(() => {
    try { localStorage.setItem('dicetavern.conocimientos', cat); } catch { /* sin almacenamiento */ }
    setLista(null); setAbiertas([]); setQ(''); setError('');
    if (!cat) return;
    let vivo = true;
    entradas(cat).then((l) => vivo && setLista(l)).catch((e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [cat]);
  const filtradas = useMemo(() => {
    const t = normalizarTexto(q.trim());
    return !t || !lista ? lista : lista.filter((e) => normalizarTexto(`${e.nombre} ${e.id} ${e.sub ?? ''} ${e.buscar ?? ''}`).includes(t));
  }, [lista, q]);
  const alternar = (id: string) => setAbiertas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const c = CATEGORIAS.find((x) => x.id === cat);
  return (
    <div className="conocimientos tarjeta">
      <label className="etiqueta"><span>{L('¿Qué quieres consultar?', 'Что хочешь посмотреть?')}</span>
        <select className="campo" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{L('— Elige un apartado —', '— Выбери раздел —')}</option>
          {CATEGORIAS.map((x) => <option key={x.id} value={x.id}>{x.icono} {L(x.es, x.ru)}</option>)}
        </select>
      </label>
      {!cat && <div className="con-portada">{CATEGORIAS.map((x) => <button key={x.id} type="button" className="btn" onClick={() => setCat(x.id)}><span>{x.icono}</span> {L(x.es, x.ru)}</button>)}</div>}
      {cat && <>
        <input className="campo con-buscar" type="search" value={q} placeholder={L(`Buscar en ${c ? c.es.toLowerCase() : ''}…`, `Поиск: ${c ? c.ru.toLowerCase() : ''}…`)} onChange={(e) => setQ(e.target.value)} />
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
