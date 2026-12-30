import { createPortal } from 'react-dom';
import { quitarRechazos, rechazos } from '../permisosAtado';
import { chipsEfectosCar } from '../efectosCar';
import { setPersonajeActivo } from '../tiradasPartida';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Atributo, Personaje } from '../types';
import { alCambiar, backend } from '../store';
import { campanaActual, ponerCampana } from '../campana';
import { ajustarMaltrecho } from '../personaje';
import { leerCampana } from '../campanaDatos';
import { useDatos, type Clase, type Conjuro, type Dote, type Razas, type Trasfondo } from '../data';
import { calcularAvisos, manaMaximo, type Avisos } from '../avisos';
import { DadoIcono, PanelDados, PenalD20Ctx, useDados } from '../dice';
import { Asistente, BarraAsistente } from './Asistente';
import { SubidaPasos } from './SubidaPasos';
import { ModalMejoraNivel, mejorasPendientes } from './MejoraNivel';
import { compactarPilas, calcularCA, percepcionPasiva, subirUnNivel, ajustarCinturon, capacidadCinturon, car, conSigno, espaciosUsados, modificador, pgExtra, pgPorDefecto, cambiarPgMax } from '../rules';
import { Etiqueta, Modal, PuntoRojo, SeccionesPlegables } from '../ui';
import { fijarRazas } from '../recursosTexto';
import { GANAS_MULTICLASE, clasesDe, cumpleRequisito, fijarClases, textoClases, textoRequisito } from '../multiclase';
import { TabPersonaje } from './TabPersonaje';
import { TabAtributos } from './TabAtributos';
import { TabHabilidades } from './TabHabilidades';
import { TabCombate } from './TabCombate';
import { TabMagia } from './TabMagia';
import { TabRasgos } from './TabRasgos';
import { TabInventario } from './TabInventario';
import { TabNotas } from './TabNotas';
import { TabBiblioteca } from './TabBiblioteca';
import { TabMonturas } from './TabMonturas';
import { TabMaster } from './TabMaster';
import { ChipsEstados, muereAhora } from '../estados';
import { L, T, RU_ATRIBUTOS, RU_CLASES, RU_RAZAS, } from '../i18n';
import { eleccionesPendientes, sincronizarConjuros } from '../conjurosRasgos';
import { firmaObjeto, guardarEnBiblioteca, objetosPropios } from '../bibliotecaObjetos';
import { extraMaximo } from '../bonosObjetos';
import { partidaDe } from '../alijos';
import { sincronizarConjurosObjetos } from '../conjurosObjetos';

interface FichaCtx {
  p: Personaje;
  upd: (f: (p: Personaje) => void) => void;
  clases: Clase[] | null;
  razas: Razas | null;
  trasfondos: Trasfondo[] | null;
  dotes: Dote[] | null;
  avisos: Avisos;
  /** Datos de creación bloqueados (personaje en partida). */
  bloqueado: boolean;
  /** El máster tiene abierta la hoja de otro jugador. */
  ajeno?: boolean;
}
const Ctx = createContext<FichaCtx | null>(null);
export const useFicha = () => useContext(Ctx)!;

/** Envuelve campos que no se pueden cambiar durante la partida (raza, clase, características…). si=false lo deja libre. */
export function Bloq({ children, si = true }: { children: React.ReactNode; si?: boolean }) {
  const { bloqueado } = useFicha();
  return <fieldset className="bloq" disabled={bloqueado && si} title={bloqueado && si ? L('Bloqueado durante la partida (lápiz en la lista de personajes para editar)', 'Заблокировано во время игры (карандаш в списке персонажей — чтобы править)') : undefined}>{children}</fieldset>;
}

const TABS_MASTER = [
  { id: 'master', nombre: () => L('Vida y estados', 'Хиты и состояния'), C: TabMaster, aviso: () => 0 },
  { id: 'inventario', nombre: () => L('Inventario', 'Инвентарь'), C: TabInventario, aviso: () => 0 },
] as const;

const TABS = [
  { id: 'personaje', nombre: () => L('Personaje', 'Персонаж'), C: TabPersonaje, aviso: (a: Avisos) => a.total.general },
  { id: 'rasgos', nombre: () => L('Rasgos y dotes', 'Особенности и черты'), C: TabRasgos, aviso: (a: Avisos) => a.total.rasgos },
  { id: 'atributos', nombre: () => L('Atributos', 'Характеристики'), C: TabAtributos, aviso: () => 0 },
  { id: 'habilidades', nombre: () => L('Habilidades', 'Навыки'), C: TabHabilidades, aviso: (a: Avisos) => a.total.habilidades },
  { id: 'inventario', nombre: () => L('Inventario', 'Инвентарь'), C: TabInventario, aviso: () => 0 },
  { id: 'magia', nombre: () => L('Conjuros', 'Заклинания'), C: TabMagia, aviso: (a: Avisos) => a.total.magia },
  { id: 'combate', nombre: () => L('Combate', 'Бой'), C: TabCombate, aviso: () => 0 },
  { id: 'monturas', nombre: () => L('Monturas', 'Скакуны'), C: TabMonturas, aviso: () => 0 },
  { id: 'notas', nombre: () => L('Notas', 'Заметки'), C: TabNotas, aviso: () => 0 },
  { id: 'biblioteca', nombre: () => L('Biblioteca', 'Библиотека'), C: TabBiblioteca, aviso: () => 0 },
] as const;

/** volverTexto: texto del botón de volver; ajeno: el máster abre la hoja de otro jugador (no se puede borrar). */
export function Ficha({ id, onVolver, volverTexto, ajeno, soloPestanas, destinoPestanas }: { id: string; onVolver: () => void; volverTexto?: string; ajeno?: boolean; /** En la ventana del combate: sin cabecera (nombre, cerrar…), solo las pestañas. */ soloPestanas?: boolean; /** Dónde poner las pestañas (parte fija de la ventana). */ destinoPestanas?: HTMLElement | null }) {
  const [p, setP] = useState<Personaje | null>(null);
  const [error, setError] = useState('');
  const [estado, setEstado] = useState<'guardado' | 'pendiente' | 'guardando' | 'error'>('guardado');
  const [tab, setTab] = useState<string>(() => { try { return localStorage.getItem('dicetavern.tab') || 'personaje'; } catch { return 'personaje'; } });
  const [dados, setDados] = useState(false);
  const clases = useDatos<Clase[]>('clases');
  fijarClases(clases);
  const razas = useDatos<Razas>('razas');
  fijarRazas(razas);
  const trasfondos = useDatos<Trasfondo[]>('trasfondos');
  const dotes = useDatos<Dote[]>('dotes');
  const timer = useRef<number>();
  const ultimo = useRef<Personaje | null>(null);
  /** Cuenta las ediciones locales, para descartar recargas que empezaron antes de una edición. */
  const cambios = useRef(0);
  // Las tiradas de mi propia hoja se apuntan en el historial de mis partidas.
  useEffect(() => { if (ajeno) return; setPersonajeActivo(id); return () => setPersonajeActivo(null); }, [id, ajeno]);

  useEffect(() => { backend.cargar(id).then((x) => x ? setP(x) : setError(L('No se encontró el personaje.', 'Персонаж не найден.'))).catch((e) => setError(e.message)); }, [id]);
  // En partida, el máster (o el jugador) puede cambiar la hoja desde otro dispositivo: se recarga si no hay cambios pendientes.
  const estadoRef = useRef(estado); estadoRef.current = estado;
  useEffect(() => {
    if (backend.modo !== 'nube') return;
    const mirar = async () => {
      if (document.visibilityState !== 'visible' || estadoRef.current !== 'guardado' || ultimo.current) return;
      const gen = cambios.current;
      try {
        const x = await backend.cargar(id);
        // Si se ha tocado algo mientras llegaba la respuesta, esa copia ya es vieja.
        if (x && gen === cambios.current && !ultimo.current && estadoRef.current === 'guardado') setP((prev) => (prev && x.actualizado !== prev.actualizado ? x : prev));
      } catch { /* sin red: se intentará luego */ }
    };
    const t = setInterval(mirar, 4000);
    document.addEventListener('visibilitychange', mirar);
    const fuera = alCambiar('ficha', [{ tabla: 'personajes', filtro: `id=eq.${id}` }], mirar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', mirar); fuera(); };
  }, [id]);
  // Campaña (v1.5): descanso en marcha, clima e inactivos. La hoja propia la busca y la escucha; la del máster (ajena) la pone la partida.
  useEffect(() => {
    if (ajeno || backend.modo !== 'nube') return;
    const previa = campanaActual();
    let vivo = true, fuera = () => {};
    partidaDe(id).then((partida) => {
      if (!vivo || !partida) return;
      const leer = () => leerCampana(partida).then((c) => { if (vivo) ponerCampana(partida, c); }).catch(() => {});
      leer();
      fuera = alCambiar('campana', [{ tabla: 'partidas', filtro: `id=eq.${partida}` }], leer);
    });
    return () => { vivo = false; fuera(); ponerCampana(previa.partida, previa.c); };
  }, [id, ajeno]);
  useEffect(() => { try { localStorage.setItem('dicetavern.tab', tab); } catch { /* sin almacenamiento */ } }, [tab]);

  const guardar = useCallback(async () => {
    if (!ultimo.current) return;
    setEstado('guardando');
    const enviado = ultimo.current;
    try { await (ajeno ? backend.guardarMaster(enviado) : backend.guardar(enviado)); if (ultimo.current === enviado) { ultimo.current = null; setEstado('guardado'); } } catch { setEstado('error'); }
  }, [ajeno]);

  const upd = useCallback((f: (p: Personaje) => void) => {
    cambios.current++;
    setP((prev) => {
      if (!prev) return prev;
      const n = structuredClone(prev);
      f(n);
      // Los montones iguales que quedan sueltos (p. ej. una bolsa que se vacía) se juntan en packs.
      if (Array.isArray(n.mochila)) n.mochila = compactarPilas(n.mochila);
      ajustarMaltrecho(n);
      n.actualizado = new Date().toISOString();
      ultimo.current = n;
      return n;
    });
    setEstado('pendiente');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(guardar, 700);
  }, [guardar]);

  useEffect(() => {
    const f = () => { if (ultimo.current) (ajeno ? backend.guardarMaster(ultimo.current) : backend.guardar(ultimo.current)); };
    window.addEventListener('pagehide', f);
    return () => { window.removeEventListener('pagehide', f); clearTimeout(timer.current); f(); };
  }, []);

  const avisos = useMemo(() => {
    if (!p) return null;
    const a = calcularAvisos(p, clases, razas, trasfondos);
    // Conjuros de raza o dote que faltan por elegir.
    const pend = eleccionesPendientes(p, razas).length;
    return pend ? { ...a, conjurosElegir: pend, total: { ...a.total, magia: a.total.magia + pend } } : a;
  }, [p, clases, razas, trasfondos]);

  // Agotamiento: −2 por nivel a todas las tiradas de d20, aplicado solo (Катя, 18-dic).
  const agot = Math.min(6, p?.agotamiento ?? 0);
  const penal = useMemo(() => ({ n: agot * 2, motivo: L(`Agotamiento ${agot}: ya se resta −${agot * 2} a la tirada.`, `Истощение ${agot}: −${agot * 2} уже учтено.`) }), [agot]);
  if (error) return <div className="contenido"><p className="error">{error}</p><button className="btn" onClick={onVolver}>{L('Volver', 'Назад')}</button></div>;
  if (!p || !avisos) return <div className="cargando">{L('Abriendo el cuaderno…', 'Открываю тетрадь…')}</div>;
  const tabs = ajeno ? TABS_MASTER : TABS;
  const Tab = tabs.find((t) => t.id === tab) ?? tabs[0];
  const bloqueado = !ajeno && !!p.bloqueado;
  const enSubida = !ajeno && !!p.subida && p.asistente === undefined;
  const enAsistente = (!ajeno && p.asistente !== undefined) || enSubida;

  const navPestanas = <nav className="pestanas">
          {tabs.map((t) => {
            const n = t.aviso(avisos);
            return <button key={t.id} className={Tab.id === t.id ? 'activa' : ''} onClick={() => setTab(t.id)}>{t.nombre()}{n > 0 && <PuntoRojo n={n} />}</button>;
          })}
</nav>;
  return (
    <Ctx.Provider value={{ p, upd, clases, razas, trasfondos, dotes, avisos, bloqueado, ajeno }}>
    <PenalD20Ctx.Provider value={penal}>
      <div className="pantalla-ficha">
        <div className="cabecera-fija">
        {!soloPestanas && <header className="barra">
          <button className="btn enlace volver" onClick={onVolver}>‹ {volverTexto ?? L('Personajes', 'Персонажи')}</button>
          <div className="titulo-ficha">
            <strong>{p.nombre || L('Sin nombre', 'Без имени')}</strong>
            <span>{[T(RU_RAZAS, p.raza), p.clase && textoClases(p)].filter(Boolean).join(' · ')}</span>
          </div>
          {ajeno && <span className="sello-master">👑</span>}
          <span className={`estado-guardado ${estado}`}>{estado === 'guardado' ? L('✓ Guardado', '✓ Сохранено') : estado === 'error' ? L('⚠ Sin guardar', '⚠ Не сохранено') : '…'}</span>
          <span className="indicadores-cab">
              <span className={p.pg.actual <= 0 ? 'cero' : ''}>❤️ {p.pg.actual}/{p.pg.max}{p.pg.temp ? ` +${p.pg.temp}` : ''}</span>
              {p.pm.max > 0 && <span className="mana">🔷 {p.pm.actual}/{p.pm.max}</span>}
              <span className="ca-cab" title={L('Clase de armadura', 'Класс доспеха')}>🛡 CA {calcularCA(p).total}</span>
              <span className="pasiva-cab" title={L('Percepción pasiva', 'Пассивная внимательность')}>👁 P. pasiva {percepcionPasiva(p)}</span>
          </span>
        </header>}
        {!soloPestanas && (p.estados?.length > 0 || p.agotamiento > 0 || (p.efectosCar?.length ?? 0) > 0) && (
          <div className="franja-estados">
            <ChipsEstados estados={p.estados} agotamiento={p.agotamiento} detalles={p.estadosDetalle} quien={p.nombre} modCon={modificador(car(p, 'CON'))} temp={{ valor: p.pg.temp ?? 0, set: (n) => upd((x) => { x.pg.temp = n; }) }} set={(e, a, d) => upd((x) => { if (muereAhora(x.estados ?? [], e)) { x.pg.actual = 0; x.pg.temp = 0; } x.estados = e; x.agotamiento = a; x.estadosDetalle = d; })} />
            {chipsEfectosCar(p)}
          </div>
        )}
        {enAsistente && !enSubida && <BarraAsistente />}
        {!enAsistente && !destinoPestanas && navPestanas}
        </div>
        {!enAsistente && destinoPestanas && createPortal(navPestanas, destinoPestanas)}
        <main className="contenido">{enSubida ? <SubidaPasos /> : enAsistente ? <Asistente /> : Tab.id === 'inventario' ? <SeccionesPlegables.Provider value="dicetavern.inventarioPlegado"><Tab.C /></SeccionesPlegables.Provider> : <Tab.C />}</main>
        {!enAsistente && <button className="fab" onClick={() => setDados(true)} aria-label={L('Dados', 'Кубики')}><DadoIcono caras={20} size={40} /></button>}
        <SubidaNivel />
        <SincronizarMana />
        <SincronizarPG />
        {!ajeno && !bloqueado && !enAsistente && <AvisoMejora />}
        {!ajeno && <SincronizarConjuros />}
        {!ajeno && <SincronizarConjurosObjetos />}
        {!ajeno && <SincronizarCinturon />}
        {!ajeno && <SincronizarBiblioteca />}
        {dados && <Modal titulo={L('Dados', 'Кубики')} onClose={() => setDados(false)}><PanelDados /></Modal>}
        {!ajeno && <AvisoMuerto />}
        {!ajeno && <AvisoRechazos />}
      </div>
    </PenalD20Ctx.Provider>
    </Ctx.Provider>
  );
}

/** Al subir de nivel hay que tirar el dado de golpe de la clase: lo que salga + CON se suma a los PG máximos. */
function SubidaNivel() {
  const { p, upd, clases } = useFicha();
  const { tirar } = useDados();
  const [clase, setClase] = useState(p.clase);
  const dado = clases?.find((c) => c.nombre === clase)?.atributos.dadoGolpe ?? '';
  // Mientras se elige lo del nivel anterior (subida paso a paso), el siguiente nivel espera.
  if (!p.subidasPendientes || !p.clase || p.subida) return null;
  const con = modificador(car(p, 'CON'));
  const nivelDe = p.nivel + 1;
  const mias = clasesDe(p).map((c) => c.clase);
  const nueva = !mias.includes(clase);
  const valor = (a: Atributo) => car(p, a);
  const sinRequisito = nueva && (!cumpleRequisito(clase, valor) || !cumpleRequisito(p.clase, valor));
  return (
    <div className="modal-fondo">
      <div className="modal elegir-modo">
        <h3>{L(`¡Subes a nivel ${nivelDe}!`, `Новый уровень: ${nivelDe}!`)}</h3>
        <Etiqueta texto={L('¿En qué clase subes este nivel?', 'В какой класс идёт этот уровень?')}>
          <select className="campo" value={clase} onChange={(e) => setClase(e.target.value)}>
            {clasesDe(p).map((c) => <option key={c.clase} value={c.clase}>{T(RU_CLASES, c.clase)} {`${c.nivel} → ${c.nivel + 1}`}</option>)}
            <optgroup label={L('Nueva clase (multiclase)', 'Новый класс (мультикласс)')}>
              {(clases ?? []).filter((c) => !mias.includes(c.nombre)).map((c) => <option key={c.nombre} value={c.nombre}>{T(RU_CLASES, c.nombre)} 1</option>)}
            </optgroup>
          </select>
        </Etiqueta>
        {nueva && <p className="nota">{L(`Multiclase: ganas ${(GANAS_MULTICLASE[clase]?.[0] ?? '').toLowerCase()} Requisito: ${textoRequisito(p.clase)} (${p.clase}) y ${textoRequisito(clase)} (${clase}).`, `Мультикласс: получаешь ${(GANAS_MULTICLASE[clase]?.[1] ?? '').toLowerCase()} Требование: ${textoRequisito(p.clase)} (${T(RU_CLASES, p.clase)}) и ${textoRequisito(clase)} (${T(RU_CLASES, clase)}).`)}</p>}
        {sinRequisito && <p className="error">⚠ {L('No llegas a 13 en la característica que pide. Pregunta a tu máster.', 'Не хватает 13 в нужной характеристике. Уточни у мастера.')}</p>}
        <p>{L(`Tira tu dado de golpe de ${clase}:`, `Брось кость хитов класса ${T(RU_CLASES, clase)}:`)} <strong>1{dado} +1 {conSigno(con)} {T(RU_ATRIBUTOS, 'CON')}</strong>. {L('El total se suma a tus PG máximos y actuales.', 'Сумма прибавится к максимуму и текущим хитам.')}</p>
        {p.subidasPendientes > 1 && <p className="nota">{L(`Subes de nivel en nivel: después de elegir lo de este nivel, te quedarán ${p.subidasPendientes - 1} más.`, `Уровни повышаются по одному: после выбора на этом уровне останется ещё ${p.subidasPendientes - 1}.`)}</p>}
        <div className="fila-botones">
          <button className="btn primario" onClick={() => {
            const t = tirar(L(`PG al subir a nivel ${nivelDe}`, `Хиты за уровень ${nivelDe}`), `1${dado}+1${conSigno(con)}`);
            if (!t) return;
            const gana = Math.max(1, t.total); // ya incluye +1 y CON
            upd((x) => {
              // Para la subida paso a paso: niveles de cada clase antes de esta tanda de subidas.
              // Subida paso a paso: niveles de cada clase antes de este nivel; luego se elige todo lo de este nivel.
              x.subida = { i: 0, antes: Object.fromEntries(clasesDe(x).map((c) => [c.clase, c.nivel])) };
              x.pgSubidas = { ...(x.pgSubidas ?? {}), [x.nivel + 1]: gana };
              x.pg.max += gana; x.pg.actual += gana; subirUnNivel(x, clase);
            });
            setClase(p.clase);
          }} disabled={!dado}>🎲 {L('Tirar', 'Бросить')} 1{dado}</button>
        </div>
      </div>
    </div>
  );
}

/** El maná máximo sale de la clase y el nivel: si cambia, se ajusta solo (y lo ganado se suma al actual). */
function SincronizarMana() {
  const { p, upd, clases } = useFicha();
  // El maná máximo de la clase + lo que den los objetos equipados (número o % de ese máximo base).
  const base = clases ? manaMaximo(p, clases) : p.pm.max;
  const max = clases ? Math.max(0, base + extraMaximo(p, 'pmMax', base).reduce((s, x) => s + x.valor, 0)) : p.pm.max;
  useEffect(() => {
    if (!clases || max === p.pm.max) return;
    upd((x) => { const d = max - x.pm.max; x.pm.max = max; x.pm.actual = Math.max(0, Math.min(max, x.pm.actual + Math.max(0, d))); });
  }, [max, p.pm.max, clases, upd]);
  return null;
}

/** Al llegar a un nivel con «Mejora de característica» se pregunta: ¿características o dote? */
function AvisoMejora() {
  const { p, clases, trasfondos } = useFicha();
  const n = clases ? mejorasPendientes(p, clases, trasfondos) : 0;
  const [cerrado, setCerrado] = useState(-1);
  // Se vuelve a preguntar si aparece otra pendiente (otro nivel); «más tarde» la deja en Rasgos → Dotes.
  if (!n || p.subidasPendientes || p.subida || cerrado >= n) return null;
  return <ModalMejoraNivel key={n} onClose={() => {}} onMasTarde={() => setCerrado(n)} />;
}

/** PG extra de dotes y rasgos (Duro, Don de la fortaleza, Resistencia dracónica): se suma o se quita solo la diferencia. */
function SincronizarPG() {
  const { p, upd, clases } = useFicha();
  const extra = pgExtra(p).reduce((s, x) => s + x.valor, 0);
  const dado = clases?.find((c) => c.nombre === p.clase)?.atributos.dadoGolpe ?? '';
  const base = dado ? pgPorDefecto(p, dado) : 0;
  const nivel1 = p.nivel === 1 && !p.subidasPendientes && !p.multiclase?.length;
  useEffect(() => {
    if (!p.clase) return;
    const def = base + extra;
    const cambiaExtra = extra !== (p.pgExtra ?? 0);
    // A nivel 1 los PG máximos siguen al valor por defecto (dado + CON + 1 + dotes) mientras no se hayan corregido a mano.
    const sigue = nivel1 && base > 0 && p.pgDefNivel1 !== def && (p.pgDefNivel1 === undefined || p.pg.max === p.pgDefNivel1);
    if (!cambiaExtra && !sigue) return;
    upd((x) => {
      const d = extra - (x.pgExtra ?? 0);
      x.pgExtra = extra;
      if (sigue) { cambiarPgMax(x, def); x.pgDefNivel1 = def; return; }
      cambiarPgMax(x, Math.max(1, x.pg.max + d));
      if (x.pgDefNivel1 !== undefined) x.pgDefNivel1 += d;
    });
  }, [extra, base, nivel1, p.pgExtra, p.pgDefNivel1, p.pg.max, p.clase, upd]);
  return null;
}

/** Los objetos creados o editados por los jugadores se guardan solos (unos segundos después) en la biblioteca de la partida. */
/**
 * Los objetos creados (o cambiados) mientras el personaje está en una partida van solos a la biblioteca de esa partida.
 * Los que ya traía de fuera no: esos se los pregunta al máster (RevisarObjetos en la pantalla de la partida).
 */
function SincronizarBiblioteca() {
  const { p } = useFicha();
  const [partida, setPartida] = useState<string | null>(null);
  useEffect(() => { let vivo = true; partidaDe(p.id).then((x) => vivo && setPartida(x)); return () => { vivo = false; }; }, [p.id]);
  // Lo que ya había al abrir la hoja en la partida no se sube solo.
  const base = useRef<Set<string> | null>(null);
  if (partida && !base.current) base.current = new Set(objetosPropios(p).map(firmaObjeto));
  const nuevos = partida && base.current ? objetosPropios(p).filter((it) => !base.current!.has(firmaObjeto(it))) : [];
  const firma = JSON.stringify(nuevos.map(firmaObjeto));
  const hecho = useRef('');
  useEffect(() => {
    if (!partida || !nuevos.length || hecho.current === firma) return;
    const t = setTimeout(() => { guardarEnBiblioteca(partida, nuevos).then(() => { hecho.current = firma; }).catch(() => {}); }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partida, firma]);
  return null;
}

/** Si el cinturón equipado ya no da para lo que hay en él, lo que sobra va a la mochila o, si no cabe, al suelo. */
function SincronizarCinturon() {
  const { p, upd } = useFicha();
  const cap = capacidadCinturon(p);
  const usados = espaciosUsados(p.cinturon.items);
  useEffect(() => {
    if (usados <= cap) return;
    const r = ajustarCinturon(structuredClone(p));
    upd((x) => { ajustarCinturon(x); });
    if (r) setTimeout(() => alert([
      L('Tu cinturón ya no tiene sitio para todo.', 'На поясе больше нет места для всего.'),
      r.mochila.length ? L(`A la mochila: ${r.mochila.join(', ')}.`, `В рюкзак: ${r.mochila.join(', ')}.`) : '',
      r.suelo.length ? L(`Al suelo (no cabía en la mochila): ${r.suelo.join(', ')}.`, `На пол (не влезло в рюкзак): ${r.suelo.join(', ')}.`) : '',
    ].filter(Boolean).join('\n')), 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cap, usados]);
  return null;
}

/** Conjuros que conceden los objetos (mejora «Concede un conjuro»). */
function SincronizarConjurosObjetos() {
  const { p, upd } = useFicha();
  const firma = JSON.stringify([...Object.values(p.equipo ?? {}), ...p.mochila, ...p.cinturon.items].filter((it) => it?.bonos?.some((b) => b.donde === 'conjuro')).map((it) => [it!.id, it!.nombre, it!.bonos]));
  useEffect(() => {
    if (sincronizarConjurosObjetos(structuredClone(p))) upd((x) => { sincronizarConjurosObjetos(x); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, p.conjuros.length]);
  return null;
}

/** Añade (o quita) solos los conjuros que dan los rasgos de raza y las dotes. */
function SincronizarConjuros() {
  const { p, upd, razas } = useFicha();
  const todos = useDatos<Conjuro[]>('spells');
  useEffect(() => {
    if (!razas || !todos) return;
    const prueba = structuredClone(p);
    if (sincronizarConjuros(prueba, razas, todos)) upd((x) => { sincronizarConjuros(x, razas, todos); });
  }, [p, razas, todos, upd]);
  return null;
}

/** Lo que el máster no ha permitido atar (Катя 29-dic): sale una ventana y, al cerrarla, se borra. */
function AvisoRechazos() {
  const { p, upd } = useFicha();
  const l = rechazos(p);
  if (!l.length) return null;
  const cerrar = () => upd((x) => quitarRechazos(x));
  return <Modal titulo={`🚫 ${L('Cambio no permitido', 'Изменение не разрешено')}`} onClose={cerrar} pie={<button className="btn primario" onClick={cerrar}>{L('Vale', 'Ок')}</button>}>
    <p>{L('El máster no lo permite actualmente:', 'Мастер сейчас не разрешает:')}</p>
    <ul>{l.map((t, i) => <li key={i}>{t}</li>)}</ul>
  </Modal>;
}

/** Ventana flotante «Estás muerto» cuando el personaje pasa a Muerto (p. ej. agotamiento 6). Sale una vez cada vez que muere. */
function AvisoMuerto() {
  const { p } = useFicha();
  const muerto = (p.estados ?? []).includes('muerto');
  const clave = `dicetavern.avisoMuerto.${p.id}`;
  const [visto, setVisto] = useState(() => { try { return localStorage.getItem(clave) === '1'; } catch { return false; } });
  useEffect(() => { if (!muerto) { setVisto(false); try { localStorage.removeItem(clave); } catch { /* */ } } }, [muerto, clave]);
  if (!muerto || visto) return null;
  const cerrar = () => { setVisto(true); try { localStorage.setItem(clave, '1'); } catch { /* */ } };
  return <Modal titulo={`💀 ${L('Estás muerto', 'Ты мёртв')}`} onClose={cerrar} pie={<button className="btn primario" onClick={cerrar}>{L('Vale', 'Ок')}</button>}>
    <p>{(p.agotamiento ?? 0) >= 6 ? L('Has llegado a 6 niveles de agotamiento: tu personaje muere.', 'Истощение 6: персонаж умирает.') : L('Tu personaje ha muerto.', 'Твой персонаж умер.')}</p>
  </Modal>;
}
