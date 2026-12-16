import { useEffect, useState, type ReactNode } from 'react';
import { useFicha } from './Ficha';
import { Etiqueta, Texto } from '../ui';
import { L, T, RU_ATRIBUTOS, RU_CLASES, RU_RAZAS, RU_NOMBRE_ATRIBUTO } from '../i18n';
import { td } from '../datosRu';
import { ATRIBUTOS, NOMBRE_ATRIBUTO, type Atributo } from '../types';
import { buscarClase, buscarRaza, pesoRasgo, rasgosUsados } from '../avisos';
import { aplicarClase, aplicarRaza, aplicarTrasfondo } from '../creacion';
import { imagenRaza, retratoRaza } from '../imagenesRazas';
import { CONJUNTO_ESTANDAR, COSTE_PUNTOS, HABILIDADES, PUNTOS_TOTAL, RASGOS_RECOMENDADOS, aplicarConjuntoEstandar, car, conSigno, idHabilidad, modificador, puntosGastados, repartirPorClase, sumaTres, tirar4d6 } from '../rules';
import { anotarOrden, limitesHabilidades } from '../limitesHabilidades';
import { Elecciones } from './Elecciones';
import { Alineamiento, Huecos, IdiomasEditor } from './TabPersonaje';
import { HUECOS_OFICIOS, HUECOS_PROFESIONES } from '../rules';
import { eleccionesDe, eleccionesPendientes, faltan } from '../elecciones';
import { FichaClase, FichaRaza, FichaTrasfondo, Flotantes } from './Conocimientos';
import { huecoDisponible, huecosIdiomaRaza } from '../rules';
import { habilidadesTrasfondo } from '../limitesHabilidades';
import type { Personaje } from '../types';

/**
 * Asistente para crear un personaje por partes. Es obligatorio (no se puede saltar): todo personaje nuevo se crea con él.
 * Lo elegido queda en la hoja normal. El paso va guardado en `p.asistente` (a medio crear = «Nuevo personaje (en creación)»).
 */
const PASOS = ['bienvenida', 'raza', 'rasgos', 'clase', 'trasfondo', 'dote', 'caracteristicas', 'habilidades', 'elecciones', 'idiomas', 'alineamiento', 'detalles', 'fin'] as const;
type Paso = (typeof PASOS)[number];
/** Número de paso (de 10) y nombre de cada pantalla. */
const NUMERO: Partial<Record<Paso, number>> = { raza: 1, rasgos: 2, clase: 3, trasfondo: 4, dote: 4, caracteristicas: 5, habilidades: 6, elecciones: 7, idiomas: 8, alineamiento: 9, detalles: 10 };
const TITULOS: Record<Paso, [string, string]> = {
  bienvenida: ['Crear tu personaje', 'Создание персонажа'], raza: ['Raza', 'Раса'], rasgos: ['Rasgos de tu raza', 'Особенности расы'],
  clase: ['Clase', 'Класс'], trasfondo: ['Trasfondo', 'Предыстория'], dote: ['Trasfondo · dote de origen', 'Предыстория · черта происхождения'], caracteristicas: ['Características', 'Характеристики'],
  habilidades: ['Habilidades', 'Навыки'], elecciones: ['Equipo y elecciones', 'Снаряжение и выборы'], idiomas: ['Idiomas, oficios y profesiones', 'Языки, ремёсла и профессии'], alineamiento: ['Alineamiento', 'Мировоззрение'], detalles: ['Nombre y detalles', 'Имя и детали'], fin: ['¡Listo!', 'Готово!'],
};
const pasoDe = (p: Personaje): Paso => PASOS[Math.max(0, Math.min(PASOS.length - 1, p.asistente ?? 0))];

/** Barra fija de arriba (va en la cabecera de la ficha): en qué paso estás y lo que llevas elegido en él. */
export function BarraAsistente() {
  const { p, trasfondos, clases, razas } = useFicha();
  const paso = pasoDe(p);
  const i = PASOS.indexOf(paso);
  const n = NUMERO[paso];
  const elegido = resumenPaso(p, paso, { trasfondos, clases, razas });
  return <div className="barra-asistente">
    {i > 0 && <div className="pasos-barra">{PASOS.slice(1).map((s, k) => <span key={s} className={k + 1 < i ? 'hecho' : k + 1 === i ? 'actual' : ''} />)}</div>}
    <strong>{n ? L(`Paso ${n} de 10 · ${TITULOS[paso][0]}`, `Шаг ${n} из 10 · ${TITULOS[paso][1]}`) : L(...TITULOS[paso])}</strong>
    {n && <span className={elegido ? 'elegido' : 'sin-elegir'}>{elegido ?? L('Sin elegir', 'Не выбрано')}</span>}
  </div>;
}

/** «Clase: Guerrero», «Rasgos: 2 de 3 (…)»… o null si aún no hay nada elegido en ese paso. */
function resumenPaso(p: Personaje, paso: Paso, d: { trasfondos: ReturnType<typeof useFicha>['trasfondos']; clases: ReturnType<typeof useFicha>['clases']; razas: ReturnType<typeof useFicha>['razas'] }): string | null {
  const r = buscarRaza(d.razas, p.raza);
  switch (paso) {
    case 'raza': return p.raza ? L(`Raza: ${p.raza}`, `Раса: ${T(RU_RAZAS, p.raza)}`) : null;
    case 'rasgos': return p.rasgosRaza.length ? L(`Rasgos (${rasgosUsados(p.rasgosRaza)} de ${r?.rasgosAElegir ?? '?'}): `, `Особенности (${rasgosUsados(p.rasgosRaza)} из ${r?.rasgosAElegir ?? '?'}): `) + p.rasgosRaza.map(td).join(', ') : (r && !r.rasgosAElegir ? L('Nada que elegir', 'Выбирать нечего') : null);
    case 'clase': return p.clase ? L(`Clase: ${p.clase}`, `Класс: ${T(RU_CLASES, p.clase)}`) : null;
    case 'trasfondo': return p.trasfondoEstilo ? L(`Trasfondo: ${p.trasfondoEstilo}`, `Предыстория: ${td(p.trasfondoEstilo)}`) : null;
    case 'dote': { const t = d.trasfondos?.find((x) => x.nombre === p.trasfondoEstilo); const dt = p.dotes.find((x) => x.origen === 'origen' || t?.dotes.includes(x.nombre)); return dt ? L(`Dote de origen: ${dt.nombre}`, `Черта: ${td(dt.nombre)}`) : null; }
    case 'caracteristicas': return ATRIBUTOS.map((a) => `${a} ${car(p, a)}`).join(' · ');
    case 'habilidades': { const l = HABILIDADES.filter((h) => p.habilidades[h.id]?.comp).map((h) => td(h.nombre)); return l.length ? L('Habilidades: ', 'Навыки: ') + l.join(', ') : null; }
    case 'elecciones': { const l = eleccionesDe(p, d.clases, r); if (!l.length) return L('Nada que elegir', 'Выбирать нечего'); const h = l.filter((e) => faltan(p, e) === 0).length; return L(`Hechas ${h} de ${l.length}`, `Сделано ${h} из ${l.length}`); }
    case 'idiomas': { const l = Object.entries(p.idiomas).filter(([, v]) => v?.trim()).length + (r ? huecosIdiomaRaza(r.idiomas).filter((h) => !(h.id in p.idiomas) && h.def).length : 0); return l ? L(`Idiomas: ${l}`, `Языков: ${l}`) : null; }
    case 'alineamiento': return p.alineamiento.orden && p.alineamiento.moral ? L(`Alineamiento: ${p.alineamiento.orden} ${p.alineamiento.moral}`, `Мировоззрение: ${td(p.alineamiento.orden)} ${td(p.alineamiento.moral)}`) : null;
    case 'detalles': return nombrePuesto(p) ? L(`Nombre: ${p.nombre}`, `Имя: ${p.nombre}`) + (p.edad?.trim() ? L(` · Edad: ${p.edad}`, ` · Возраст: ${p.edad}`) : '') : null;
  }
  return null;
}
const nombrePuesto = (p: Personaje) => !!p.nombre.trim() && p.nombre !== 'Nuevo personaje' && p.nombre !== 'Новый персонаж';

const nombreAtr = (a: Atributo) => T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a]);

/** Raza, clase o trasfondo abierto en grande (y elegido) dentro de su paso: «Atrás» lo cierra y quita la elección. */
type Vista = { nombre: string; cerrar: () => void } | null;
type Abrir = (nombre: string, elegir: (x: Personaje) => void, quitar: (x: Personaje) => void) => void;

export function Asistente() {
  const { p, upd } = useFicha();
  const i = PASOS.indexOf(pasoDe(p));
  const paso = PASOS[i];
  const [vista, setVista] = useState<Vista>(null);
  const ir = (n: number) => { setVista(null); upd((x) => { x.asistente = Math.max(0, Math.min(PASOS.length - 1, n)); delete x.equipoInicialAntes; }); window.scrollTo({ top: 0 }); };
  const abrir: Abrir = (nombre, elegir, quitar) => {
    upd(elegir);
    setVista({ nombre, cerrar: () => { upd(quitar); setVista(null); window.scrollTo({ top: 0 }); } });
    window.scrollTo({ top: 0 });
  };
  const atras = () => (vista ? vista.cerrar() : ir(i - 1));
  const salir = () => upd((x) => { delete x.asistente; });
  const listo = usePuedeSeguir(paso);
  const mas = useHayMasAbajo(`${paso}:${vista?.nombre ?? ''}`);
  return (
    <div className="tab asistente">
      <PasoActual paso={paso} vista={vista?.nombre ?? null} abrir={abrir} />
      {!listo.ok && listo.falta && <p className="nota centro falta-asistente">⚠ {listo.falta}</p>}
      <div className="asistente-pie-fijo">
        {mas && <button type="button" className="hay-mas-abajo" onClick={() => window.scrollBy({ top: window.innerHeight * 0.6, behavior: 'smooth' })}>{L('Hay más información abajo', 'Ниже есть ещё информация')} ↓</button>}
        <div className="asistente-pie">
          {i > 0 && <button className="btn" onClick={atras}>← {L('Atrás', 'Назад')}</button>}
          {paso === 'fin'
            ? <button className="btn primario" onClick={salir}>📜 {L('Ver mi hoja de personaje', 'Открыть лист персонажа')}</button>
            : <button className="btn primario" disabled={!listo.ok} onClick={() => ir(i + 1)}>{paso === 'bienvenida' ? L('Empezar', 'Начать') : L('Siguiente', 'Далее')} →</button>}
        </div>
      </div>
      <Flotantes />
    </div>
  );
}

/** Si queda contenido por debajo de lo que se ve (se mira siempre, no solo la primera vez). */
function useHayMasAbajo(paso: string) {
  const [mas, setMas] = useState(false);
  useEffect(() => {
    const mirar = () => { const h = document.documentElement; setMas(window.innerHeight + window.scrollY < h.scrollHeight - 40); };
    const t = setTimeout(mirar, 300);
    window.addEventListener('scroll', mirar, { passive: true });
    window.addEventListener('resize', mirar);
    const ro = new ResizeObserver(mirar); ro.observe(document.body);
    return () => { clearTimeout(t); window.removeEventListener('scroll', mirar); window.removeEventListener('resize', mirar); ro.disconnect(); };
  }, [paso]);
  return mas;
}

/** Si ya se ha bajado hasta el final de la página (para no saltarse nada). Se vuelve a mirar al cambiar de paso o de tamaño. */
export function useAlFinal(paso: string) {
  const [abajo, setAbajo] = useState(false);
  useEffect(() => {
    let visto = false;
    const mirar = () => {
      if (visto) return;
      const h = document.documentElement;
      if (window.innerHeight + window.scrollY >= h.scrollHeight - 60) { visto = true; setAbajo(true); }
    };
    setAbajo(false);
    const t = setTimeout(mirar, 300);
    window.addEventListener('scroll', mirar, { passive: true });
    window.addEventListener('resize', mirar);
    const ro = new ResizeObserver(mirar); ro.observe(document.body);
    return () => { clearTimeout(t); window.removeEventListener('scroll', mirar); window.removeEventListener('resize', mirar); ro.disconnect(); };
  }, [paso]);
  return abajo;
}

/** Si se puede pasar al siguiente paso (y qué falta). */
function usePuedeSeguir(paso: Paso): { ok: boolean; falta?: string } {
  const { p, razas, clases, trasfondos } = useFicha();
  const no = (es: string, ru: string) => ({ ok: false, falta: L(es, ru) });
  const r = buscarRaza(razas, p.raza), c = buscarClase(clases, p.clase);
  switch (paso) {
    case 'raza': if (!p.raza) return no('Elige una raza para seguir.', 'Выбери расу, чтобы продолжить.'); break;
    case 'rasgos': if (r && rasgosUsados(p.rasgosRaza) < r.rasgosAElegir) { const n = r.rasgosAElegir - rasgosUsados(p.rasgosRaza); return no(`Te faltan ${n} rasgos por elegir.`, `Осталось выбрать особенностей: ${n}.`); } break;
    case 'clase': if (!p.clase) return no('Elige una clase para seguir.', 'Выбери класс, чтобы продолжить.'); break;
    case 'trasfondo': if (!trasfondos?.some((x) => x.nombre === p.trasfondoEstilo)) return no('Elige un trasfondo para seguir.', 'Выбери предысторию, чтобы продолжить.'); break;
    case 'dote': {
      const t = trasfondos?.find((x) => x.nombre === p.trasfondoEstilo);
      if (!t) return no('Vuelve atrás y elige un trasfondo.', 'Вернись и выбери предысторию.');
      if ((t.dotes.length || t.personalizado) && !p.dotes.some((d) => d.origen === 'origen' || t.dotes.includes(d.nombre))) return no('Elige tu dote de origen.', 'Выбери черту происхождения.');
      break;
    }
    case 'caracteristicas':
      if (p.metodoCar === 'aleatorio' && !p.tiradasCar?.length) return no('Tira los dados de tus características.', 'Брось кости характеристик.');
      if (p.metodoCar === 'puntos' && puntosGastados(p) > PUNTOS_TOTAL) return no('Te has pasado de los 27 puntos.', 'Больше 27 очков.');
      if (r && !(p.bonoRaza?.[0] && p.bonoRaza?.[1])) return no('Elige a qué características van el +2 y el +1.', 'Выбери, куда идут +2 и +1.'); break;
    case 'habilidades': {
      const t = trasfondos?.find((x) => x.nombre === p.trasfondoEstilo);
      const deTras = new Set(habilidadesTrasfondo(p, trasfondos));
      if (t?.personalizado && deTras.size < 2) { const q = 2 - deTras.size; return no(`Te faltan ${q} habilidades del trasfondo personalizado.`, `Осталось выбрать навыков предыстории: ${q}.`); }
      const opciones = !c || c.atributos.habilidades.includes('*') ? HABILIDADES.map((h) => h.id) : c.atributos.habilidades.map(idHabilidad).filter(Boolean) as string[];
      const n = Math.min(c?.atributos.habilidadesN ?? 0, opciones.filter((id) => !deTras.has(id)).length);
      const elegidas = HABILIDADES.filter((h) => p.habilidades[h.id]?.comp && !deTras.has(h.id)).length;
      if (elegidas < n) return no(`Te faltan ${n - elegidas} habilidades por elegir.`, `Осталось выбрать навыков: ${n - elegidas}.`);
      const nPer = limitesHabilidades(p, c, trasfondos).pericia;
      const per = HABILIDADES.filter((h) => p.habilidades[h.id]?.pericia).length;
      if (per < nPer) return no(`Te faltan ${nPer - per} pericias por elegir.`, `Осталось выбрать компетентностей: ${nPer - per}.`);
      break;
    }
    case 'elecciones': { const n = eleccionesPendientes(p, eleccionesDe(p, clases, r)); if (n) return no(`Te quedan ${n} cosas por elegir.`, `Осталось выбрать: ${n}.`); break; }
    case 'alineamiento': if (!p.alineamiento.orden || !p.alineamiento.moral) return no('Toca una casilla para elegir tu alineamiento.', 'Нажми на клетку, чтобы выбрать мировоззрение.'); break;
    case 'detalles':
      if (!nombrePuesto(p)) return no('Ponle nombre a tu personaje.', 'Дай персонажу имя.');
      if (!p.edad?.trim()) return no('Pon la edad de tu personaje.', 'Укажи возраст персонажа.');
      break;
  }
  return { ok: true };
}

export function Ayuda({ children }: { children: ReactNode }) { return <p className="ayuda-asistente">💡 {children}</p>; }

function PasoActual({ paso, vista, abrir }: { paso: Paso; vista: string | null; abrir: Abrir }) {
  switch (paso) {
    case 'bienvenida': return <PasoBienvenida />;
    case 'raza': return <PasoRaza vista={vista} abrir={abrir} />;
    case 'rasgos': return <PasoRasgos />;
    case 'clase': return <PasoClase vista={vista} abrir={abrir} />;
    case 'trasfondo': return <PasoTrasfondo vista={vista} abrir={abrir} />;
    case 'dote': return <PasoDote />;
    case 'caracteristicas': return <PasoCaracteristicas />;
    case 'habilidades': return <PasoHabilidades />;
    case 'elecciones': return <PasoElecciones />;
    case 'idiomas': return <PasoIdiomas />;
    case 'alineamiento': return <PasoAlineamiento />;
    case 'detalles': return <PasoDetalles />;
    case 'fin': return <PasoFin />;
  }
}

function PasoBienvenida() {
  return <>
    <p>{L('Vamos a crear tu personaje paso a paso. En cada paso eliges una cosa y te explicamos para qué sirve.', 'Создадим персонажа шаг за шагом. На каждом шаге выбираешь одно, и мы объясняем, зачем это.')}</p>
    <ol className="lista-pasos">
      <li>{L('Raza: qué ser eres (elfo, enano, humano…).', 'Раса: кто ты (эльф, дварф, человек…).')}</li>
      <li>{L('Rasgos de tu raza.', 'Особенности расы.')}</li>
      <li>{L('Clase: a qué te dedicas (guerrero, mago, pícaro…).', 'Класс: чем занимаешься (воин, маг, плут…).')}</li>
      <li>{L('Trasfondo: qué hacías antes de ser aventurero.', 'Предыстория: кем был до приключений.')}</li>
      <li>{L('Características: fuerza, destreza…', 'Характеристики: сила, ловкость…')}</li>
      <li>{L('Habilidades en las que eres bueno.', 'Навыки, в которых ты хорош.')}</li>
      <li>{L('Equipo y otras elecciones.', 'Снаряжение и прочие выборы.')}</li>
      <li>{L('Idiomas, oficios y profesiones.', 'Языки, ремёсла и профессии.')}</li>
      <li>{L('Alineamiento: tu forma de ser.', 'Мировоззрение: твой характер.')}</li>
      <li>{L('Nombre y detalles.', 'Имя и детали.')}</li>
    </ol>
  </>;
}

function PasoRaza({ vista, abrir }: { vista: string | null; abrir: Abrir }) {
  const { p, razas, clases } = useFicha();
  const r = buscarRaza(razas, vista ?? '');
  if (r) return <div className="detalle-asistente vista-asistente"><h3>{T(RU_RAZAS, r.nombre)}</h3><FichaRaza x={r} enteros /></div>;
  return <>
    <Ayuda>{L('La raza te da tamaño, velocidad, idiomas y algunos rasgos especiales. Toca una para leer cómo es: quedará elegida.', 'Раса даёт размер, скорость, языки и особые черты. Нажми, чтобы прочитать: она будет выбрана.')}</Ayuda>
    <div className="rejilla-razas">
      {(razas?.razas ?? []).map((x) => (
        <button key={x.nombre} className={`ficha-raza ${p.raza === x.nombre ? 'elegida' : ''}`} onClick={() => abrir(x.nombre, (y) => { if (y.raza !== x.nombre) aplicarRaza(y, x.nombre, razas, clases); }, (y) => { y.raza = ''; y.rasgosRaza = []; })}>
          {retratoRaza(x.nombre) ? <img src={retratoRaza(x.nombre)} alt="" loading="lazy" /> : <span className="sin-img">?</span>}
          <span>{T(RU_RAZAS, x.nombre)}</span>
        </button>
      ))}
    </div>
  </>;
}

function PasoRasgos() {
  const { p, upd, razas } = useFicha();
  const r = buscarRaza(razas, p.raza);
  const [abierto, setAbierto] = useState<string | null>(null);
  if (!r || !r.rasgosAElegir) return <p>{L('Tu raza no tiene rasgos que elegir. ¡Sigue!', 'У твоей расы нет особенностей на выбор. Дальше!')}</p>;
  const excl = razas?.rasgosGenericos.excluyentes ?? [];
  const recom = new Set(RASGOS_RECOMENDADOS[p.clase] ?? []);
  const grupos: [string, { nombre: string; texto: string }[], boolean][] = [
    [L('Únicos de raza', 'Уникальные расовые'), r.rasgosUnicos, false],
    [L('Genéricos', 'Общие'), razas?.rasgosGenericos.noExcluyentes ?? [], false],
    [L('Genéricos excluyentes', 'Общие взаимоисключающие'), excl, true],
  ];
  const tieneExcl = p.rasgosRaza.some((n) => excl.some((e) => e.nombre === n));
  const lleno = rasgosUsados(p.rasgosRaza) >= r.rasgosAElegir;
  const poner = (n: string, esExcl: boolean) => upd((x) => {
    if (x.rasgosRaza.includes(n)) { x.rasgosRaza = x.rasgosRaza.filter((y) => y !== n); return; }
    if (rasgosUsados(x.rasgosRaza) + pesoRasgo(n) > r.rasgosAElegir) return;
    if (esExcl && x.rasgosRaza.some((y) => excl.some((e) => e.nombre === y))) return;
    x.rasgosRaza.push(n);
  });
  return <>
    <Ayuda>{L(`Elige ${r.rasgosAElegir} rasgos. Los de tu raza (★) suelen ser los más típicos.`, `Выбери ${r.rasgosAElegir} особенности. Расовые (★) — самые типичные.`)} {p.clase && recom.size > 0 && L('👍 = recomendado para tu clase (si ya la tienes pensada).', '👍 = рекомендуется для класса.')}</Ayuda>
    <p className="contador-eleccion">{rasgosUsados(p.rasgosRaza)} / {r.rasgosAElegir}</p>
    {grupos.map(([titulo, lista, esExcl], g) => lista.length > 0 && (
      <details key={titulo} className="grupo-asistente">
        <summary>{titulo} <small>({lista.filter((x) => p.rasgosRaza.includes(x.nombre)).length} {L('elegidos', 'выбрано')})</small></summary>
        <ul className="lista-opciones-asistente">
          {lista.map((x) => {
            const sel = p.rasgosRaza.includes(x.nombre);
            const bloqueada = !sel && (lleno || rasgosUsados(p.rasgosRaza) + pesoRasgo(x.nombre) > r.rasgosAElegir || (esExcl && tieneExcl));
            return <li key={x.nombre} className={sel ? 'sel' : ''}>
              <button className="check-opcion" disabled={bloqueada} onClick={() => poner(x.nombre, esExcl)}>{sel ? '☑' : '☐'}</button>
              <button className="texto-opcion" onClick={() => setAbierto(abierto === x.nombre ? null : x.nombre)}>
                <strong>{g === 0 ? '★ ' : ''}{td(x.nombre)}{recom.has(x.nombre) ? ' 👍' : ''}</strong>
                {abierto === x.nombre ? <span>{td(x.texto)}</span> : <small>{td(x.texto).slice(0, 90)}{x.texto.length > 90 ? '…' : ''}</small>}
              </button>
            </li>;
          })}
        </ul>
      </details>
    ))}
  </>;
}

function PasoClase({ vista, abrir }: { vista: string | null; abrir: Abrir }) {
  const { p, clases } = useFicha();
  const c = buscarClase(clases, vista ?? '');
  if (c) return <div className="detalle-asistente vista-asistente"><h3>{T(RU_CLASES, c.nombre)}</h3><FichaClase x={c} /></div>;
  return <>
    <Ayuda>{L('La clase es lo más importante: decide cómo luchas, qué magia usas y cómo subes de nivel. Toca una para ver toda su información: quedará elegida.', 'Класс — главное: как сражаешься, какая магия и как растёшь. Нажми, чтобы увидеть всё о нём: он будет выбран.')}</Ayuda>
    <div className="lista-clases-asistente">
      {(clases ?? []).map((x) => (
        <button key={x.nombre} className={`opcion-clase ${p.clase === x.nombre ? 'elegida' : ''}`} onClick={() => abrir(x.nombre, (y) => { if (y.clase !== x.nombre) aplicarClase(y, x.nombre, clases); }, (y) => { y.clase = ''; y.subclase = ''; })}>
          <strong>{T(RU_CLASES, x.nombre)}</strong><small>{td(x.atributos.caracteristicaPrincipal)} · {x.atributos.dadoGolpe}</small>
        </button>
      ))}
    </div>
  </>;
}

function PasoTrasfondo({ vista, abrir }: { vista: string | null; abrir: Abrir }) {
  const { p, trasfondos, dotes } = useFicha();
  const t = trasfondos?.find((x) => x.nombre === vista);
  if (t) return <div className="detalle-asistente vista-asistente"><h3>{td(t.nombre)}</h3><FichaTrasfondo x={t} dotes={dotes ?? []} /></div>;
  return <>
    <Ayuda>{L('El trasfondo es tu vida antes de la aventura. Te da dos habilidades y una dote de origen (la eliges en la parte siguiente). Toca uno para ver toda su información: quedará elegido.', 'Предыстория — жизнь до приключений. Даёт два навыка и черту происхождения (её выберешь дальше). Нажми, чтобы увидеть всё: она будет выбрана.')}</Ayuda>
    <ul className="lista-opciones-asistente">
      {(trasfondos ?? []).map((x) => <li key={x.nombre} className={p.trasfondoEstilo === x.nombre ? 'sel' : ''}>
        <button className="texto-opcion" onClick={() => abrir(x.nombre, (y) => { if (y.trasfondoEstilo !== x.nombre) aplicarTrasfondo(y, x.nombre, trasfondos); }, (y) => { aplicarTrasfondo(y, '', trasfondos); })}>
          <strong>{p.trasfondoEstilo === x.nombre ? '✓ ' : ''}{td(x.nombre)}</strong>
          <small>{x.personalizado ? L('Hecho a medida: 2 habilidades y una dote a tu elección', 'На заказ: 2 навыка и черта на выбор') : <>{L('Habilidades', 'Навыки')}: {x.habilidades.map(td).join(', ')} · {L('Dote', 'Черта')}: {x.dotes.map(td).join(' / ')}</>}</small>
        </button>
      </li>)}
    </ul>
  </>;
}

/** Segunda parte del trasfondo: la dote de origen, entre las que da ese trasfondo. */
function PasoDote() {
  const { p, upd, trasfondos, dotes } = useFicha();
  const t = trasfondos?.find((x) => x.nombre === p.trasfondoEstilo);
  if (!t) return <p>{L('Vuelve atrás y elige un trasfondo.', 'Вернись и выбери предысторию.')}</p>;
  const doteOrigen = p.dotes.find((d) => d.origen === 'origen' || t.dotes.includes(d.nombre));
  const elegirDote = (n: string) => upd((x) => {
    x.dotes = x.dotes.filter((d) => !(d.origen === 'origen' || t.dotes.includes(d.nombre)));
    const d = dotes?.find((y) => y.nombre === n);
    x.dotes.unshift({ nombre: n, texto: d?.descripcion ?? '', origen: 'origen', fuente: `Trasfondo ${x.trasfondoEstilo}` });
  });
  if (t.personalizado) {
    const CATS: [string, string, string][] = [['origen', 'De origen', 'Происхождения'], ['general', 'Generales', 'Общие'], ['estilo de combate', 'Estilos de combate', 'Боевые стили'], ['don épico', 'Dones épicos', 'Эпические дары']];
    const fila = (n: string, desc: string) => {
      const sel = doteOrigen?.nombre === n;
      return <li key={n} className={sel ? 'sel' : ''}><button className="texto-opcion" onClick={() => elegirDote(n)}><strong>{sel ? '✓ ' : ''}{td(n)}</strong><small>{sel || desc.length <= 160 ? td(desc) : td(desc).slice(0, 150) + '…'}</small></button></li>;
    };
    return <>
      <Ayuda>{L('Con un trasfondo personalizado puedes elegir cualquier dote como dote de origen. Consulta con tu Dungeon Master.', 'Со своей предысторией можно выбрать любую черту. Посоветуйся с Мастером.')}</Ayuda>
      {CATS.map(([cat, es, ru]) => {
        const l = (dotes ?? []).filter((d) => d.categoria === cat);
        if (!l.length) return null;
        return <details key={cat} className="grupo-asistente">
          <summary>{L(es, ru)} <small>({l.length}){l.some((d) => d.nombre === doteOrigen?.nombre) ? ' ✓' : ''}</small></summary>
          <ul className="lista-opciones-asistente">{l.map((d) => fila(d.nombre, d.descripcion))}</ul>
        </details>;
      })}
    </>;
  }
  return <>
    <Ayuda>{L(`Tu trasfondo (${t.nombre}) te da una dote de origen. Elige una de estas:`, `Предыстория (${td(t.nombre)}) даёт черту происхождения. Выбери одну:`)}</Ayuda>
    <ul className="lista-opciones-asistente">
      {t.dotes.map((n) => {
        const sel = doteOrigen?.nombre === n;
        return <li key={n} className={sel ? 'sel' : ''}>
          <button className="texto-opcion" onClick={() => elegirDote(n)}>
            <strong>{sel ? '✓ ' : ''}{td(n)}</strong>
            <span>{td(dotes?.find((d) => d.nombre === n)?.descripcion ?? '')}</span>
          </button>
        </li>;
      })}
    </ul>
  </>;
}

function PasoCaracteristicas() {
  const { p, upd, razas } = useFicha();
  const [cambiar, setCambiar] = useState<Atributo | null>(null);
  const r = buscarRaza(razas, p.raza);
  const est = CONJUNTO_ESTANDAR[p.clase];
  const intercambiar = (a: Atributo) => {
    if (!cambiar) { setCambiar(a); return; }
    if (cambiar !== a) upd((x) => { const v = x.caracteristicas[a]; x.caracteristicas[a] = x.caracteristicas[cambiar]; x.caracteristicas[cambiar] = v; });
    setCambiar(null);
  };
  const metodo = p.metodoCar ?? 'estandar';
  const ponerMetodo = (m: 'estandar' | 'aleatorio' | 'puntos') => upd((x) => {
    if ((x.metodoCar ?? 'estandar') === m) return;
    // Las tiradas son una sola vez: si ya tiraste, volver a «aleatoria» recupera las mismas.
    x.metodoCar = m;
    if (m === 'estandar') aplicarConjuntoEstandar(x, x.clase);
    if (m === 'puntos') for (const a of ATRIBUTOS) x.caracteristicas[a] = 10; // empieza todo en 10 (12 de 27 puntos)
    if (m === 'aleatorio' && x.tiradasCar?.length) repartirPorClase(x, x.clase, x.tiradasCar.map(sumaTres));
    if (m === 'aleatorio' && !x.tiradasCar?.length) for (const a of ATRIBUTOS) x.caracteristicas[a] = 10;
  });
  const tirar = () => upd((x) => { if (x.tiradasCar?.length) return; x.tiradasCar = Array.from({ length: 6 }, tirar4d6); repartirPorClase(x, x.clase, x.tiradasCar.map(sumaTres)); });
  const gastados = puntosGastados(p);
  const cambiarPunto = (a: Atributo, d: number) => upd((x) => {
    const v = x.caracteristicas[a] + d;
    if (v < 8 || v > 15) return;
    const antes = x.caracteristicas[a]; x.caracteristicas[a] = v;
    if (puntosGastados(x) > PUNTOS_TOTAL) x.caracteristicas[a] = antes;
  });
  const bono = (k: 0 | 1, a: Atributo) => upd((x) => { const b = [...(x.bonoRaza ?? [])]; b[k] = a; if (b[1 - k] === a) b[1 - k] = undefined as unknown as Atributo; x.bonoRaza = b; });
  return <>
    <Ayuda>{L('Tus seis características dicen en qué eres bueno. Elige cómo generarlas (son los tres métodos del manual).', 'Шесть характеристик показывают, в чём ты силён. Выбери способ (три способа из книги).')}</Ayuda>
    <div className="segmentado metodo-car">
      <button type="button" className={metodo === 'estandar' ? 'activo' : ''} onClick={() => ponerMetodo('estandar')}>{L('Conjunto estándar', 'Стандартный набор')}</button>
      <button type="button" className={metodo === 'aleatorio' ? 'activo' : ''} onClick={() => ponerMetodo('aleatorio')}>{L('Aleatoria (4d6)', 'Случайно (4d6)')}</button>
      <button type="button" className={metodo === 'puntos' ? 'activo' : ''} onClick={() => ponerMetodo('puntos')}>{L('Coste en puntos', 'Покупка очками')}</button>
    </div>
    {metodo === 'estandar' && <p className="nota">{L('El reparto recomendado para tu clase (15, 14, 13, 12, 10, 8). Toca dos para intercambiarlas.', 'Рекомендованный набор класса (15, 14, 13, 12, 10, 8). Нажми две, чтобы поменять местами.')}</p>}
    {metodo === 'aleatorio' && (!p.tiradasCar?.length
      ? <><p className="nota">{L('Tira 4d6 y suma los tres dados más altos, seis veces. Solo se tira una vez. Luego toca dos características para intercambiarlas.', 'Бросок 4d6, сумма трёх лучших, шесть раз. Бросается один раз. Потом нажми две, чтобы поменять.')}</p>
        <button type="button" className="btn primario" onClick={tirar}>🎲 {L('Tirar mis características', 'Бросить характеристики')}</button></>
      : <p className="nota">{L('Tus tiradas', 'Броски')}: {p.tiradasCar.map((t, i) => <span key={i} className="tirada-car">{sumaTres(t)} <small>({t.join(', ')})</small></span>)}. {L('Toca dos para intercambiarlas.', 'Нажми две, чтобы поменять.')}</p>)}
    {metodo === 'puntos' && <p className={`nota ${gastados > PUNTOS_TOTAL ? 'falta-asistente' : ''}`}>{L(`Tienes ${PUNTOS_TOTAL} puntos. Todo empieza en 10 (ya gasta 12). Cada característica va de 8 a 15 antes del bonificador de raza; bajar a 8 te devuelve puntos.`, `${PUNTOS_TOTAL} очков. Всё начинается с 10 (уже 12 очков). Каждая от 8 до 15 до расового бонуса; понижение до 8 возвращает очки.`)}
      <br /><strong>{L(`Gastados: ${gastados} · Te quedan: ${PUNTOS_TOTAL - gastados}`, `Потрачено: ${gastados} · Осталось: ${PUNTOS_TOTAL - gastados}`)}</strong>
      {gastados < PUNTOS_TOTAL && <><br /><small className="aviso-suave">{L(`Te quedan ${PUNTOS_TOTAL - gastados} puntos sin repartir (si sigues, se pierden).`, `Осталось нераспределённых очков: ${PUNTOS_TOTAL - gastados} (если пойдёшь дальше, они пропадут).`)}</small></>}
      <br /><small>{L('Coste', 'Цена')}: {Object.entries(COSTE_PUNTOS).map(([v, c]) => `${v}=${c}`).join(' · ')}</small></p>}
    {(metodo !== 'aleatorio' || !!p.tiradasCar?.length) && <div className="rejilla-car-asistente">
      {ATRIBUTOS.map((a) => metodo === 'puntos' ? (
        <div key={a} className="car-asistente">
          <small>{nombreAtr(a)}</small>
          <strong>{car(p, a)}</strong>
          <span>{conSigno(modificador(car(p, a)))}</span>
          <div className="puntos-car">
            <button type="button" className="btn pequeno" disabled={p.caracteristicas[a] <= 8} onClick={() => cambiarPunto(a, -1)}>−</button>
            <em>{p.caracteristicas[a]}</em>
            <button type="button" className="btn pequeno" disabled={p.caracteristicas[a] >= 15 || puntosGastados({ ...p, caracteristicas: { ...p.caracteristicas, [a]: p.caracteristicas[a] + 1 } }) > PUNTOS_TOTAL} onClick={() => cambiarPunto(a, 1)}>+</button>
          </div>
        </div>
      ) : (
        <button key={a} className={`car-asistente ${cambiar === a ? 'cambiando' : ''}`} onClick={() => intercambiar(a)}>
          <small>{nombreAtr(a)}</small>
          <strong>{car(p, a)}</strong>
          <span>{conSigno(modificador(car(p, a)))}</span>
          {car(p, a) !== p.caracteristicas[a] && <em>{L('base', 'база')} {p.caracteristicas[a]}</em>}
        </button>
      ))}
    </div>}
    {cambiar && <p className="nota centro">{L(`Toca la característica con la que cambiar ${nombreAtr(cambiar)}.`, `Нажми, с чем поменять: ${nombreAtr(cambiar)}.`)}</p>}
    {r && <div className="detalle-asistente">
      <h4>{L('Bonificador de tu raza', 'Бонус расы')}</h4>
      <p className="nota">{td(r.caracteristicas)} {L('Lo normal es subir la característica principal de tu clase.', 'Обычно повышают основную характеристику класса.')}</p>
      {([0, 1] as const).map((k) => <div key={k} className="fila-bono-raza"><span>{k === 0 ? '+2' : '+1'}</span>
        <div className="chips">{ATRIBUTOS.map((a) => <button key={a} className={`chip ${p.bonoRaza?.[k] === a ? 'activo' : ''}`} onClick={() => bono(k, a)}>{a}</button>)}</div></div>)}
    </div>}
  </>;
}

/** Orden y títulos de los grupos de habilidades (división del manual). */
const GRUPOS_HAB = [['fisicas', 'Físicas', 'Физические'], ['cognitivas', 'Cognitivas', 'Умственные'], ['sociales', 'Sociales', 'Социальные']] as const;

/** Chips de habilidades agrupadas por categoría, cada una con la característica con la que se tira: «Atletismo (FUE)». */
function ChipsHabilidades({ ids, chip }: { ids: string[]; chip: (id: string, texto: ReactNode) => ReactNode }) {
  return <div className="hab-grupos">
    {GRUPOS_HAB.map(([g, es, ru]) => {
      const l = HABILIDADES.filter((h) => h.grupo === g && ids.includes(h.id));
      if (!l.length) return null;
      return <div key={g} className="hab-grupo">
        <h5>{L(es, ru)}</h5>
        <div className="chips">{l.map((h) => chip(h.id, <>{td(h.nombre)} <small>({T(RU_ATRIBUTOS, h.atributo)})</small></>))}</div>
      </div>;
    })}
  </div>;
}

function PasoHabilidades() {
  const { p, upd, clases, trasfondos } = useFicha();
  const c = buscarClase(clases, p.clase);
  const t = trasfondos?.find((x) => x.nombre === p.trasfondoEstilo);
  const deTras = new Set(habilidadesTrasfondo(p, trasfondos));
  /** Trasfondo personalizado: 2 habilidades cualesquiera (las que los demás trasfondos dan hechas). */
  const ponerTras = (id: string) => upd((x) => {
    const l = x.habTrasfondo ?? [];
    if (l.includes(id)) { x.habTrasfondo = l.filter((y) => y !== id); x.habilidades[id].comp = false; x.habilidades[id].pericia = false; return; }
    if (l.length >= 2 || x.habilidades[id].comp) return;
    x.habTrasfondo = [...l, id]; x.habilidades[id].comp = true;
  });
  const opciones = !c || c.atributos.habilidades.includes('*') ? HABILIDADES.map((h) => h.id) : c.atributos.habilidades.map(idHabilidad).filter(Boolean) as string[];
  const n = c?.atributos.habilidadesN ?? 0;
  const elegidas = HABILIDADES.filter((h) => p.habilidades[h.id]?.comp && !deTras.has(h.id)).map((h) => h.id);
  const poner = (id: string) => upd((x) => {
    const on = !x.habilidades[id].comp;
    if (on && elegidas.length >= n) return;
    x.habilidades[id].comp = on;
    const quitaP = !on && x.habilidades[id].pericia;
    if (!on) x.habilidades[id].pericia = false;
    const o = x.ordenHabilidades ?? { comp: [], pericia: [] };
    x.ordenHabilidades = { comp: anotarOrden(o.comp, id, on), pericia: quitaP ? anotarOrden(o.pericia, id, false) : o.pericia };
  });
  const nombre = (id: string) => HABILIDADES.find((h) => h.id === id)?.nombre ?? id;
  const nPer = limitesHabilidades(p, c, trasfondos).pericia;
  const competentes = HABILIDADES.filter((h) => p.habilidades[h.id]?.comp).map((h) => h.id);
  const pericias = competentes.filter((id) => p.habilidades[id]?.pericia);
  const ponerPericia = (id: string) => upd((x) => {
    const on = !x.habilidades[id].pericia;
    if (on && pericias.length >= nPer) return;
    x.habilidades[id].pericia = on;
    const o = x.ordenHabilidades ?? { comp: [], pericia: [] };
    x.ordenHabilidades = { comp: o.comp, pericia: anotarOrden(o.pericia, id, on) };
  });
  return <>
    <Ayuda>{L('Ser competente en una habilidad suma tu bonificador de competencia (+2 a nivel 1) a esas tiradas.', 'Владение навыком добавляет бонус мастерства (+2 на 1 уровне) к этим броскам.')}</Ayuda>
    {t?.personalizado ? <div className="detalle-asistente">
      <h4>{L('Habilidades del trasfondo personalizado: elige 2', 'Навыки своей предыстории: выбери 2')} <span className="contador-eleccion">{deTras.size} / 2</span></h4>
      <ChipsHabilidades ids={HABILIDADES.map((h) => h.id)} chip={(id, texto) => {
        const sel = deTras.has(id);
        const deClase = !sel && !!p.habilidades[id]?.comp;
        return <button key={id} className={`chip ${sel ? 'activo' : ''}`} disabled={deClase || (!sel && deTras.size >= 2)} onClick={() => ponerTras(id)}>{texto}</button>;
      }} />
    </div>
      : deTras.size > 0 && <p>{L('Por tu trasfondo ya tienes', 'От предыстории уже есть')}: <strong>{[...deTras].map(nombre).join(', ')}</strong>.</p>}
    {c && <>
      <p>{L(`Tu clase te deja elegir ${n} de estas`, `Класс даёт выбрать ${n} из этих`)}: <span className="contador-eleccion">{elegidas.length} / {n}</span></p>
      <ChipsHabilidades ids={[...new Set([...opciones, ...(t?.personalizado ? [] : deTras)])]} chip={(id, texto) => {
        if (deTras.has(id)) return <button key={id} className="chip activo fijo" disabled title={L('Ya la tienes por tu trasfondo', 'Уже есть от предыстории')}>{texto} <small>· {L('Trasfondo', 'Предыстория')}</small></button>;
        const sel = !!p.habilidades[id]?.comp;
        return <button key={id} className={`chip ${sel ? 'activo' : ''}`} disabled={!sel && elegidas.length >= n} onClick={() => poner(id)}>{texto}</button>;
      }} />
    </>}
    {nPer > 0 && <>
      <h4>{L('Pericia', 'Компетентность')}</h4>
      <Ayuda>{L('Pericia: en estas habilidades sumas el doble de tu bonificador de competencia. Se elige entre las habilidades en las que ya eres competente.', 'Компетентность: к этим навыкам прибавляется двойной бонус мастерства. Выбирается из навыков, которыми уже владеешь.')}</Ayuda>
      <p>{L(`Elige ${nPer}`, `Выбери ${nPer}`)}: <span className="contador-eleccion">{pericias.length} / {nPer}</span></p>
      {competentes.length === 0
        ? <p className="nota">{L('Primero elige arriba tus habilidades.', 'Сначала выбери навыки выше.')}</p>
        : <ChipsHabilidades ids={competentes} chip={(id, texto) => {
            const sel = !!p.habilidades[id]?.pericia;
            return <button key={id} className={`chip ${sel ? 'activo' : ''}`} disabled={!sel && pericias.length >= nPer} onClick={() => ponerPericia(id)}>{texto}</button>;
          }} />}
    </>}
  </>;
}

function PasoElecciones() {
  const { p, razas, clases } = useFicha();
  const lista = eleccionesDe(p, clases, buscarRaza(razas, p.raza));
  if (!lista.length) return <p>{L('No hay nada más que elegir. ¡Sigue!', 'Больше выбирать нечего. Дальше!')}</p>;
  return <>
    <Ayuda>{L('Tu clase y tu raza te piden elegir algunas cosas: el equipo inicial, maestrías con armas, idiomas… Si dudas, puedes dejarlo para luego: saldrá con punto rojo en la hoja.', 'Класс и раса просят выбрать: стартовое снаряжение, мастерство оружия, языки… Можно отложить — в листе будет красная точка.')}</Ayuda>
    {eleccionesPendientes(p, lista) === 0 && <p className="nota">✓ {L('Todo elegido.', 'Всё выбрано.')}</p>}
    <Elecciones />
  </>;
}

function PasoIdiomas() {
  const { p, upd } = useFicha();
  const hay = (l: readonly { atr: null | 'INT' | 'SAB'; min: number }[]) => l.filter((h) => h.atr && huecoDisponible(p, h as never)).length;
  return <>
    <Ayuda>{L('Tienes 2 huecos de idioma: puedes poner cualquier idioma. Los de tu raza salen recomendados. Debajo, los extra que te da tu Inteligencia, y los oficios y profesiones. Nada de esto es obligatorio.', 'У тебя 2 ячейки языков: можно выбрать любой. Расовые — рекомендованы. Ниже — дополнительные по Интеллекту, ремёсла и профессии. Ничего не обязательно.')}</Ayuda>
    <div className="detalle-asistente"><h4>{L('Idiomas', 'Языки')}</h4><IdiomasEditor soloCreacion /></div>
    <div className="detalle-asistente">
      <h4>{L('Oficios', 'Ремёсла')} <small className="nota">({L(`SAB: puedes tener ${hay(HUECOS_OFICIOS)} extra`, `МДР: можно ${hay(HUECOS_OFICIOS)} дополнительно`)})</small></h4>
      <Huecos huecos={HUECOS_OFICIOS.filter((h) => huecoDisponible(p, h))} valores={p.oficios} set={(k, v) => upd((x) => { x.oficios[k] = v; })} p={p} />
      <h4>{L('Profesiones', 'Профессии')} <small className="nota">({L(`INT: puedes tener ${hay(HUECOS_PROFESIONES)} extra`, `ИНТ: можно ${hay(HUECOS_PROFESIONES)} дополнительно`)})</small></h4>
      <Huecos huecos={HUECOS_PROFESIONES.filter((h) => huecoDisponible(p, h))} valores={p.profesiones} set={(k, v) => upd((x) => { x.profesiones[k] = v; })} p={p} />
    </div>
  </>;
}

function PasoAlineamiento() {
  const { p, upd } = useFicha();
  return <>
    <Ayuda>{L('El alineamiento resume cómo es tu personaje. De izquierda a derecha: si respeta las normas (legal) o va a su aire (caótico). De arriba abajo: si es bueno, neutral o malvado. Toca la casilla que mejor le pegue.', 'Мировоззрение описывает характер. Слева направо: чтит законы (законный) или живёт как хочет (хаотичный). Сверху вниз: добрый, нейтральный или злой. Нажми подходящую клетку.')}</Ayuda>
    <div className="detalle-asistente"><Alineamiento p={p} set={(a) => upd((x) => { x.alineamiento = a; })} /></div>
  </>;
}

function PasoDetalles() {
  const { p, upd } = useFicha();
  return <>
    <Ayuda>{L('Ponle nombre y edad a tu personaje. Lo demás es opcional y puedes cambiarlo cuando quieras.', 'Укажи имя и возраст персонажа. Остальное — по желанию.')}</Ayuda>
    <div className="detalle-asistente detalles-asistente">
      {p.foto && <img className="retrato-asistente" src={p.foto} alt="" />}
      <Etiqueta texto="Nombre"><Texto valor={p.nombre === L('Nuevo personaje', 'Новый персонаж') ? '' : p.nombre} placeholder={L('Nombre de tu personaje', 'Имя персонажа')} set={(s) => upd((x) => { x.nombre = s; })} /></Etiqueta>
      <Etiqueta texto="Edad"><Texto numerico valor={p.edad} set={(s) => upd((x) => { x.edad = s; })} /></Etiqueta>
      <Etiqueta texto="Rasgos de personalidad"><Texto multilinea valor={p.personalidad} placeholder={L('¿Cómo es? ¿Qué le importa?', 'Какой он? Что для него важно?')} set={(s) => upd((x) => { x.personalidad = s; })} /></Etiqueta>
    </div>
    <p className="nota pequena">{L('La foto: se ha puesto el retrato de tu raza. Puedes subir la tuya en la hoja, pestaña Personaje.', 'Фото: поставлен портрет расы. Своё можно загрузить во вкладке «Персонаж».')}</p>
  </>;
}

function PasoFin() {
  const { p, avisos } = useFicha();
  const faltan = avisos.total.general + avisos.total.habilidades + avisos.total.magia + avisos.total.rasgos;
  return <>
    <p>{L(`¡${p.nombre || 'Tu personaje'} está listo para jugar!`, `${p.nombre || 'Персонаж'} готов к игре!`)}</p>
    <dl className="lista-datos">
      <dt>{L('Raza', 'Раса')}</dt><dd>{T(RU_RAZAS, p.raza)}</dd>
      <dt>{L('Clase', 'Класс')}</dt><dd>{T(RU_CLASES, p.clase)}</dd>
      <dt>{L('Trasfondo', 'Предыстория')}</dt><dd>{td(p.trasfondoEstilo) || '—'}</dd>
      <dt>PG</dt><dd>{p.pg.max}</dd>
    </dl>
    {faltan > 0
      ? <Ayuda>{L(`Aún quedan ${faltan} cosas por completar (salen con punto rojo en las pestañas): conjuros, idiomas… Puedes hacerlo con calma en la hoja.`, `Осталось заполнить ещё ${faltan} (красные точки на вкладках): заклинания, языки… Можно спокойно доделать в листе.`)}</Ayuda>
      : <p className="nota">✓ {L('No falta nada.', 'Ничего не осталось.')}</p>}
  </>;
}
