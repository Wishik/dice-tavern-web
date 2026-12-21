import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { dadosAtaqueConjuro, dadosConj, equipoConj, numConj, manoConj, type InfoConjuro } from '../bonos';
import { ModalDesglose } from './Desglose';
import { partesBonosMano, partesPorTipo, sumarDano, tipoDanoConjuro, tiposDanoConjuro } from '../potenciadores';
import { useFicha } from './Ficha';
import { BotonAnadir, Buscador, Check, Etiqueta, Modal, PuntoRojo, Seccion, Texto, TextoLargo } from '../ui';
import { Contador, useDados } from '../dice';
import { ATRIBUTOS, NOMBRE_ATRIBUTO, type Atributo, type Personaje } from '../types';
import { useDatos, type Conjuro } from '../data';
import { useBibliotecaCampana } from '../bibliotecaCampana';
import type { ConjuroFijo, ConjuroPersonaje, Item, RecargaCargas } from '../types';
import { avisosTirada, CARACTERISTICA_CONJUROS, gastarUnUso, textoBonos, bonosManoEn, claseTemporal, temporalesEn, conDados, conSigno, textoMod, dadosConjuro, mejoraCalculada, mejoraNivelSuperior, multiplicadorTruco } from '../rules';
import { L, T, RU_CLASES, RU_NOMBRE_ATRIBUTO } from '../i18n';
import { esMulticlase, nivelEn } from '../multiclase';
import { claseDeConjuro, type MagiaClase } from '../avisos';
import { tr } from '../ru';
import { td } from '../datosRu';
import { atributoAuto, atributoGrupo, ataqueCon, cdCon, fijarAtributoGrupo, grupoDe, gruposOtros, type GrupoConjuros } from '../gruposConjuros';
import { bonosEquipoEn } from '../bonosObjetos';
import { copias, esMejorable, olvidarUbicacion, fijarTextoMejorado, fijarUbicacion, nombreMejorado, quitarCopias, resolverMejorados, textoMejorado } from '../conjurosMejorados';
import { TERRENOS, subclaseEn, FUENTES, cantidadEleccion, eleccionesPendientes, opcionesEleccion, concesionesActivas, type Concesion, type Fuente } from '../conjurosRasgos';
import { avisoHechizado } from '../estadosBase';
import { canalesDe } from '../canalizadores';

const nombreNivel = (i: number) => i === 0 ? L('Trucos', 'Заговоры') : `${L('Nivel', 'Уровень')} ${i}`;
const CLASES_LANZADORAS = ['Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Hechicero', 'Mago', 'Paladín'];
const TODAS_CLASES = [...CLASES_LANZADORAS, 'Bárbaro', 'Guerrero', 'Monje', 'Pícaro'].sort((a, b) => a.localeCompare(b, 'es'));
const NIVELES = Array.from({ length: 10 }, (_, i) => i);

export function TabMagia() {
  const { p, upd, avisos, razas, bloqueado, ajeno } = useFicha();
  const [fijoPend, setFijoPend] = useState<ConjuroPersonaje | null>(null);
  const [fijoEditar, setFijoEditar] = useState<number | null>(null);
  const [elegirCopia, setElegirCopia] = useState<{ ocultar: boolean; idx: number[]; nombre: string } | null>(null);
  const todosBase = useDatos<Conjuro[]>('spells');
  // Conjuros de la biblioteca de la campaña: salen primero (con 📚) y se añaden como conjuro propio con su texto.
  const bibCampana = useBibliotecaCampana(p.id);
  const ETQ_BIB = L('📚 Biblioteca de la campaña', '📚 Библиотека кампании');
  const deCampana: Conjuro[] = (bibCampana.conjuros ?? []).map((c) => ({ nombre: c.nombre, nivel: c.nivel, escuela: ETQ_BIB, clases: [], tiempo: '', alcance: '', componentes: '', duracion: '', descripcion: c.descripcion }));
  const esDeCampana = (c: Conjuro) => c.escuela === ETQ_BIB && !c.clases.length;
  const todos = todosBase && [...deCampana, ...todosBase];
  const [elegir, setElegir] = useState<(Concesion & { fuente: Fuente }) | null>(null);
  const pendientes = eleccionesPendientes(p, razas);
  const conElecciones = concesionesActivas(p, razas).filter((c) => c.elegir);
  const [anadirQue, setAnadirQue] = useState<null | { tipo: 'truco' | 'conjuro' | 'adicional'; clase: string }>(null);
  const anadir = anadirQue?.tipo ?? null;
  // Filtros al añadir: nivel, clase y escuela (se combinan). Desde una lista de clase, la clase empieza marcada.
  const [filtroClase, setFiltroClase] = useState('');
  const [filtroEscuela, setFiltroEscuela] = useState('');
  const setAnadir = (t: null | 'truco' | 'conjuro' | 'adicional', clase = p.clase) => {
    setAnadirQue(t ? { tipo: t, clase } : null);
    if (t) { setFiltroClase(t === 'adicional' ? '' : clase.toLowerCase()); setFiltroEscuela(''); setFiltroNivel(null); }
  };
  const [ver, setVer] = useState<{ c: ConjuroPersonaje; def?: Conjuro; plus?: number; idx?: number } | null>(null);
  const [aplazados, setAplazados] = useState<string[]>([]);
  // Al formar (o subir) un conjuro «+», se vuelve a preguntar en qué lista va.
  const volverAPreguntar = (nombre: string) => setAplazados((l) => l.filter((n) => n !== nombre.toLowerCase()));
  const [nuevo, setNuevo] = useState<{ nombre: string; nivel: number; adicional: boolean; base?: Conjuro; descripcion: string; clase?: string; lista?: string } | null>(null);
  const [elegirBase, setElegirBase] = useState(false);
  const multi = esMulticlase(p);
  const claseMin = (anadirQue?.clase ?? p.clase).toLowerCase();
  const def = (n: string) => todosBase?.find((x) => x.nombre === n);
  // Multiclase: un bloque de trucos y conjuros por cada clase que lanza conjuros (o la principal si ninguna).
  const magia: MagiaClase[] = avisos.magia.length ? avisos.magia : [{ clase: p.clase, nivel: p.nivel, limiteTrucos: null, limiteConjuros: null, conjurosAbierto: false, limitePreparados: null, nivelMaxConjuro: null, nTrucos: 0, nConj: 0, nPrep: 0 }];
  const lanzadoras = magia.filter((m) => m.limiteTrucos !== null || m.limiteConjuros !== null);
  // Solo las clases que lanzan conjuros a su nivel (el Pícaro no hasta Embaucador arcano 3), o las que ya tienen conjuros apuntados.
  const grupos = [...lanzadoras, ...magia.filter((m) => !lanzadoras.includes(m) && (m.nTrucos || m.nConj))];
  const lleno = (que: string, n: number, nivel: number) => alert(L(`Ya tienes los ${n} ${que} que te tocan a nivel ${nivel}. Quita uno para cambiarlo, o añádelo en «Conjuros adicionales» si te lo da la raza, una dote o un objeto.`, `У тебя уже ${n} ${que === 'trucos' ? 'заговоров' : 'заклинаний'} — столько положено на ${nivel} уровне. Убери одно, чтобы заменить, или добавь в «Дополнительные заклинания», если его даёт раса, черта или предмет.`));

  const ListaConjuros = ({ lista, preparar, m }: { lista: { c: ConjuroPersonaje; idx: number }[]; preparar: boolean; m?: MagiaClase }) => (
    <ul className="lista-conjuros">
      {lista.map(({ c, idx }) => {
        // Copia fusionada en un conjuro «+»: se ve tachada y lleva a la versión mejorada.
        const en = fusionados.get(idx);
        if (en !== undefined && p.conjuros[en]) return (
          <li key={idx} className="conjuro-fusionado">
            <button className="conjuro-nombre" onClick={() => setVer({ c: p.conjuros[en], def: def(p.conjuros[en].nombre), plus: plus.get(en) ?? 0, idx: en })}>
              <strong><s>{td(c.nombre)}</s></strong>
              <small>🔗 {L(`Fusionado en «${nombreMejorado(td(c.nombre), plus.get(en) ?? 0)}» (${seccionDe(p.conjuros[en]).nombre}): no te falta, forma parte de la mejora.`, `Слито в «${nombreMejorado(td(c.nombre), plus.get(en) ?? 0)}» (${seccionDe(p.conjuros[en]).nombre}): оно не пропало, а стало частью улучшения.`)}</small>
            </button>
          </li>
        );
        const d = def(c.nombre);
        const mas = plus.get(idx) ?? 0;
        const bloq = bloqueoObjeto(p, c);
        const k = c.fijo?.cargas;
        return (
          <li key={idx} className={bloq ? 'conjuro-bloqueado' : ''}>
            {preparar && !c.adicional && <Check valor={!!c.preparado} set={(b) => {
              if (b && m && m.limitePreparados !== null && m.nPrep >= m.limitePreparados) { alert(L(`Ya tienes ${m.limitePreparados} conjuros preparados, el máximo a nivel ${m.nivel}. Desmarca otro primero.`, `Уже подготовлено ${m.limitePreparados} заклинаний — максимум на ${m.nivel} уровне. Сначала сними отметку с другого.`)); return; }
              upd((x) => { x.conjuros[idx].preparado = b; });
            }} titulo="Preparado" />}
            <button className="conjuro-nombre" onClick={() => setVer({ c, def: d, plus: mas, idx })}>
              {/* En la lista solo los datos básicos; la descripción completa, al tocarlo. */}
              <strong>{nombreMejorado(td(c.nombre), mas)}<small className="etq-nivel"> · {c.nivel ? `${L('Nivel', 'Уровень')} ${c.nivel}` : L('Truco', 'Заговор')}</small>{k ? <small className="cargas-fila"> · ⚡ {k.max - k.usadas}/{k.max}</small> : null}</strong>
              {(c.origen || c.adicional) && <small className="origen-conjuro"><span className="etq-fijo">📌 {L('Fijo', 'Постоянное')}</span> {c.fijo?.objeto ? textoFijo(c.fijo) : sinOrigen(c) ? '' : c.origen ? origenTexto(c.origen) : textoFijo(c.fijo)}</small>}
              {bloq && <small className="aviso-bloqueo">🔒 {bloq}</small>}
              {d && <small>{[d.escuela, d.tiempo, d.alcance, d.duracion].filter(Boolean).map((x) => td(x)).join(' · ')}</small>}
              {d?.componentes && <small className="componentes-conjuro">{td(d.componentes)}</small>}
              {!d && c.base && <small>{L('Propio, basado en', 'Своё, на основе')} {td(c.base)}</small>}
            </button>
          </li>
        );
      })}
    </ul>
  );
  const conIdx = p.conjuros.map((c, idx) => ({ c, idx }));
  const otros = gruposOtros(p);
  const [listaAnadir, setListaAnadir] = useState('');
  const abrirOtros = (lista: string) => { setListaAnadir(lista); setAnadir('adicional'); };
  const nombresLanzadoras = (lanzadoras.length ? lanzadoras : magia.filter((m) => CARACTERISTICA_CONJUROS[m.clase] && (m.nTrucos || m.nConj))).map((m) => m.clase);
  const atrPropio = (c: ConjuroPersonaje) => atributoGrupo(p, grupoDe(p, c), nombresLanzadoras, razas);
  // Los que van dentro de una clase usan la característica de esa clase.
  const atrDe = (c: ConjuroPersonaje): Atributo | '' => { const k = destinoFijo(c); if (k) return atrClase(k); if (c.fijo?.atributo && !ubicacionDe(c).raza && !ubicacionDe(c).lista) return c.fijo.atributo; return atrPropio(c); };
  // Conjuros fijos (de raza, dote, subclase o invocación) con la misma característica que una clase lanzadora:
  // van dentro de esa clase. Primero la clase de la que dependen; si no se sabe, la principal o la de más nivel.
  const atrClase = (k: string) => atributoGrupo(p, { id: `clase:${k}`, tipo: 'clase', clase: k }, nombresLanzadoras, razas);
  const bloques = grupos.filter((m) => m.clase && CARACTERISTICA_CONJUROS[m.clase]);
  const prefer = (l: MagiaClase[]) => l.length ? (l.find((m) => m.clase === p.clase) ?? [...l].sort((x, y) => y.nivel - x.nivel)[0]).clase : null;
  /** Dónde se ve un conjuro fijo: dentro de una clase, en «Conjuros raciales» o en «Otros conjuros». */
  const ubicacionDe = (c: ConjuroPersonaje): { clase?: string; raza?: boolean; lista?: string } => {
    if (!c.adicional) return {};
    if (c.fijo) {
      if (c.fijo.ubicacion === 'raza') return { raza: true };
      // Una lista de una clase que no tienes: se crea su propia sección («Conjuros de Clérigo»).
      if (c.fijo.ubicacion.startsWith('clase:')) { const k = c.fijo.ubicacion.slice(6); return bloques.some((m) => m.clase === k) ? { clase: k } : { lista: k }; }
      return {};
    }
    const g = grupoDe(p, c);
    // De rasgos de raza: a «Conjuros raciales». De rasgos de clase (subclase, invocaciones): dentro de esa clase.
    if (g.tipo === 'raza') return { raza: true };
    if (c.origen) {
      if (g.clase) return bloques.some((m) => m.clase === g.clase) ? { clase: g.clase } : {};
      // Dotes: con la clase que use su misma característica (la principal o la de más nivel).
      const a = atrPropio(c);
      return { clase: prefer(a ? bloques.filter((m) => atrClase(m.clase) === a) : []) ?? undefined };
    }
    // Añadidos a mano antes (sin datos de fijo): a su lista o a la clase cuya lista lo tiene.
    if (g.clase && bloques.some((m) => m.clase === g.clase)) return { clase: g.clase };
    const lista = def(c.nombre)?.clases ?? [];
    return { clase: prefer(bloques.filter((m) => lista.includes(m.clase.toLowerCase()))) ?? prefer(bloques) ?? undefined };
  };
  const destinoFijo = (c: ConjuroPersonaje): string | null => ubicacionDe(c).clase ?? null;
  /** Tipo, escuela y clase del conjuro (para los bonus con «Se aplica a»). */
  /** Nivel más alto al que se puede lanzar: el nivel máximo de conjuro de su clase ahora (conjuros de clase o puestos en una lista de clase). */
  const maxLanzarDe = (c: ConjuroPersonaje): number | null => {
    const clase = destinoFijo(c) ?? (!c.adicional ? claseDeConjuro(p, c) : null);
    const m = clase ? magia.find((x) => x.clase === clase)?.nivelMaxConjuro : null;
    return m ?? avisos.nivelMaxLanzar ?? avisos.nivelMaxConjuro ?? null;
  };
  const infoDe = (c: ConjuroPersonaje): InfoConjuro => {
    const d = def(c.nombre);
    const txt = (d?.descripcion ?? c.descripcion ?? '').split('\n■')[0];
    const tipos = tiposDanoConjuro(txt);
    if (tipos.length || /\d+d\d+[^.]{0,40}de da[ñn]o|da[ñn]o[^.]{0,20}\d+d\d+/i.test(txt)) tipos.push('Daño');
    if (/recupera[n]? (una cantidad de )?puntos de golpe|recupera[n]? \d+d\d+|puntos de golpe temporales/i.test(txt)) tipos.push('Curación');
    const u = ubicacionDe(c);
    const clase = c.adicional ? (u.clase ?? u.lista ?? (u.raza ? 'Raciales' : 'Otros conjuros')) : claseDeConjuro(p, c);
    return { tipos, escuela: d?.escuela ?? '', clase };
  };
  /** La lista (sección) en la que se ve el conjuro: «Conjuros de Brujo», «Conjuros raciales» u «Otros conjuros». */
  const seccionDe = (c: ConjuroPersonaje): { id: string; nombre: string } => {
    const u = ubicacionDe(c);
    const k = !c.adicional ? claseDeConjuro(p, c) : u.clase ?? u.lista;
    if (k) return { id: `clase:${k}`, nombre: L(`Conjuros de ${k}`, `Заклинания: ${T(RU_CLASES, k)}`) };
    return u.raza ? { id: 'raza', nombre: L('Conjuros raciales', 'Расовые заклинания') } : { id: 'otros', nombre: L('Otros conjuros', 'Другие заклинания') };
  };
  // Conjuros aprendidos más de una vez: queda uno («Bola de fuego +») en la lista elegida; las otras copias salen tachadas como fusionadas.
  const { plus, fusionados, grupos: gruposMejorado, preguntar } = resolverMejorados(p, (i) => { const a = atrDe(p.conjuros[i]); return [ataqueCon(p, a) ?? -99, cdCon(p, a) ?? -99]; }, (i) => seccionDe(p.conjuros[i]).id);
  const { tirarD20 } = useDados();
  const tituloGrupo = (g: GrupoConjuros) => g.tipo === 'subclase' ? <>{td(g.rasgo ?? '')}<small> · {L('siempre conocidos', 'всегда известны')}</small></> : g.tipo === 'raza' ? <>{L('Conjuros raciales', 'Расовые заклинания')}{g.rasgo && <small> · {td(g.rasgo)}</small>}</>
    : g.tipo === 'dote' ? <>{L('Dote', 'Черта')}: {td(g.rasgo ?? '')}</>
    : g.tipo === 'invocacion' ? L('Invocaciones de brujo', 'Воззвания колдуна')
    : g.tipo === 'lista' ? L(`Conjuros de ${g.clase}`, `Заклинания: ${T(RU_CLASES, g.clase ?? '')}`)
    : L('Otros', 'Другие');
  const editable = !bloqueado && !ajeno;
  // La característica sale sola; solo se cambia en modo editar (hoja desbloqueada). Va en la misma línea que su título.
  const CabeceraGrupo = ({ g }: { g: GrupoConjuros }) => {
    const auto = atributoAuto(p, g, nombresLanzadoras, razas);
    const mano = g.tipo === 'clase' && g.clase === p.clase ? p.conjuroCaracteristica : p.caracteristicaGrupos?.[g.id] ?? '';
    const actual = (mano || auto) as Atributo | '';
    return (
      <div className="cabecera-grupo en-linea">
        <span className="etq-car">{L('Característica de conjuro', 'Заклинательная характеристика')}:</span>
        {editable ? (
          <select className="campo" value={mano} onChange={(e) => upd((x) => fijarAtributoGrupo(x, g, e.target.value as Atributo | ''))}>
            <option value="">{auto ? L(`${NOMBRE_ATRIBUTO[auto]} (automática)`, `${T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[auto])} (авто)`) : L('— Ninguna —', '— Нет —')}</option>
            {ATRIBUTOS.map((k) => <option key={k} value={k}>{T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[k])}</option>)}
          </select>
        ) : <strong>{actual ? T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[actual]) : L('Ninguna', 'Нет')}</strong>}
      </div>
    );
  };
  const [filtroNivel, setFiltroNivel] = useState<number | null>(null);
  const clasesConjuros = useMemo(() => [...new Set((todosBase ?? []).flatMap((c) => c.clases.map((k) => k.toLowerCase())))].sort((a, b) => a.localeCompare(b, 'es')), [todosBase]);
  const escuelasConjuros = useMemo(() => [...new Set((todosBase ?? []).map((c) => c.escuela.toLowerCase()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [todosBase]);
  // Nivel máximo de conjuro de la clase a la que se añade (o el general).
  const maxNivelAnadir = (anadirQue ? magia.find((m) => m.clase === anadirQue.clase)?.nivelMaxConjuro : null) ?? avisos.nivelMaxConjuro ?? null;
  const anadirConjuro = (c: Conjuro) => {
    const ya = copias(p, c.nombre).length;
    // Un solo botón por lista: si es truco va a Trucos y si no a Conjuros, cada uno con su límite.
    if (anadir !== 'adicional') {
      const m = magia.find((x) => x.clase === anadirQue!.clase);
      if (m && c.nivel === 0 && m.limiteTrucos !== null && m.nTrucos >= m.limiteTrucos) { lleno('trucos', m.limiteTrucos, m.nivel); return false; }
      if (m && c.nivel > 0 && m.limiteConjuros !== null && !m.conjurosAbierto && m.nConj >= m.limiteConjuros) { lleno('conjuros', m.limiteConjuros, m.nivel); return false; }
    }
    const destino = anadir === 'adicional' ? grupoDe(p, { nombre: c.nombre, nivel: c.nivel, adicional: true, ...(listaAnadir ? { lista: listaAnadir } : {}) }).id : `clase:${multi ? anadirQue!.clase : p.clase}`;
    if (copias(p, c.nombre).some((i) => grupoDe(p, p.conjuros[i]).id === destino)) { alert(L(`«${td(c.nombre)}» ya está en este grupo. Para mejorarlo tiene que venir de otra clase, rasgo o dote.`, `«${td(c.nombre)}» уже есть в этой группе. Чтобы улучшить его, оно должно прийти из другого класса, умения или черты.`)); return false; }
    if (ya > 0 && !confirm(L(`Ya tienes «${nombreMejorado(td(c.nombre), ya - 1)}». Si lo aprendes otra vez se convierte en «${nombreMejorado(td(c.nombre), ya)}»: se verá una sola vez, en la lista que elijas, y podrás editar su texto. ¿Añadirlo?`, `У тебя уже есть «${nombreMejorado(td(c.nombre), ya - 1)}». Если выучить его ещё раз, оно станет «${nombreMejorado(td(c.nombre), ya)}»: будет показано один раз, там, где лучше атака и Сл, и его текст можно менять. Добавить?`))) return false;
    if (anadir !== 'adicional' && c.nivel > 0 && maxNivelAnadir !== null && c.nivel > maxNivelAnadir
      && !confirm(L(`«${td(c.nombre)}» es de nivel ${c.nivel}, pero ahora solo puedes lanzar conjuros hasta nivel ${maxNivelAnadir}. ¿Añadirlo igualmente?`, `«${td(c.nombre)}» — ${c.nivel} уровня, а сейчас тебе доступны заклинания только до ${maxNivelAnadir} уровня. Всё равно добавить?`))) return false;
    if (ya > 0) volverAPreguntar(c.nombre);
    if (anadir === 'adicional') { setFijoPend({ nombre: c.nombre, nivel: c.nivel, adicional: true }); return true; }
    upd((x) => { if (ya > 0) olvidarUbicacion(x, c.nombre); x.conjuros.push({ nombre: c.nombre, nivel: c.nivel, ...(multi ? { clase: anadirQue!.clase } : {}) }); });
    return true;
  };

  /** «Conjuros raciales» y «Otros conjuros»: sin títulos de rasgo, agrupados por la característica con la que se lanzan. */
  const vistaOtros = (raciales: boolean) => {
    const idx = p.conjuros.map((_, i) => i).filter((i) => { const c = p.conjuros[i]; if (!c.adicional) return false; const u = ubicacionDe(c); return !u.clase && !u.lista && !!u.raza === raciales; });
    const porAtr = new Map<string, number[]>();
    idx.forEach((i) => { const a = atrDe(p.conjuros[i]); porAtr.set(a, [...(porAtr.get(a) ?? []), i]); });
    return [...porAtr.entries()].sort((x, y) => ATRIBUTOS.indexOf(x[0] as Atributo) - ATRIBUTOS.indexOf(y[0] as Atributo)).map(([a, l]) => {
      const lista = l.map((i) => ({ c: p.conjuros[i], idx: i })).sort((x, y) => x.c.nivel - y.c.nivel || x.c.nombre.localeCompare(y.c.nombre, 'es'));
      const tr0 = lista.filter(({ c }) => c.nivel === 0), cj = lista.filter(({ c }) => c.nivel > 0);
      return (
        <div key={a || '-'} className="grupo-otros">
          <div className="cabecera-grupo en-linea"><span className="etq-car">{L('Característica de conjuro', 'Заклинательная характеристика')}:</span> <strong>{a ? T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a as Atributo]) : L('Ninguna', 'Нет')}</strong></div>
          {tr0.length > 0 && <SubPlegable id={`${raciales ? 'raza' : 'otros'}:${a}:t`} titulo={L('Trucos', 'Заговоры')}><ListaConjuros lista={tr0} preparar={false} /></SubPlegable>}
          {cj.length > 0 && <SubPlegable id={`${raciales ? 'raza' : 'otros'}:${a}:c`} titulo={L('Conjuros', 'Заклинания')}><ListaConjuros lista={cj} preparar={false} /></SubPlegable>}
        </div>
      );
    });
  };
  // En «Conjuros raciales» y «Otros conjuros» no se dice de dónde viene (eso ya está en Rasgos).
  const sinOrigen = (c: ConjuroPersonaje) => { const u = ubicacionDe(c); return !!c.adicional && !u.clase && !u.lista; };
  const hayRaciales = p.conjuros.some((c) => ubicacionDe(c).raza);
  // «¿Dónde lo pongo?»: tus clases primero y luego el resto (si eliges una que no tienes, se crea esa lista).
  const listasPosibles = [...bloques.map((m) => m.clase), ...TODAS_CLASES.filter((k) => !bloques.some((m) => m.clase === k))];
  const listasExtra = [...new Set(p.conjuros.map((c) => ubicacionDe(c).lista).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'es'));
  /** Lo que propone al añadir un conjuro fijo, según desde dónde se añade y de qué listas es. */
  const fijoInicial = (c: ConjuroPersonaje): ConjuroFijo => {
    const desde = c.lista ?? listaAnadir;
    if (desde === 'raza') return { origen: 'raza', ubicacion: 'raza' };
    if (desde) return { origen: 'otro', ubicacion: `clase:${desde}` };
    const lista = def(c.nombre)?.clases ?? [];
    const k = prefer(bloques.filter((m) => lista.includes(m.clase.toLowerCase()))) ?? prefer(bloques);
    return { origen: 'otro', ubicacion: k ? `clase:${k}` : 'otros' };
  };
  const conFijo = (c: ConjuroPersonaje, fj: ConjuroFijo) => {
    c.adicional = true; c.fijo = fj; c.preparado = undefined;
    const l = fj.ubicacion === 'raza' ? 'raza' : fj.ubicacion.startsWith('clase:') ? fj.ubicacion.slice(6) : undefined;
    if (l) c.lista = l; else delete c.lista;
    return c;
  };
  return (
    <div className="tab">
      <Seccion titulo={L('Lanzamiento', 'Колдовство')} className="lanzamiento">
        {(() => { const cs = canalesDe(p).filter((c) => c.activo); return cs.length > 0 && <p className="nota focos">🔮 {cs.map((c) => `${c.clase}${c.suelto ? '' : ` (${L('en', 'на')} ${td(c.item.nombre)})`}: ${c.equipado ? L('funciona como foco', 'работает как фокусировка') : L('no equipado', 'не надет')}`).join(' · ')}</p>; })()}
        <h4 className="subtitulo-campos">{L('Conjuros por turno', 'Заклинаний за ход')}</h4>
        <div className="fila-2 alineada">
          <Etiqueta texto="Estándar"><Texto valor={p.conjurosTurno.estandar || '1'} set={(s) => upd((x) => { x.conjurosTurno.estandar = s; })} /></Etiqueta>
          <Etiqueta texto="Adicional"><Texto valor={p.conjurosTurno.adicional || '1'} set={(s) => upd((x) => { x.conjurosTurno.adicional = s; })} /></Etiqueta>
        </div>
        {(() => {
          // Objetos equipados que dan (o quitan) conjuros por turno: se suman a lo escrito.
          const linea = (k: 'estandar' | 'adicional', t: string) => {
            const l = bonosEquipoEn(p, `conjTurno:${k}`); if (!l.length) return null;
            const ex = l.reduce((a, b) => a + b.valor, 0), base = parseInt(p.conjurosTurno[k] || '1', 10);
            return <span key={k}>🎒 {t}: {l.map((b) => `${b.valor > 0 ? '+' : ''}${b.valor} ${b.origen}`).join(', ')}{Number.isFinite(base) ? ` → ${L('total', 'итого')} ${base + ex}` : ''}</span>;
          };
          const ls = [linea('estandar', L('Estándar', 'Основное')), linea('adicional', L('Adicional', 'Бонусное'))].filter(Boolean);
          return ls.length ? <p className="nota pequena con-objetos">{ls}</p> : null;
        })()}
        {p.pm.max > 0 && (
          <div className="mana-magia">
            <small>🔷 {L('Maná', 'Мана')}</small>
            <div className="pg-actual">
              <Contador valor={p.pm.actual} set={(n) => upd((x) => { x.pm.actual = Math.max(0, Math.min(n, x.pm.max)); })} min={0} max={p.pm.max} />
              <span className="de">/ {p.pm.max}</span>
            </div>
            <div className="barra-vida barra-mana"><div style={{ width: `${Math.max(0, Math.min(100, (p.pm.actual / p.pm.max) * 100))}%` }} /></div>
            <p className="nota pequena">{L('Un conjuro gasta tanto maná como el nivel al que lo lanzas (los trucos no gastan).', 'Заклинание тратит столько маны, на каком уровне ты его накладываешь (заговоры бесплатны).')}</p>
          </div>
        )}
      </Seccion>
      <Seccion titulo={L('Bonus de conjuros', 'Бонусы заклинаний')}>
        <p className="nota pequena">{L('Bonus temporales para tus conjuros. En cada bonus puedes elegir a qué se aplica (🎯): a todos, o solo a un tipo (fuego, daño, curación…), una escuela o una clase. El daño no se suma a las curaciones. También puedes ponerlos desde dentro de cada conjuro.', 'Временные бонусы ко всем заклинаниям любого класса. Урон не прибавляется к лечению. Их можно добавить и изнутри заклинания.')}</p>
        <BonusConjuros ataque dano cd />
      </Seccion>
      {grupos.map((m) => {
        const propios = conIdx.filter(({ c }) => c.adicional ? destinoFijo(c) === m.clase : (multi ? claseDeConjuro(p, c) === m.clase : true)).sort((a, b) => a.c.nombre.localeCompare(b.c.nombre, 'es'));
        const porNivel = NIVELES.map((_, i) => propios.filter(({ c, idx }) => c.nivel === i));
        const faltanT = m.limiteTrucos ? Math.max(0, m.limiteTrucos - m.nTrucos) : 0;
        const faltanC = m.limiteConjuros ? Math.max(0, m.limiteConjuros - m.nConj) : 0;
        const g: GrupoConjuros = { id: `clase:${m.clase}`, tipo: 'clase', clase: m.clase };
        return (
          <Plegable key={m.clase} id={`clase:${m.clase}`} className="grupo-conjuros" titulo={m.clase ? L(`Conjuros de ${m.clase}`, `Заклинания: ${T(RU_CLASES, m.clase)}`) + (multi ? ` ${m.nivel}` : '') : L('Conjuros', 'Заклинания')} aviso={faltanT + faltanC}>
            <CabeceraGrupo g={g} />
            <SubPlegable id={`clase:${m.clase}:t`} titulo={<>{L('Trucos', 'Заговоры')}{m.limiteTrucos !== null && <span className="contador-limite">{m.nTrucos}/{m.limiteTrucos}</span>}{faltanT > 0 && <PuntoRojo n={faltanT} />}</>}>
              {porNivel[0].length > 0 ? <ListaConjuros lista={porNivel[0]} preparar={false} /> : <p className="vacio">{L('Sin trucos.', 'Нет заговоров.')}</p>}
            </SubPlegable>
            <SubPlegable id={`clase:${m.clase}:c`} titulo={<>{L('Conjuros', 'Заклинания')}{m.limiteConjuros !== null && <span className="contador-limite">{m.nConj}/{m.limiteConjuros}</span>}{faltanC > 0 && <PuntoRojo n={faltanC} />}</>}>
              {m.limitePreparados !== null && m.nConj > 0 && <p className={`nota ${m.nPrep > m.limitePreparados ? 'error' : ''}`}>{L('Preparados', 'Подготовлено')}: {m.nPrep}/{m.limitePreparados}</p>}
              {m.nivelMaxConjuro !== null && <p className="nota">{L('Nivel máximo de conjuro', 'Максимальный уровень заклинаний')}: {m.nivelMaxConjuro}</p>}
              {porNivel.slice(1).map((lista, k) => lista.length > 0 && (
                <div key={k}>
                  <h5 className="nivel-sub">{nombreNivel(k + 1)}</h5>
                  <ListaConjuros lista={lista} preparar={m.limitePreparados !== null} m={m} />
                </div>
              ))}

              {m.nConj > 0 && m.limitePreparados !== null && <p className="nota pequena">{L('● = preparado: los que tienes listos para lanzar hoy. Márcalos tras un descanso largo si tu clase prepara conjuros.', '● = подготовлено: то, что готово к накладыванию сегодня. Отмечай после долгого отдыха, если твой класс готовит заклинания.')}</p>}
            </SubPlegable>
            <BotonAnadir aviso={faltanT + faltanC > 0} onClick={() => setAnadir('conjuro', m.clase)}>{L('Añadir truco o conjuro', 'Добавить заговор или заклинание')}</BotonAnadir>
          </Plegable>
        );
      })}
      {listasExtra.map((k) => {
        const lista = p.conjuros.map((c, i) => ({ c, idx: i })).filter(({ c }) => ubicacionDe(c).lista === k).sort((a, b) => a.c.nivel - b.c.nivel || a.c.nombre.localeCompare(b.c.nombre, 'es'));
        const tr0 = lista.filter(({ c }) => c.nivel === 0), cj = lista.filter(({ c }) => c.nivel > 0);
        return (
          <Plegable key={'lista:' + k} id={`lista:${k}`} className="grupo-conjuros" titulo={L(`Conjuros de ${k}`, `Заклинания: ${T(RU_CLASES, k)}`)}>
            <CabeceraGrupo g={{ id: `lista:${k}`, tipo: 'lista', clase: k }} />
            {tr0.length > 0 && <SubPlegable id={`lista:${k}:t`} titulo={L('Trucos', 'Заговоры')}><ListaConjuros lista={tr0} preparar={false} /></SubPlegable>}
            {cj.length > 0 && <SubPlegable id={`lista:${k}:c`} titulo={L('Conjuros', 'Заклинания')}><ListaConjuros lista={cj} preparar={false} /></SubPlegable>}
            <BotonAnadir onClick={() => abrirOtros(k)}>{L('Añadir aquí', 'Добавить сюда')}</BotonAnadir>
          </Plegable>
        );
      })}
      {hayRaciales && (
        <Plegable id="raciales" titulo={L('Conjuros raciales', 'Расовые заклинания')} className="otros-conjuros raciales">
          {vistaOtros(true)}
        </Plegable>
      )}
      <Plegable id="otros" titulo={L('Otros conjuros', 'Другие заклинания')} aviso={pendientes.length} className="otros-conjuros">
        <p className="nota pequena">{L('Aquí se añaden los conjuros fijos: no cuentan para el límite de tu clase. Al añadirlo eliges en qué lista se ve (la de cualquier clase, raciales o aquí; si no tienes esa lista, se crea) y si tiene usos ilimitados o cargas. Los que dan tus rasgos y dotes se ponen solos al llegar al nivel.', 'От расы, черт, воззваний или предметов. Не считаются в лимит класса. Заклинания от расы и черт (✨) добавляются сами, когда доходишь до нужного уровня.')}</p>
        {pendientes.map((c) => (
          <button key={c.id} className="aviso-rojo elegir-conjuro" onClick={() => setElegir(c)}>
            <PuntoRojo /> {L(`«${td(c.fuente.rasgo)}» te deja elegir ${cantidadEleccion(c.elegir!, p) > 1 ? `${cantidadEleccion(c.elegir!, p)} conjuros` : 'un conjuro'}: toca para escoger`, `«${td(c.fuente.rasgo)}» даёт выбрать ${cantidadEleccion(c.elegir!, p) > 1 ? `${cantidadEleccion(c.elegir!, p)} заклинания` : 'заклинание'}: нажми, чтобы выбрать`)}
          </button>
        ))}
        {nivelEn(p, 'Druida') >= 3 && /tierra/i.test(subclaseEn(p, 'Druida')) && (
          <label className="etiqueta"><span>{L('Terreno del Círculo de la tierra (se elige tras un descanso largo)', 'Местность Круга земли (выбирается после долгого отдыха)')}</span>
            <select className="campo" value={p.elecciones?.['Druida:terreno']?.[0] ?? ''} onChange={(e) => upd((x) => { x.elecciones = { ...(x.elecciones ?? {}), 'Druida:terreno': e.target.value ? [e.target.value] : [] }; })}>
              <option value="">{L('— Elige terreno —', '— Выбери местность —')}</option>
              {TERRENOS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
            </select>
          </label>
        )}
        {vistaOtros(false)}
        <BotonAnadir onClick={() => abrirOtros('')}>{L('Añadir a otros conjuros', 'Добавить в другие заклинания')}</BotonAnadir>
      </Plegable>
      {elegirCopia && <ModalCopias nombre={elegirCopia.nombre} ocultar={elegirCopia.ocultar} idx={elegirCopia.idx} editable={editable} onClose={() => setElegirCopia(null)}
        donde={(c) => destinoFijo(c) ? L(`Conjuros de ${destinoFijo(c)}`, `Заклинания: ${T(RU_CLASES, destinoFijo(c)!)}`) : ubicacionDe(c).raza ? L('Conjuros raciales', 'Расовые заклинания') : c.adicional ? L('Otros conjuros', 'Другие заклинания') : L(`Conjuros de ${claseDeConjuro(p, c)}`, `Заклинания: ${T(RU_CLASES, claseDeConjuro(p, c))}`)}
        origen={(c) => c.origen ? `✨ ${origenTexto(c.origen)}` : c.adicional ? `📌 ${textoFijo(c.fijo)}` : L('Aprendido con la clase', 'Выучено классом')}
        onAplicar={(sel) => { upd((x) => quitarCopias(x, sel, elegirCopia.ocultar)); setElegirCopia(null); }} />}
      {fijoPend && <ModalFijo nombre={fijoPend.nombre} clases={listasPosibles} inicial={fijoInicial(fijoPend)} onClose={() => setFijoPend(null)}
        onGuardar={(fj) => { upd((x) => { if (copias(x, fijoPend.nombre).length) olvidarUbicacion(x, fijoPend.nombre); x.conjuros.push(conFijo({ ...fijoPend }, fj)); }); setFijoPend(null); }} />}
      {fijoEditar !== null && p.conjuros[fijoEditar] && <ModalFijo nombre={p.conjuros[fijoEditar].nombre} clases={listasPosibles} inicial={{ ...(p.conjuros[fijoEditar].fijo ?? fijoInicial(p.conjuros[fijoEditar])), atributo: p.conjuros[fijoEditar].fijo?.atributo ?? (atrDe(p.conjuros[fijoEditar]) || undefined) }} onClose={() => setFijoEditar(null)}
        onGuardar={(fj) => { const i = fijoEditar; upd((x) => { const c = x.conjuros[i]; if (c) { const usadas = c.fijo?.cargas?.usadas ?? 0; conFijo(c, { ...fj, ...(fj.cargas ? { cargas: { ...fj.cargas, usadas: Math.min(usadas, fj.cargas.max) } } : {}) }); } }); setFijoEditar(null); setVer(null); }} />}
      {elegir && todosBase && <ModalElegir c={elegir} todos={todosBase} otras={conElecciones} onCambiar={setElegir} onClose={() => setElegir(null)} />}
      {!p.clase && <p className="nota">{L('Elige una clase en «Personaje» para ver cuántos trucos y conjuros te tocan.', 'Выбери класс в «Персонаже», чтобы увидеть, сколько заговоров и заклинаний положено.')}</p>}

      {(p.ocultos?.conjuros?.length ?? 0) > 0 && (
        <Seccion titulo={L('Conjuros ocultos', 'Скрытые заклинания')} className="ocultos">
          <p className="nota pequena">{L('No existen a todos los efectos hasta que los vuelvas a mostrar (en modo editar).', 'Ни на что не влияют, пока не вернёшь их (в режиме правки).')}</p>
          <ul className="lista-rasgos lista-ocultos">
            {p.ocultos!.conjuros!.map((c, i) => <li key={i}><span className="nombre-oculto"><strong>{td(c.nombre)}</strong> <small>{c.nivel ? `${L('Nivel', 'Уровень')} ${c.nivel}` : L('Truco', 'Заговор')}</small></span>
              {editable && <button className="btn pequeno" onClick={() => upd((x) => { const [q] = x.ocultos!.conjuros!.splice(i, 1); if (q) x.conjuros.push(q); })}>👁 {L('Mostrar', 'Показать')}</button>}</li>)}
          </ul>
        </Seccion>
      )}
      {p.conjuros.length === 0 && <p className="vacio">{L('Aún no tienes conjuros.', 'Пока нет заклинаний.')}</p>}

      {anadir && (
        <Modal titulo={tr(anadir === 'truco' ? 'Añadir truco' : anadir === 'adicional' ? 'Añadir conjuro adicional' : 'Añadir conjuro')} onClose={() => setAnadir(null)}>
          {anadir === 'adicional' && <p className="nota pequena">{L('Después de elegirlo te preguntaré de dónde viene, dónde ponerlo y cuántos usos tiene.', 'После выбора спрошу, откуда оно, куда его поместить и сколько у него использований.')}</p>}
          {anadir !== 'adicional' && <p className="nota pequena">{L('Si es un truco va a «Trucos»; si es un conjuro, a «Conjuros».', 'Заговор попадёт в «Заговоры», заклинание — в «Заклинания».')}</p>}
          <div className="filtro-nivel" role="group" aria-label={L('Filtrar por nivel', 'Фильтр по уровню')}>
            <span className="etq-filtro">{L('Nivel', 'Уровень')}:</span>
            <button type="button" className={`chip ${filtroNivel === null ? 'activo' : ''}`} onClick={() => setFiltroNivel(null)}>{L('Todos', 'Все')}</button>
            {NIVELES.map((n) => (
              <button key={n} type="button" className={`chip ${filtroNivel === n ? 'activo' : ''} ${anadir !== 'adicional' && maxNivelAnadir !== null && n > maxNivelAnadir ? 'fuera-nivel' : ''}`} onClick={() => setFiltroNivel(filtroNivel === n ? null : n)}>{n === 0 ? L('Truco', 'Заговор') : n}</button>
            ))}
          </div>
          <div className="filtros-conjuro">
            <label className="etiqueta"><span>{L('Clase', 'Класс')}</span>
              <select className="campo" value={filtroClase} onChange={(e) => setFiltroClase(e.target.value)}>
                <option value="">{L('Todas las clases', 'Все классы')}</option>
                {clasesConjuros.map((k) => <option key={k} value={k}>{td(k[0].toUpperCase() + k.slice(1))}</option>)}
              </select>
            </label>
            <label className="etiqueta"><span>{L('Escuela', 'Школа')}</span>
              <select className="campo" value={filtroEscuela} onChange={(e) => setFiltroEscuela(e.target.value)}>
                <option value="">{L('Todas las escuelas', 'Все школы')}</option>
                {escuelasConjuros.map((k) => <option key={k} value={k}>{td(k[0].toUpperCase() + k.slice(1))}</option>)}
              </select>
            </label>
          </div>
          {anadir !== 'adicional' && maxNivelAnadir !== null && <p className="nota pequena">{L(`Ahora puedes lanzar hasta nivel ${maxNivelAnadir}. Los niveles en gris son superiores: si eliges uno, te avisaré.`, `Сейчас доступно до ${maxNivelAnadir} уровня. Серые уровни выше — если выберешь такое, я предупрежу.`)}</p>}
          {!todos ? <p>{L('Cargando…', 'Загрузка…')}</p> : (
            <Buscador<Conjuro>
              items={todos}
              crear={L('conjuro', 'заклинание')}
              texto={(c) => c.nombre}
              placeholder={anadir === 'truco' ? L('Escribe el nombre del truco…', 'Напиши название заговора…') : L('Escribe el nombre del conjuro…', 'Напиши название заклинания…')}
              filtro={(c) => (filtroNivel === null || c.nivel === filtroNivel)
                && (!filtroClase || esDeCampana(c) || c.clases.includes(filtroClase))
                && (!filtroEscuela || c.escuela.toLowerCase() === filtroEscuela)
                && (esMejorable(c.nombre) || !p.conjuros.some((x) => x.nombre === c.nombre))}
              render={(c) => <span className="res-conjuro"><strong>{td(c.nombre)}{copias(p, c.nombre).length > 0 && <small className="ya-tienes"> · {L('ya lo tienes: se hará', 'уже есть: станет')} {nombreMejorado('', copias(p, c.nombre).length).trim()}</small>}</strong><small>{c.nivel ? `${L('Nivel', 'Уровень')} ${c.nivel}` : L('Truco', 'Заговор')} · {td(c.escuela)}{c.clases.length ? ` · ${c.clases.join(', ')}` : ''}</small></span>}
              onElegir={(c) => {
                if (typeof c === 'string') { setNuevo({ nombre: c, nivel: filtroNivel ?? 1, adicional: anadir === 'adicional', descripcion: '', clase: anadirQue?.clase, lista: listaAnadir }); setAnadir(null); return; }
                if (esDeCampana(c)) { setNuevo({ nombre: c.nombre, nivel: c.nivel, adicional: anadir === 'adicional', descripcion: c.descripcion, clase: anadirQue?.clase, lista: listaAnadir }); setAnadir(null); return; }
                if (anadirConjuro(c)) setAnadir(null);
              }}
            />
          )}

        </Modal>
      )}
      {nuevo && (
        <Modal titulo="Crear conjuro propio" onClose={() => setNuevo(null)}
          pie={<button className="btn primario" disabled={!nuevo.nombre.trim()} onClick={() => {
            const c: ConjuroPersonaje = { nombre: nuevo.nombre.trim(), nivel: nuevo.nivel, ...(nuevo.adicional ? { adicional: true } : {}), ...(nuevo.base ? { base: nuevo.base.nombre } : {}), ...(multi && !nuevo.adicional && nuevo.clase ? { clase: nuevo.clase } : {}), descripcion: nuevo.descripcion };
            if (nuevo.adicional) setFijoPend(c); else upd((x) => { x.conjuros.push(c); });
            setNuevo(null);
          }}>{L('Guardar conjuro', 'Сохранить заклинание')}</button>}>
          <label className="etiqueta"><span>{L('Nombre de tu conjuro', 'Название твоего заклинания')}</span>
            <input className="campo" value={nuevo.nombre} placeholder={tr('p. ej. Bola de hielo de Wishik')} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          </label>
          <label className="etiqueta"><span>{L('Basado en (opcional)', 'На основе (по желанию)')}</span>
            <button type="button" className="campo boton-exp" onClick={() => setElegirBase(true)}>{nuevo.base ? td(nuevo.base.nombre) : L('Elegir un conjuro base…', 'Выбрать базовое заклинание…')}</button>
          </label>
          <label className="etiqueta"><span>{L('Nivel', 'Уровень')}</span>
            <select className="campo" value={nuevo.nivel} onChange={(e) => setNuevo({ ...nuevo, nivel: +e.target.value })}>{NIVELES.map((i) => <option key={i} value={i}>{i === 0 ? L('Truco', 'Заговор') : nombreNivel(i)}</option>)}</select>
          </label>
          <label className="etiqueta"><span>{L('Descripción', 'Описание')}{nuevo.base ? L(` (copiada de ${nuevo.base.nombre}: cámbiala como quieras)`, ` (скопировано из «${nuevo.base.nombre}»: меняй как хочешь)`) : ''}</span>
            <Texto multilinea filas={10} valor={nuevo.descripcion} set={(v) => setNuevo((n) => n && { ...n, descripcion: v })} placeholder="Qué hace, daño, alcance, duración…" />
          </label>
          {elegirBase && todos && (
            <Modal titulo="Conjuro base" onClose={() => setElegirBase(false)}>
              <Buscador<Conjuro> items={todos} texto={(c) => c.nombre} placeholder="Busca el conjuro base…"
                render={(c) => <span className="res-conjuro"><strong>{td(c.nombre)}</strong><small>{c.nivel ? `${L('Nivel', 'Уровень')} ${c.nivel}` : L('Truco', 'Заговор')} · {td(c.escuela)}</small></span>}
                onElegir={(c) => {
                  if (typeof c !== 'string') setNuevo((n) => n && { ...n, base: c, nivel: c.nivel, descripcion: `${td(c.tiempo)} · ${td(c.alcance)} · ${td(c.componentes)} · ${td(c.duracion)}\n\n${td(c.descripcion)}` });
                  setElegirBase(false);
                }} />
            </Modal>
          )}
        </Modal>
      )}
      {!ajeno && (() => {
        // Se acaba de formar un conjuro «+» con copias en listas distintas: ¿en cuál lo quieres?
        const q = preguntar.find((x) => !aplazados.includes(x.nombre.toLowerCase()));
        if (!q) return null;
        const nom = nombreMejorado(td(q.nombre), copias(p, q.nombre).length - 1);
        return (
          <Modal titulo={`⭐ ${nom}`} onClose={() => setAplazados((l) => [...l, q.nombre.toLowerCase()])}>
            <p>{L(`Has aprendido «${td(q.nombre)}» en varias listas, así que se fusiona en «${nom}». ¿En qué lista lo quieres?`, `«${td(q.nombre)}» выучено в нескольких списках и сливается в «${nom}». В каком списке его держать?`)}</p>
            <div className="lista-opciones">{q.idx.map((i) => { const g = seccionDe(p.conjuros[i]); return <button key={g.id} className="btn" onClick={() => upd((x) => fijarUbicacion(x, q.nombre, g.id))}>{g.nombre}</button>; })}</div>
            <p className="nota pequena">{L('En las otras listas saldrá tachado como «fusionado». Lo puedes cambiar luego desde el propio conjuro.', 'В других списках оно будет зачёркнуто как «слито». Потом можно поменять в самом заклинании.')}</p>
          </Modal>
        );
      })()}
      {ver && (
        <Modal titulo={nombreMejorado(td(ver.c.nombre), ver.plus ?? 0)} onClose={() => setVer(null)}
          pie={<>{ver.plus ? (() => {
              // Siempre pregunta qué copias (una, varias o todas); fuera del modo editar las fijas no se pueden quitar.
              const todas = copias(p, ver.c.nombre);
              const abrir = (ocultar: boolean) => { setElegirCopia({ ocultar, idx: todas, nombre: ver.c.nombre }); setVer(null); };
              return <>
                {editable && <button className="btn" onClick={() => abrir(true)}>🙈 {L('Ocultar…', 'Скрыть…')}</button>}
                {!ajeno && <button className="btn peligro" onClick={() => abrir(false)}>{L('Quitar…', 'Убрать…')}</button>}
              </>;
            })()
            : ver.c.adicional && (bloqueado || ajeno) ? <span className="nota">📌 {ver.c.origen ? `${L('Te lo da', 'Даёт')}: ${origenTexto(ver.c.origen)}. ` : ''}{L('Conjuro fijo: se quita en modo editar (candado de la lista de personajes).', 'Постоянное заклинание: убирается в режиме правки.')}</span>
            : ajeno ? null : <button className="btn peligro" onClick={() => {
              if (ver.c.origen && !confirm(L(`«${td(ver.c.nombre)}» te lo da ${origenTexto(ver.c.origen)}. ¿Quitarlo igualmente? No se volverá a poner solo.`, `«${td(ver.c.nombre)}» даёт ${origenTexto(ver.c.origen)}. Всё равно убрать? Само больше не добавится.`))) return;
              upd((x) => {
                const i = ver.idx !== undefined && x.conjuros[ver.idx]?.nombre === ver.c.nombre ? ver.idx : x.conjuros.findIndex((c) => c.nombre === ver.c.nombre && c.nivel === ver.c.nivel && c.origen === ver.c.origen);
                if (i < 0) return;
                const [q] = x.conjuros.splice(i, 1);
                if (q.origen) x.conjurosQuitados = [...(x.conjurosQuitados ?? []), `${q.origen}|${q.nombre}`];
              });
              setVer(null);
            }}>{L('Quitar de la lista', 'Убрать из списка')}</button>}
            {!ver.plus && editable && <button className="btn" onClick={() => {
              upd((x) => {
                const i = ver.idx !== undefined && x.conjuros[ver.idx]?.nombre === ver.c.nombre ? ver.idx : x.conjuros.findIndex((c) => c.nombre === ver.c.nombre && c.nivel === ver.c.nivel && c.origen === ver.c.origen);
                if (i < 0) return;
                const [q] = x.conjuros.splice(i, 1);
                x.ocultos = { ...(x.ocultos ?? {}), conjuros: [...(x.ocultos?.conjuros ?? []), q] };
              });
              setVer(null);
            }}>🙈 {L('Ocultar', 'Скрыть')}</button>}</>}>
          {(() => {
            if (ver.plus) {
              const base = ver.def ? `${td(ver.def.tiempo)} · ${td(ver.def.alcance)} · ${td(ver.def.componentes)} · ${td(ver.def.duracion)}\n\n${td(ver.def.descripcion)}` : '';
              const texto = textoMejorado(p, ver.c.nombre, ver.plus, base);
              const donde = copias(p, ver.c.nombre).map((i) => seccionDe(p.conjuros[i]).nombre);
              const este = ver.idx !== undefined && p.conjuros[ver.idx]?.nombre === ver.c.nombre ? p.conjuros[ver.idx] : ver.c;
              return <>
                <p className="nota mejorado">⭐ {L(`Conjuro mejorado: lo has aprendido ${ver.plus + 1} veces (${donde.join(', ')}). Las otras copias se han fusionado en esta y salen tachadas en su lista.`, `Улучшенное заклинание: выучено ${ver.plus + 1} раз (${donde.join(', ')}). Остальные копии слиты в это и показаны зачёркнутыми в своих списках.`)}</p>
                <Lanzar texto={texto} nivel={ver.c.nivel} nombre={nombreMejorado(ver.c.nombre, ver.plus)} atr={atrDe(este)} info={infoDe(este)} conjuro={este} maxNivel={maxLanzarDe(este)} />
                <label className="etiqueta"><span>{L('Texto de la versión mejorada (cámbialo según la mejora de tu partida)', 'Текст улучшенной версии (поменяй под улучшение в твоей партии)')}</span>
                  <Texto multilinea filas={10} valor={texto} set={(v) => upd((x) => fijarTextoMejorado(x, ver.c.nombre, ver.plus!, v))} />
                </label>
              </>;
            }
            const actual = ver.idx !== undefined && p.conjuros[ver.idx]?.nombre === ver.c.nombre ? p.conjuros[ver.idx] : p.conjuros.find((c) => c.nombre === ver.c.nombre);
            const mio = actual;
            if (mio && mio.descripcion !== undefined) return <>
              <Lanzar texto={mio.descripcion} nivel={mio.nivel} nombre={mio.nombre} atr={atrDe(mio)} info={infoDe(mio)} conjuro={mio} maxNivel={maxLanzarDe(mio)} />
              <p className="subtitulo">{L('Conjuro propio', 'Своё заклинание')}{mio.base ? L(` basado en ${mio.base}`, ` на основе «${mio.base}»`) : ''}</p>
              <label className="etiqueta"><span>{L('Descripción (puedes cambiarla)', 'Описание (можно менять)')}</span>
                <Texto multilinea filas={8} valor={mio.descripcion} set={(v) => upd((x) => { const c = x.conjuros.find((c) => c.nombre === ver.c.nombre); if (c) c.descripcion = v; })} />
              </label>
            </>;
            return <>
              <Lanzar texto={ver.def?.descripcion ?? ''} nivel={ver.c.nivel} nombre={ver.c.nombre} atr={atrDe(actual ?? ver.c)} info={infoDe(actual ?? ver.c)} conjuro={actual ?? ver.c} maxNivel={maxLanzarDe(actual ?? ver.c)} />
              {ver.def ? <FichaConjuro c={ver.def} /> : <p className="nota">{L('Conjuro personalizado (no está en la base).', 'Своё заклинание (нет в базе).')}</p>}
            </>;
          })()}
          {(() => {
            const i = p.conjuros.findIndex((c) => c.nombre === ver.c.nombre && c.adicional && !c.origen);
            if (i < 0) return null;
            const c = p.conjuros[i];
            return <div className="fijo-ver">
              <p className="nota">📌 {textoFijo(c.fijo)}{c.fijo?.cargas ? ` · ${c.fijo.cargas.max} ${L('cargas', 'заряд.')}, ${textoRecarga(c.fijo.cargas.recarga)}` : ` · ${L('usos ilimitados', 'без ограничений')}`}</p>
              {!ajeno && <button className="btn enlace pequeno" onClick={() => setFijoEditar(i)}>⚙️ {L('Cambiar origen, ubicación y usos', 'Изменить происхождение, место и использования')}</button>}
            </div>;
          })()}
          <label className="etiqueta"><span>{L('Mis notas', 'Мои заметки')}</span>
            <Texto multilinea filas={3} valor={p.conjuros.find((c) => c.nombre === ver.c.nombre)?.notas ?? ''} set={(v) => upd((x) => { const c = x.conjuros.find((c) => c.nombre === ver.c.nombre); if (c) c.notas = v; })} />
          </label>
        </Modal>
      )}
      {(avisos.trucos > 0 || avisos.conjuros > 0) && <p className="aviso-rojo"><PuntoRojo /> {L(`Según tu clase y nivel puedes aprender ${[avisos.trucos && `${avisos.trucos} truco(s)`, avisos.conjuros && `${avisos.conjuros} conjuro(s)`].filter(Boolean).join(' y ')} más.`, `По классу и уровню можно выучить ещё: ${[avisos.trucos && `заговоры — ${avisos.trucos}`, avisos.conjuros && `заклинания — ${avisos.conjuros}`].filter(Boolean).join(', ')}.`)}</p>}
    </div>
  );
}

export function FichaConjuro({ c }: { c: Conjuro }) {
  return (
    <>
      <p className="subtitulo">{c.nivel ? L(`${c.escuela[0].toUpperCase() + c.escuela.slice(1)} de nivel ${c.nivel}`, `${td(c.escuela)}, ${c.nivel} уровень`) : L(`Truco de ${c.escuela}`, `Заговор (${td(c.escuela)})`)} ({c.clases.join(', ')})</p>
      <dl className="lista-datos">
        <dt>{tr('Tiempo de lanzamiento')}</dt><dd>{td(c.tiempo)}</dd><dt>{tr('Alcance')}</dt><dd>{td(c.alcance)}</dd>
        <dt>{tr('Componentes')}</dt><dd>{td(c.componentes)}</dd><dt>{tr('Duración')}</dt><dd>{td(c.duracion)}</dd>
      </dl>
      <TextoLargo texto={c.descripcion} />
    </>
  );
}

/** Lanzar el conjuro: elegir a qué nivel (gasta ese maná), tirada de ataque, CD y dados de daño/curación (con la mejora por nivel). */
function Lanzar({ texto: completo, nivel, nombre, atr, info, conjuro, maxNivel }: { texto: string; nivel: number; nombre: string; atr: Atributo | ''; info: InfoConjuro; conjuro?: ConjuroPersonaje; /** Nivel máximo de conjuro de su clase ahora. */ maxNivel?: number | null }) {
  // El perfil de criatura (líneas «■ …») no cuenta para dados ni mejoras.
  const texto = completo.split('\n■')[0];
  const { p, upd, avisos, ajeno } = useFicha();
  const { tirar, tirarD20 } = useDados();
  const at = ataqueCon(p, atr, info), cd = cdCon(p, atr, info);
  // Solo hasta el nivel máximo de conjuro que tiene ahora su clase (Катя): un mago con nivel máximo 4 no lo sube por encima de 4.
  const maxNormal = Math.max(nivel, Math.min(9, maxNivel ?? avisos.nivelMaxLanzar ?? avisos.nivelMaxConjuro ?? 9));
  const maxEsp = maxNormal;
  const [espacio, setEspacio] = useState(nivel);
  const [lanzado, setLanzado] = useState('');
  const pideAtaque = /tirada de ataque|ataque de conjuro/i.test(texto);
  const pideSalvacion = /tirada de salvaci[oó]n/i.test(texto);
  const sube = nivel > 0 && /aumentan? en \d+d\d+ por cada nivel (?:de espacio )?por encima/i.test(texto);
  const mejora = nivel > 0 ? mejoraNivelSuperior(texto) : '';
  // Solo hay botón de dados si el conjuro hace daño o cura de verdad (no p. ej. Alterar el propio aspecto, que cambia tu ataque sin armas).
  const cura = /recupera[n]? (una cantidad de )?puntos de golpe|recupera[n]? \d+d\d+|puntos de golpe temporales|cantidad de puntos de golpe igual/i.test(texto);
  const hace = pideAtaque || pideSalvacion || cura || /\b(inflig|recib|sufr|caus)(e|en|es|ir[áa]n?|iréis|a|an|ar[áa]n?|aréis)(?![a-záéíóúñ])[^.]{0,40}\d+d\d+|\d+d\d+[^.]{0,30}de daño[^.]{0,30}(a cada|al objetivo|a la criatura|a todas)|\b(recupera|restaura|cura)[a-záéíóúñ]*[^.]{0,60}\d+d\d+|\d+d\d+[^.]{0,25}daño [a-záéíóúñ]* ?(adicional|extra)|\b(tira|tirar|suma|sumar|añade|añadir)\b[^.]{0,15}\d+d\d+/i.test(texto);
  const calc = mejoraCalculada(texto, nivel, espacio);
  // Dardos/rayos: todos los proyectiles que hay a ese nivel (también a nivel base, p. ej. «tres dardos»).
  const proy = calc?.proyectiles ?? (() => { const b = texto.match(/\b(tres|dos|cuatro) (dardos|rayos)\b/i); return b && /adicional por cada nivel/i.test(texto) ? { n: ({ dos: 2, tres: 3, cuatro: 4 } as Record<string, number>)[b[1].toLowerCase()], nombre: b[2].toLowerCase() } : undefined; })();
  let dados = hace ? dadosConjuro(texto, nivel, p.nivel, espacio) : [];
  // Sin tirada de ataque (Proyectil mágico): se tiran todos juntos, N × el daño de uno.
  const uno = proy && !pideAtaque ? dados[0] : undefined;
  if (proy && !pideAtaque && dados[0]) { const m = dados[0].match(/^(\d+)d(\d+)(?:\+(\d+))?$/); if (m) dados = [`${Number(m[1]) * proy.n}d${m[2]}${m[3] ? `+${Number(m[3]) * proy.n}` : ''}`, ...dados.slice(1)]; }
  // Bonus generales de daño de conjuros (apartado «Bonus de conjuros»): no se suman a las curaciones.
  const soloCura = cura && !pideAtaque && !pideSalvacion;
  const extraDano = [...dadosConj(p, 'conj:dano', info), ...(numConj(p, 'conj:dano', info) ? [conSigno(numConj(p, 'conj:dano', info))] : [])];
  // Daño de conjuros de objetos equipados (con su filtro). A una curación solo si el filtro dice «Curación».
  // A una curación: «Sanación con conjuros» (y el bonificador general); los de daño solo si su filtro dice «Curación».
  const deObjetos = soloCura
    ? [...equipoConj(p, 'curaConjuro', info), ...equipoConj(p, 'danoConjuro', info).filter((b) => b.donde === 'danoConjuro' && b.filtro?.tipos?.some((t) => /curaci/i.test(t)))]
    : equipoConj(p, 'danoConjuro', info);
  const partesObjetos = deObjetos.map((b) => ({ formula: b.dado ?? (b.valor > 0 ? `+${b.valor}` : String(b.valor)), tipo: b.tipo }));
  const dadosBase = dados;
  if (!soloCura && extraDano.length) dados = dados.map((d) => sumarDano(d, extraDano));
  if (partesObjetos.length) dados = dados.map((d) => sumarDano(d, partesObjetos.map((x) => (/^[+-]/.test(x.formula) ? x.formula : `+${x.formula}`))));
  // Daño por tipo: el del conjuro y aparte los bonus a mano que nombran otro tipo.
  const tipoConj = tipoDanoConjuro(texto);
  const partesDe = (i: number) => soloCura ? undefined : partesPorTipo(tipoConj, [{ formula: dadosBase[i] }, ...partesBonosMano(manoConj(p, 'conj:dano', info)), ...partesObjetos.map((x) => ({ formula: x.formula.replace(/^\+/, ''), tipo: x.tipo }))]);
  const mejoraTruco = nivel === 0 && /mejora de truco/i.test(texto) && multiplicadorTruco(p.nivel) > 1;
  const cargas = conjuro?.fijo?.cargas;
  const quedan = cargas ? cargas.max - cargas.usadas : 0;
  const bloq = conjuro ? bloqueoObjeto(p, conjuro) : '';
  const conMana = p.pm.max > 0 && !cargas;
  const usarCarga = (n: number) => upd((x) => { const c = x.conjuros[idxConjuro(x, conjuro!)]; if (c?.fijo?.cargas) c.fijo.cargas.usadas = Math.max(0, Math.min(c.fijo.cargas.max, c.fijo.cargas.usadas + n)); });
  const lanzar = () => {
    if (cargas) {
      if (quedan <= 0) { alert(L('No te quedan cargas de este conjuro.', 'Зарядов этого заклинания не осталось.')); return; }
      usarCarga(1); upd((x) => { if (pideSalvacion && !dados.length) gastarUnUso(x, ['conj:cd'], info); });
      setLanzado(L(`Lanzado a nivel ${espacio}: −1 carga (te quedan ${quedan - 1}).`, `Наложено на ${espacio} уровне: −1 заряд (осталось ${quedan - 1}).`));
      return;
    }
    if (espacio > maxNormal && !confirm(L(`Ahora tu nivel máximo de conjuro es ${maxNormal}. ¿Lanzarlo igualmente a nivel ${espacio}?`, `Сейчас твой максимальный уровень заклинаний — ${maxNormal}. Всё равно наложить на ${espacio} уровне?`))) return;
    if (conMana && p.pm.actual < espacio) { alert(L(`No te queda maná suficiente: necesitas ${espacio} y tienes ${p.pm.actual}.`, `Не хватает маны: нужно ${espacio}, у тебя ${p.pm.actual}.`)); return; }
    upd((x) => { if (conMana) x.pm.actual = Math.max(0, x.pm.actual - espacio); if (pideSalvacion && !dados.length) gastarUnUso(x, ['conj:cd'], info); });
    setLanzado(conMana ? L(`Lanzado a nivel ${espacio}: −${espacio} maná (te quedan ${p.pm.actual - espacio}).`, `Наложено на ${espacio} уровне: −${espacio} маны (осталось ${p.pm.actual - espacio}).`) : L(`Lanzado a nivel ${espacio}.`, `Наложено на ${espacio} уровне.`));
  };
  const hayTiradas = pideAtaque || pideSalvacion || dados.length > 0;
  const filaCargas = cargas && (
    <div className="cargas-conjuro">
      <span>⚡ {L('Cargas', 'Заряды')}: <strong>{quedan}/{cargas.max}</strong> <small>({textoRecarga(cargas.recarga)})</small></span>
      {!ajeno && !bloq && <>
        {nivel === 0 && <button className="btn pequeno" disabled={quedan <= 0} onClick={() => usarCarga(1)}>{L('Gastar una', 'Потратить')}</button>}
        <button className="btn pequeno" disabled={cargas.usadas === 0} onClick={() => usarCarga(-cargas.max)}>↺ {L('Recargar', 'Восстановить')}</button>
      </>}
    </div>
  );
  if (bloq) return <div className="lanzar"><p className="aviso-rojo">🔒 {bloq}</p>{filaCargas}</div>;
  const hech = avisoHechizado(L, p.estados ?? [], p.estadosDetalle ?? {});
  const avisoHech = hech && <p className="aviso-rojo">💞 {hech}</p>;
  if (nivel === 0 && !hayTiradas) return (filaCargas || avisoHech) ? <>{avisoHech}{filaCargas}</> : null;
  return (
    <div className="lanzar">
      {avisoHech}
      {filaCargas}
      {(pideAtaque || pideSalvacion || (dados.length > 0 && !soloCura)) && !ajeno && <BonusConjuros dentro info={info} ataque={pideAtaque} dano={dados.length > 0 && !soloCura} cd={pideSalvacion} />}
      {nivel > 0 && (
        <div className="fila-lanzar">
          <label className="etiqueta espacio-conjuro"><span>{L('Lanzar a nivel', 'Накладывать на уровне')}</span>
            <select className="campo" value={espacio} onChange={(e) => { setEspacio(+e.target.value); setLanzado(''); }}>
              {Array.from({ length: maxEsp - nivel + 1 }, (_, k) => nivel + k).map((n) => <option key={n} value={n}>{L('Nivel', 'Уровень')} {n}{n === nivel ? L(' (base)', ' (базовый)') : ''}{conMana ? ` · ${n} ${L('maná', 'маны')}` : ''}{n > maxNormal ? L(' · por encima de tu nivel', ' · выше твоего уровня') : ''}</option>)}
            </select>
          </label>
          {!ajeno && <button className="btn primario" disabled={!!cargas && quedan <= 0} onClick={lanzar}>✨ {L('Lanzar', 'Наложить')}{conMana ? ` (−${espacio} ${L('maná', 'маны')})` : cargas ? ` (−1 ${L('carga', 'заряд')})` : ''}</button>}
        </div>
      )}
      {lanzado && <p className="nota lanzado">✓ {lanzado}</p>}
      {nivel > 0 && espacio > nivel && (mejora
        ? <div className="mejora-nivel">⬆️ <strong>{L(`A nivel ${espacio}`, `На ${espacio} уровне`)}:</strong> {calc ? <strong className="mejora-calc">{calc.texto}</strong> : sube ? L('los dados ya están sumados.', 'кости уже прибавлены.') : null}
            <small>{td(mejora)}</small></div>
        : <p className="nota pequena">{L('Este conjuro no cambia al lanzarlo a más nivel (solo gasta más maná).', 'Это заклинание не меняется на более высоком уровне (тратит только больше маны).')}</p>)}
      {hayTiradas && at === null && dados.length === 0
        ? <p className="nota">{L('Para lanzar con ataque, elige la «Característica de conjuro» de su grupo en la lista.', 'Чтобы атаковать заклинанием, выбери заклинательную характеристику его группы в списке.')}</p>
        : <div className="fila-botones">
            {at !== null && pideAtaque && <button className="btn primario" onClick={() => tirarD20(`${L('Ataque', 'Атака')}: ${nombre}`, conDados(at, dadosAtaqueConjuro(p, info)), avisosTirada(p, 'ataque', null), () => upd((x) => gastarUnUso(x, ['conj:atq'], info)), 'combate')}>🎲 {L('Ataque', 'Атака')} {textoMod(conDados(at, dadosAtaqueConjuro(p, info)))}{proy ? ` (${L('uno por', 'по одной на')} ${proy.nombre.replace(/s$/, '')} · ×${proy.n})` : ''}</button>}
            {cd !== null && pideSalvacion && <span className="cd-chip">{L('El objetivo salva contra CD', 'Цель делает спасбросок, Сл')} <strong>{cd}</strong></span>}
            {dados.map((d, i) => <button key={d} className="btn" onClick={() => { tirar(`${nombre}${nivel > 0 ? ` (${L('nivel', 'ур.')} ${espacio})` : ''} (${d})`, d, 'normal', 'combate', partesDe(i)); upd((x) => gastarUnUso(x, soloCura ? [] : ['conj:dano', ...(pideSalvacion ? ['conj:cd'] : [])], info)); }}>🎲 {i === 0 && nivel > 0 ? `${cura && !pideAtaque && !pideSalvacion ? L('Curación', 'Лечение') : L('Daño', 'Урон')} ${L('a nivel', 'на ур.')} ${espacio}${proy ? (pideAtaque ? ` (${L('por', 'за')} ${proy.nombre.replace(/s$/, '')})` : ` (${proy.n} ${proy.nombre})`) : ''}: ` : ''}{d}</button>)}
            {uno && <button className="btn" onClick={() => tirar(`${nombre}: 1 ${proy!.nombre.replace(/s$/, '')}`, uno, 'normal', 'combate')}>🎲 {L(`1 ${proy!.nombre.replace(/s$/, '')}`, '1 шт.')}: {uno}</button>}
            {proy && <p className="nota pequena">{pideAtaque ? L(`Lanzas ${proy.n} ${proy.nombre}: haz una tirada de ataque por cada uno y tira el daño de los que acierten.`, `${proy.n}: совершай атаку за каждый и бросай урон за попавшие.`) : L(`${proy.n} ${proy.nombre}: tira todos juntos o de uno en uno si van a enemigos distintos.`, `${proy.n}: бросай все сразу или по одному, если цели разные.`)}</p>}
          </div>}
      {mejoraTruco && <p className="nota pequena">{L(`Daño mejorado por tu nivel ${p.nivel} (trucos: ×2 a nivel 5, ×3 a nivel 11, ×4 a nivel 17).`, `Урон усилен за твой ${p.nivel} уровень (заговоры: ×2 на 5, ×3 на 11, ×4 на 17 уровне).`)}</p>}
    </div>
  );
}

/** Nombre del rasgo o dote que da un conjuro automático. */
function origenTexto(id: string) {
  const f = FUENTES.find((x) => x.concesiones.some((c) => c.id === id));
  return f ? `${td(f.rasgo)}${f.dote ? L(' (dote)', ' (черта)') : ''}` : '';
}

/** Ventana para escoger los conjuros que da un rasgo o una dote. */
function ModalElegir({ c, todos, otras, onCambiar, onClose }: { c: Concesion & { fuente: Fuente }; todos: Conjuro[]; otras: (Concesion & { fuente: Fuente })[]; onCambiar: (c: Concesion & { fuente: Fuente }) => void; onClose: () => void }) {
  const { p, upd } = useFicha();
  const e = { ...c.elegir!, cantidad: cantidadEleccion(c.elegir!, p) };
  const [sel, setSel] = useState<string[]>(p.eleccionesConjuros?.[c.id] ?? []);
  const [q, setQ] = useState('');
  const ops = opcionesEleccion(e, todos);
  const vis = ops.filter((o) => !q.trim() || td(o.nombre).toLowerCase().includes(q.trim().toLowerCase()) || o.nombre.toLowerCase().includes(q.trim().toLowerCase()));
  const marcar = (n: string) => setSel((s) => s.includes(n) ? s.filter((x) => x !== n) : e.cantidad === 1 ? [n] : s.length < e.cantidad ? [...s, n] : s);
  const que = e.nivelConjuro === 0 ? L('trucos', 'заговоры') : L('conjuros', 'заклинания');
  return (
    <Modal titulo={`✨ ${td(c.fuente.rasgo)}`} onClose={onClose}
      pie={<button className="btn primario" disabled={sel.length !== Math.min(e.cantidad, ops.length)} onClick={() => { upd((x) => { x.eleccionesConjuros = { ...(x.eleccionesConjuros ?? {}), [c.id]: sel }; }); onClose(); }}>{L('Guardar', 'Сохранить')} ({sel.length}/{e.cantidad})</button>}>
      {otras.length > 1 && (
        <select className="campo" value={c.id} onChange={(ev) => onCambiar(otras.find((o) => o.id === ev.target.value)!)}>
          {otras.map((o) => <option key={o.id} value={o.id}>{td(o.fuente.rasgo)} · {L('nivel', 'уровень')} {o.nivel}</option>)}
        </select>
      )}
      <p className="nota">{L(`Elige ${e.cantidad} ${que}${e.clases ? ` de la lista de ${e.clases.join(' / ')}` : ''}${e.escuelas ? ` de ${e.escuelas.join(' o ')}` : ''}${e.ritual ? ' de nivel 1 que se puedan lanzar como ritual' : ''}. Irán a «adicionales» y no cuentan para el límite de tu clase.`, `Выбери: ${e.cantidad} — ${que}${e.clases ? ` из списка: ${e.clases.join(' / ')}` : ''}${e.escuelas ? ` (школы: ${e.escuelas.join(', ')})` : ''}${e.ritual ? ' 1-го уровня, которые можно накладывать как ритуал' : ''}. Они попадут в «дополнительные» и не считаются в лимит класса.`)}</p>
      {ops.length > 8 && <input className="campo" placeholder={L('Buscar…', 'Поиск…')} value={q} onChange={(ev) => setQ(ev.target.value)} />}
      <ul className="lista-elegir-conjuro">
        {vis.map((o) => {
          const d = todos.find((x) => x.nombre === o.nombre);
          return (
            <li key={o.nombre} className={sel.includes(o.nombre) ? 'sel' : ''}>
              <button type="button" onClick={() => marcar(o.nombre)}>
                <span className="marca">{sel.includes(o.nombre) ? '✓' : ''}</span>
                <span><strong>{td(o.nombre)}</strong><small>{o.nivel ? `${L('Nivel', 'Уровень')} ${o.nivel}` : L('Truco', 'Заговор')}{d ? ` · ${td(d.escuela)}` : ''}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/** Bonus temporales para todos los conjuros (de cualquier clase): ataque y daño con número o dados, CD solo número. */
function BonusConjuros({ ataque, dano, cd, dentro, info }: { ataque: boolean; dano: boolean; cd: boolean; dentro?: boolean; info?: InfoConjuro }) {
  const { p } = useFicha();
  const [abierto, setAbierto] = useState<null | 'conj:atq' | 'conj:dano' | 'conj:cd'>(null);
  const filas = [
    { k: 'conj:atq' as const, t: L('Bonus al ataque', 'Бонус к атаке'), dados: true, ver: ataque },
    { k: 'conj:dano' as const, t: L('Bonus al daño', 'Бонус к урону'), dados: true, ver: dano },
    { k: 'conj:cd' as const, t: L('Bonus a la CD', 'Бонус к Сл'), dados: false, ver: cd },
  ];
  // Fuera de un conjuro: lo que vale para todos, y aparte cuántos tienen «Se aplica a».
  const texto = (q: Personaje, k: string) => {
    const t = manoConj(q, k, info).length ? textoBonos(numConj(q, k, info), dadosConj(q, k, info)) : '';
    const conFiltro = info ? 0 : bonosManoEn(q, k).length - manoConj(q, k).length;
    return [t, conFiltro ? `🎯${conFiltro}` : ''].filter(Boolean).join(' ') || (info ? L('no aplica', 'нет') : '');
  };
  return (
    <div className="bonus-conjuros">
      {filas.filter((f) => f.ver).map(({ k, t }) => {
        const l = bonosManoEn(p, k);
        return (
          <div key={k} className="tirada-arma">
            <span className="tirada-nombre">{t}</span>
            <button type="button" className={`bonus-mano ${l.length ? 'con' : ''} ${claseTemporal(temporalesEn(p, k, info))}`} onClick={() => setAbierto(k)}>{l.length ? texto(p, k) : '＋'}</button>
          </div>
        );
      })}
      {/* Dentro del modal del conjuro: que los clics del bonus no cierren el conjuro. */}
      {abierto && <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><ModalDesglose dados={abierto !== 'conj:cd'} tiposDano={abierto === 'conj:dano' ? L('Del conjuro', 'Как у заклинания') : undefined} donde={abierto} titulo={`${L('Bonus de conjuros', 'Бонусы заклинаний')} · ${filas.find((f) => f.k === abierto)!.t}`} onClose={() => setAbierto(null)}
        textoTotal={(q) => texto(q, abierto)}
        calcular={(q) => ({ lineas: bonosManoEn(q, abierto).map((b) => ({ texto: b.origen, valor: b.valor || 0, id: b.id })), total: numConj(q, abierto, info) })}
        nota={undefined} unUso unUsoPorDefecto={dentro} filtroConjuro /></div>}
      {dentro && <p className="nota pequena">{L('Los bonus de conjuros valen para todos tus conjuros, salvo los que tengan «Se aplica a» (solo cuentan en los conjuros que lo cumplen). Aquí los nuevos vienen marcados para quitarse después de tirar.', 'Бонусы заклинаний действуют на все заклинания, кроме тех, где задано «Действует на». Здесь новые по умолчанию убираются после броска.')}</p>}
    </div>
  );
}

const idxConjuro = (x: Personaje, c: ConjuroPersonaje) => x.conjuros.findIndex((y) => y.nombre === c.nombre && y.nivel === c.nivel && y.origen === c.origen && !!y.adicional === !!c.adicional);
/** Objetos del personaje: los equipados y los que lleva (mochila y cinturón). */
const objetosDe = (p: Personaje) => ({ equipados: Object.values(p.equipo ?? {}).filter(Boolean) as Item[], llevados: [...(p.mochila ?? []), ...(p.cinturon?.items ?? [])] });
/** Si el conjuro depende de un objeto que no está equipado (o que ya no tienes): por qué no se puede usar. */
export function bloqueoObjeto(p: Personaje, c: ConjuroPersonaje): string {
  const o = c.fijo?.objeto;
  if (!o) return '';
  const { equipados, llevados } = objetosDe(p);
  if (equipados.some((i) => i.id === o.id)) return '';
  if (o.modo === 'poseido' && llevados.some((i) => i.id === o.id)) return '';
  return o.modo === 'equipado' && llevados.some((i) => i.id === o.id)
    ? L(`Te lo da «${o.nombre}», pero no lo llevas equipado: equípalo para usarlo.`, `Даёт «${o.nombre}», но предмет не надет: надень, чтобы использовать.`)
    : L(`Te lo da «${o.nombre}», pero ya no lo tienes.`, `Даёт «${o.nombre}», но его у тебя больше нет.`);
}
const RECARGAS: { id: RecargaCargas; es: string; ru: string }[] = [
  { id: 'corto', es: 'descanso corto', ru: 'короткий отдых' }, { id: 'largo', es: 'descanso largo', ru: 'долгий отдых' },
  { id: 'turno', es: 'cada turno', ru: 'каждый ход' }, { id: 'asalto', es: 'cada asalto', ru: 'каждый раунд' }, { id: 'manual', es: 'a mano', ru: 'вручную' },
];
export const textoRecarga = (r: RecargaCargas) => { const x = RECARGAS.find((y) => y.id === r)!; return r === 'manual' ? L('se recarga a mano', 'восстанавливается вручную') : r === 'turno' || r === 'asalto' ? L(`por ${x.es.replace('cada ', '')}`, `за ${x.ru.replace('каждый ', '')}`) : L(`se recarga en ${x.es}`, `восстанавливается: ${x.ru}`); };
function textoFijo(f?: ConjuroFijo): string {
  if (!f) return L('Añadido a mano', 'Добавлено вручную');
  return f.origen === 'raza' ? L('De tu raza', 'От расы')
    : f.origen === 'clase' ? L(`De ${f.clase ?? 'clase'}`, `От класса ${T(RU_CLASES, f.clase ?? '')}`)
    : f.origen === 'objeto' ? `🎒 ${f.objeto?.nombre ?? L('objeto', 'предмет')}${f.objeto?.modo === 'equipado' ? L(' (equipado)', ' (надет)') : ''}`
    : L('Añadido a mano', 'Добавлено вручную');
}

/** Al añadir (o cambiar) un conjuro fijo: de dónde viene, dónde se ve, usos ilimitados o cargas, y el objeto que lo da. */
function ModalFijo({ nombre, inicial, clases, onGuardar, onClose }: { nombre: string; inicial: ConjuroFijo; clases: string[]; onGuardar: (f: ConjuroFijo) => void; onClose: () => void }) {
  const { p } = useFicha();
  const [f, setF] = useState<ConjuroFijo>(inicial);
  const { equipados, llevados } = objetosDe(p);
  const objetos = [...equipados.map((i) => ({ i, eq: true })), ...llevados.map((i) => ({ i, eq: false }))];
  const set = (c: Partial<ConjuroFijo>) => setF((x) => ({ ...x, ...c }));
  const falta = (f.origen === 'objeto' && !f.objeto) || (f.ubicacion === 'otros' && !f.atributo);
  return (
    <Modal titulo={`📌 ${td(nombre)}`} onClose={onClose}
      pie={<><button className="btn" onClick={onClose}>{L('Cancelar', 'Отмена')}</button><button className="btn primario" disabled={falta} onClick={() => onGuardar(f)}>{L('Guardar', 'Сохранить')}</button></>}>
      <p className="nota pequena">{L('Es un conjuro fijo: no cuenta para el límite de tu clase.', 'Постоянное заклинание: не считается в лимит класса.')}</p>
      {f.origen === 'objeto' && <>
        <label className="etiqueta"><span>{L('Objeto que lo da', 'Предмет')}</span>
          <select className="campo" value={f.objeto?.id ?? ''} onChange={(e) => { const o = objetos.find((x) => x.i.id === e.target.value); set({ objeto: o ? { id: o.i.id, nombre: o.i.nombre, modo: f.objeto?.modo ?? 'equipado' } : undefined }); }}>
            <option value="">{L('— Elige un objeto —', '— Выбери предмет —')}</option>
            {objetos.map(({ i, eq }) => <option key={i.id} value={i.id}>{i.nombre}{eq ? L(' (equipado)', ' (надет)') : ''}</option>)}
          </select>
        </label>
        {objetos.length === 0 && <p className="nota pequena">{L('No tienes objetos: añádelo primero al inventario.', 'Нет предметов: сначала добавь его в инвентарь.')}</p>}
        <div className="opciones-radio">
          <label><input type="radio" checked={(f.objeto?.modo ?? 'equipado') === 'equipado'} onChange={() => f.objeto && set({ objeto: { ...f.objeto, modo: 'equipado' } })} /> {L('Mientras lo lleve equipado', 'Пока предмет надет')}</label>
          <label><input type="radio" checked={f.objeto?.modo === 'poseido'} onChange={() => f.objeto && set({ objeto: { ...f.objeto, modo: 'poseido' } })} /> {L('Mientras lo tenga (equipado o en el inventario)', 'Пока предмет у меня (надет или в инвентаре)')}</label>
        </div>
      </>}
      <label className="etiqueta"><span>{L('¿Dónde lo pongo?', 'Куда поместить?')}</span>
        <select className="campo" value={f.ubicacion} onChange={(e) => set({ ubicacion: e.target.value })}>
          {clases.map((k) => <option key={k} value={`clase:${k}`}>{L(`Conjuros de ${k}`, `Заклинания: ${T(RU_CLASES, k)}`)}</option>)}
          <option value="raza">{L('Conjuros raciales', 'Расовые заклинания')}</option>
          <option value="otros">{L('Otros conjuros', 'Другие заклинания')}</option>
        </select>
      </label>
      {f.ubicacion === 'otros' && <label className="etiqueta"><span>{L('¿Qué característica usa?', 'Какую характеристику использует?')}</span>
        <select className="campo" value={f.atributo ?? ''} onChange={(e) => set({ atributo: (e.target.value || undefined) as Atributo | undefined })}>
          <option value="">{L('— Elige —', '— Выбери —')}</option>
          {ATRIBUTOS.map((k) => <option key={k} value={k}>{T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[k])}</option>)}
        </select>
      </label>}
      <label className="etiqueta"><span>{L('Usos', 'Использования')}</span>
        <select className="campo" value={f.cargas ? 'cargas' : 'ilimitado'} onChange={(e) => set({ cargas: e.target.value === 'cargas' ? { max: 1, usadas: 0, recarga: 'largo' } : undefined })}>
          <option value="ilimitado">{L('Ilimitados (conjuro normal)', 'Без ограничений (обычное заклинание)')}</option>
          <option value="cargas">{L('Con cargas', 'С зарядами')}</option>
        </select>
      </label>
      {f.cargas && <div className="fila-2 alineada">
        <label className="etiqueta"><span>{L('Cargas', 'Заряды')}</span><Contador valor={f.cargas.max} min={1} max={99} set={(n) => set({ cargas: { ...f.cargas!, max: n, usadas: Math.min(f.cargas!.usadas, n) } })} /></label>
        <label className="etiqueta"><span>{L('Se recargan', 'Восстанавливаются')}</span>
          <select className="campo" value={f.cargas.recarga} onChange={(e) => set({ cargas: { ...f.cargas!, recarga: e.target.value as RecargaCargas } })}>
            {RECARGAS.filter((r) => (r.id !== 'turno' && r.id !== 'asalto') || r.id === f.cargas!.recarga).map((r) => <option key={r.id} value={r.id}>{r.id === 'manual' ? L('A mano', 'Вручную') : r.id === 'turno' || r.id === 'asalto' ? L(`Usos por ${r.es.replace('cada ', '')}`, `За ${r.ru.replace('каждый ', '')}`) : L(`En ${r.es}`, r.ru)}</option>)}
          </select>
        </label>
      </div>}
      {f.cargas && (f.cargas.recarga === 'corto' || f.cargas.recarga === 'largo') && <p className="nota pequena">{L('Se recargan solas al hacer ese descanso (el largo también recarga las de descanso corto).', 'Восстанавливаются сами на этом отдыхе (долгий восстанавливает и «короткие»).')}</p>}
    </Modal>
  );
}

/** Al quitar u ocultar un conjuro «+»: se eligen las copias (una, varias o todas); las que quedan forman el conjuro resultante. */
function ModalCopias({ nombre, ocultar, idx, editable, donde, origen, onAplicar, onClose }: { nombre: string; ocultar: boolean; idx: number[]; editable: boolean; donde: (c: ConjuroPersonaje) => string; origen: (c: ConjuroPersonaje) => string; onAplicar: (sel: number[]) => void; onClose: () => void }) {
  const { p } = useFicha();
  const [sel, setSel] = useState<number[]>([]);
  const puede = (i: number) => editable || !p.conjuros[i]?.adicional;
  const quedan = idx.length - sel.length;
  const resultado = quedan <= 0 ? L('no te queda ninguno', 'не останется ни одного') : nombreMejorado(td(nombre), quedan - 1);
  return (
    <Modal titulo={ocultar ? L('¿Qué copias ocultas?', 'Какие копии скрыть?') : L('¿Qué copias quitas?', 'Какие копии убрать?')} onClose={onClose}
      pie={<><button className="btn" onClick={onClose}>{L('Cancelar', 'Отмена')}</button>
        <button className={`btn ${ocultar ? 'primario' : 'peligro'}`} disabled={!sel.length} onClick={() => onAplicar(sel)}>{ocultar ? L('Ocultar', 'Скрыть') : L('Quitar', 'Убрать')} ({sel.length})</button></>}>
      <p className="nota">{L(`«${nombreMejorado(td(nombre), idx.length - 1)}» está formado por ${idx.length} conjuros. Marca los que quieres ${ocultar ? 'ocultar' : 'quitar'} (uno, varios o todos).`, `«${nombreMejorado(td(nombre), idx.length - 1)}» состоит из ${idx.length} заклинаний. Отметь, какие ${ocultar ? 'скрыть' : 'убрать'}.`)}</p>
      <p className="nota pequena">💡 {L('Por norma general, los que se mantienen son los fijos (📌 / ✨).', 'Как правило, оставляют постоянные (📌 / ✨).')}</p>
      <ul className="lista-elegir-conjuro">
        {idx.map((i) => { const c = p.conjuros[i]; if (!c) return null; const ok = puede(i); return (
          <li key={i} className={sel.includes(i) ? 'sel' : ''}>
            <button type="button" disabled={!ok} onClick={() => setSel((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])}>
              <span className="marca">{sel.includes(i) ? '✓' : ''}</span>
              <span><strong>{donde(c)}</strong><small>{origen(c)}{!ok ? L(' · fijo: solo en modo editar', ' · постоянное: только в режиме правки') : ''}</small></span>
            </button>
          </li>
        ); })}
      </ul>
      <p className="nota">{L('Resultado', 'Результат')}: <strong>{resultado}</strong></p>
    </Modal>
  );
}

/** Qué listas y apartados están plegados (se recuerda en este dispositivo). */
const CLAVE_PLEGADOS = 'dicetavern.conjurosPlegados';
function usePlegado(id: string, abiertoPorDefecto = true): [boolean, () => void] {
  const leer = () => { try { const l: string[] = JSON.parse(localStorage.getItem(CLAVE_PLEGADOS) || '[]'); return l.includes(id) ? !abiertoPorDefecto : abiertoPorDefecto; } catch { return abiertoPorDefecto; } };
  const [abierto, setAbierto] = useState(leer);
  const alternar = () => {
    const nuevo = !abierto; setAbierto(nuevo);
    try { const l: string[] = JSON.parse(localStorage.getItem(CLAVE_PLEGADOS) || '[]'); const sin = l.filter((x) => x !== id); localStorage.setItem(CLAVE_PLEGADOS, JSON.stringify(nuevo === abiertoPorDefecto ? sin : [...sin, id])); } catch { /* sin almacenamiento */ }
  };
  return [abierto, alternar];
}
/** Una lista de conjuros que se pliega tocando su título. */
function Plegable({ id, titulo, aviso, className = '', children }: { id: string; titulo: string; aviso?: number; className?: string; children: ReactNode }) {
  const [abierto, alternar] = usePlegado(id);
  return (
    <section className={`tarjeta plegable-conjuros ${abierto ? 'abierta' : 'cerrada'} ${className}`}>
      <button type="button" className="cinta cinta-plegable" aria-expanded={abierto} onClick={alternar}>
        <span>{abierto ? '▾' : '▸'} {titulo}</span>{aviso ? <PuntoRojo n={aviso} /> : null}
      </button>
      {abierto && children}
    </section>
  );
}
/** Trucos o Conjuros dentro de una lista, también plegables. */
function SubPlegable({ id, titulo, children }: { id: string; titulo: ReactNode; children: ReactNode }) {
  const [abierto, alternar] = usePlegado(id);
  return (
    <div className={`sub-grupo sub-plegable ${abierto ? 'abierta' : 'cerrada'}`}>
      <button type="button" className="nivel-conjuro titulo-sub-plegable" aria-expanded={abierto} onClick={alternar}><span className="flecha-plegar">{abierto ? '▾' : '▸'}</span>{titulo}</button>
      {abierto && children}
    </div>
  );
}
