import { activosDe } from './PanelDescansos';
import { AvisosAtado } from './AvisosAtado';
import { nombreBotin, useBotin } from '../botin';
import { datosObjeto } from '../carga';
import { td } from '../datosRu';
import { useEffect, useState } from 'react';
import { alCambiar, backend, type Resumen, type Usuario } from '../store';
import { cambiarObjetosJugador, cargarPartida, crearPartida, elegirPersonaje, fijarPjsMaster, enlaceInvitacion, quitarMiembro, unirse, type Miembro, type Partida } from '../partidas';
import { L, RU_CLASES, RU_RAZAS, T, trClases } from '../i18n';
import { ListaDatos, Modal, TextoLargo } from '../ui';
import { Ficha } from './Ficha';
import { ChipsEstados } from '../estados';
import { PanelCombate } from './Combate';
import { AvisosDM } from './AvisosDM';
import { PanelDescansos } from './PanelDescansos';
import { cambiarCampana } from '../campanaDatos';
import { ponerCampana } from '../campana';
import { PanelSuelo } from './SueloMaster';
import { PanelBotin, PanelBotines } from './BotinMaster';
import { Conocimientos } from './Conocimientos';
import { BibliotecaCampana } from './BibliotecaCampana';
import { bibliotecaDe, clave, firmaObjeto, guardarEnBiblioteca, marcarRevisado, renombrarEnBiblioteca, revisados, visiblesBiblioteca } from '../bibliotecaObjetos';
import { CATEGORIAS_ITEM, type Item } from '../types';
import { textoBonos } from './TabInventario';

/** true en pantallas anchas (portátil del máster): la hoja se abre al lado de la lista de jugadores. */
function useAncho(min = 1000) {
  const q = `(min-width: ${min}px)`;
  const [a, setA] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setA(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return a;
}

/** Con combate (alguien tiene iniciativa), los jugadores se ordenan por iniciativa. */
const ordenar = (ms: Miembro[]): Miembro[] => [...ms].sort((a, b) => (b.pj?.iniciativaActual ?? -1000) - (a.pj?.iniciativaActual ?? -1000));
const linea = (pj: NonNullable<Miembro['pj']>) => [T(RU_RAZAS, pj.raza), pj.clase && `${trClases(pj.clase)} ${pj.nivel}`].filter(Boolean).join(' · ');

/** Pantalla de una partida: código para invitar, jugadores y sus personajes. */
export function PantallaPartida({ id, usuario, onVolver, onAbrirFicha }: { id: string; usuario: Usuario; onVolver: () => void; onAbrirFicha: (pj: string) => void }) {
  const [d, setD] = useState<{ partida: Partida; miembros: Miembro[] } | null>(null);
  const [error, setError] = useState('');
  const [mios, setMios] = useState<Resumen[]>([]);
  const [copiado, setCopiado] = useState(false);
  const ancho = useAncho();
  const [sel, setSel] = useState<string | null>(null);
  // La pestaña elegida (Jugadores / Combate) se recuerda al recargar la página.
  const claveVista = `dicetavern.vista.${id}`;
  type Vista = 'jugadores' | 'combate' | 'suelo' | 'conocimientos' | 'biblioteca';
  const [vista, setVistaE] = useState<Vista>(() => { try { const v = localStorage.getItem(claveVista); return v === 'combate' || v === 'suelo' || v === 'conocimientos' || v === 'biblioteca' ? v : 'jugadores'; } catch { return 'jugadores'; } });
  const setVista = (v: Vista) => { setVistaE(v); try { localStorage.setItem(claveVista, v); } catch { /* sin almacenamiento */ } };
  const recargar = () => cargarPartida(id).then((x) => { setD(x); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { recargar(); backend.listar().then(setMios).catch(() => {}); }, [id]);
  // Los cambios de los demás (PG, nivel…) se ven al volver a la pantalla o cada 20 s.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') recargar(); }, 4000);
    const v = () => { if (document.visibilityState === 'visible') recargar(); };
    document.addEventListener('visibilitychange', v);
    // Además, al instante cuando cambia algo de la partida o de un personaje (Realtime).
    const fuera = alCambiar('partida', [{ tabla: 'partidas', filtro: `id=eq.${id}` }, { tabla: 'miembros', filtro: `partida=eq.${id}` }, { tabla: 'personajes' }], v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); fuera(); };
  }, [id]);

  // La campaña (descanso, clima, inactivos) la ven también las hojas que se abren desde aquí.
  const campana = d?.partida.combate?.campana;
  useEffect(() => { ponerCampana(id, campana); }, [id, campana]);
  useEffect(() => () => ponerCampana(undefined, undefined), [id]);

  if (error && !d) return <div className="contenido"><p className="error">{error}</p><button className="btn" onClick={onVolver}>‹ {L('Volver', 'Назад')}</button></div>;
  if (!d) return <div className="cargando">{L('Abriendo la partida…', 'Открываем партию…')}</div>;
  const { partida, miembros } = d;
  const soyMaster = partida.master === usuario.id;
  const yo = miembros.find((m) => m.usuario === usuario.id);
  const enlace = enlaceInvitacion(partida.codigo);

  const invitar = async () => {
    const texto = L(`Únete a mi partida «${partida.nombre}» en Dice Tavern. Código: ${partida.codigo}`, `Присоединяйся к моей партии «${partida.nombre}» в Dice Tavern. Код: ${partida.codigo}`);
    try {
      if (navigator.share) { await navigator.share({ title: 'Dice Tavern', text: texto, url: enlace }); return; }
    } catch { /* cancelado: probamos a copiar */ }
    try { await navigator.clipboard.writeText(`${texto}\n${enlace}`); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }
    catch { prompt(L('Copia este enlace:', 'Скопируй ссылку:'), enlace); }
  };
  const accion = async (f: () => Promise<unknown>) => { try { await f(); await recargar(); } catch (e) { alert((e as Error).message); } };
  const expulsar = (m: Miembro) => { if (confirm(L(`¿Expulsar a @${m.alias} de la partida?`, `Исключить @${m.alias} из партии?`))) accion(() => quitarMiembro(partida.id, m.usuario)); };
  const tarjetaInvitacion = (
    <section className="tarjeta invitacion">
      <span className="etq-pequena">{L('Código de invitación', 'Код приглашения')}</span>
      <div className="codigo-partida">{partida.codigo}</div>
      <button className="btn primario" onClick={invitar}>{copiado ? L('✓ Copiado', '✓ Скопировано') : L('Invitar amigos', 'Пригласить друзей')}</button>
      <p className="nota">{L('Tus amigos abren el enlace o escriben el código en «Unirse a una partida».', 'Друзья открывают ссылку или вводят код в «Войти в партию».')}</p>
    </section>
  );

  // Máster: a la izquierda los jugadores (como antes), a la derecha los combates con el historial de tiradas debajo.
  const inactivos = partida.combate?.campana?.inactivos ?? [];
  const avisosDM = soyMaster && <><AvisosDM miembros={miembros} onCambio={recargar} /><AvisosAtado partida={partida.id} revisado={partida.combate?.campana?.atadoRevisado ?? {}} miembros={activosDe(miembros, partida.combate?.campana ?? {})} onCambio={recargar} /></>;
  const zonaCombate = soyMaster && <PanelCombate partida={partida} miembros={miembros} onRecargar={recargar} usuarioId={usuario.id} />;
  const zonaSuelo = soyMaster && <><PanelSuelo partida={partida} miembros={miembros} /><PanelBotines partida={partida} miembros={miembros} /><PanelBotines partida={partida} miembros={miembros} taberna /></>;
  const zonaConocimientos = soyMaster && <Conocimientos />;
  const zonaBiblioteca = soyMaster && <BibliotecaCampana partida={partida} miembros={miembros} />;
  const verCombateMovil = soyMaster && !ancho && vista !== 'jugadores';
  // En el ordenador la izquierda siempre son los jugadores: a la derecha se elige Combate o Suelo.
  const vistaDerecha = vista === 'suelo' || vista === 'conocimientos' || vista === 'biblioteca' ? vista : 'combate';
  const zonaDe = (v: string) => (v === 'suelo' ? zonaSuelo : v === 'conocimientos' ? zonaConocimientos : v === 'biblioteca' ? zonaBiblioteca : zonaCombate);

  return (
    <div className={`pantalla-lista ${ancho ? 'partida-escritorio' : ''} ${verCombateMovil && vista === 'combate' ? 'combate-fijo-movil' : ''}`}>
      {avisosDM}
      <header className="barra">
        <button className="btn enlace volver" onClick={onVolver}>‹ {L('Inicio', 'Главная')}</button>
        <div className="titulo-ficha"><strong>{partida.nombre}</strong><span>{soyMaster ? L('Eres el máster', 'Ты мастер') : L('Partida', 'Партия')}</span></div>
      </header>
      <div className="partida-cuerpo">
      <main className={`contenido partida-lado ${verCombateMovil && vista === 'combate' ? 'combate-fijo' : ''}`}>
        {error && <p className="error">{error}</p>}
        {soyMaster && !ancho && (
          <div className="segmentado vista-partida">
            <button className={vista === 'jugadores' ? 'activo' : ''} onClick={() => setVista('jugadores')}>👥 {L('Jugadores', 'Игроки')}</button>
            <button className={vista === 'combate' ? 'activo' : ''} onClick={() => setVista('combate')}>⚔️ {L('Combate', 'Бой')}</button>
            <button className={vista === 'suelo' ? 'activo' : ''} onClick={() => setVista('suelo')}>🪨 {L('Suelo, botines y tabernas', 'Пол, сундуки и таверны')}</button>
            <button className={vista === 'conocimientos' ? 'activo' : ''} onClick={() => setVista('conocimientos')}>📚 {L('Conocimientos', 'Знания')}</button>
            <button className={vista === 'biblioteca' ? 'activo' : ''} onClick={() => setVista('biblioteca')}>🏛️ {L('Biblioteca', 'Библиотека')}</button>
          </div>
        )}
        {verCombateMovil ? zonaDe(vista) : <>
        {tarjetaInvitacion}

        {yo && (
          <section className="tarjeta">
            {soyMaster ? (() => {
              // El máster puede llevar todos los personajes suyos que quiera (el suyo, un grupo rival, PNJ con hoja…):
              // un solo desplegable donde se marcan varios. El primero va en su fila de miembros; los demás, en la partida.
              const extra = partida.combate?.pjsMaster ?? [];
              const elegidos = [...(yo.personaje ? [yo.personaje] : []), ...extra.filter((x) => x !== yo.personaje)];
              const bloquear = async (id: string) => { const x = await backend.cargar(id); if (x && !x.bloqueado) await backend.guardar({ ...x, bloqueado: true, actualizado: new Date().toISOString() }); };
              const cambiar = (id: string, on: boolean) => accion(async () => {
                if (on) {
                  if (!yo.personaje) await elegirPersonaje(partida.id, id); else await fijarPjsMaster(partida.id, [...extra, id]);
                  await bloquear(id);
                } else if (id === yo.personaje) {
                  const sig = extra.find((x) => x !== id) ?? null;
                  await elegirPersonaje(partida.id, sig);
                  if (sig) await fijarPjsMaster(partida.id, extra.filter((x) => x !== sig));
                } else await fijarPjsMaster(partida.id, extra.filter((x) => x !== id));
              });
              const nombre = (id: string) => mios.find((r) => r.id === id)?.nombre || L('Sin nombre', 'Без имени');
              return (
                <div className="etiqueta">
                  <span>{L('Tus personajes en esta partida (opcional: si también juegas, un grupo rival, PNJ…)', 'Твои персонажи в этой партии (по желанию)')}</span>
                  <details className="multi-select">
                    <summary className="campo">{elegidos.length ? elegidos.map(nombre).join(', ') : L('— Sin personaje (solo máster) —', '— Без персонажа (только мастер) —')}</summary>
                    <div className="multi-opciones">
                      {mios.length === 0 && <p className="nota">{L('No tienes personajes creados.', 'У тебя нет персонажей.')}</p>}
                      {mios.map((r) => { const on = elegidos.includes(r.id); return (
                        <label key={r.id} className={`multi-opcion ${on ? 'activa' : ''}`}>
                          <input type="checkbox" checked={on} onChange={() => cambiar(r.id, !on)} />
                          <span>{r.nombre || L('Sin nombre', 'Без имени')} <small>({trClases(r.clase)} {r.nivel})</small></span>
                        </label>
                      ); })}
                    </div>
                  </details>
                </div>
              );
            })() : (
            <label className="etiqueta"><span>{L('Tu personaje en esta partida', 'Твой персонаж в этой партии')}</span>
              <select className="campo" value={yo.personaje ?? ''} onChange={(e) => accion(async () => {
                const pj = e.target.value || null;
                await elegirPersonaje(partida.id, pj);
                // Al entrar en juego, los datos de creación quedan bloqueados (el lápiz de la lista los desbloquea).
                if (pj) { const x = await backend.cargar(pj); if (x && !x.bloqueado) await backend.guardar({ ...x, bloqueado: true, actualizado: new Date().toISOString() }); }
              })}>
                <option value="">{L('— Elige —', '— Выбери —')}</option>
                {mios.map((r) => <option key={r.id} value={r.id}>{r.nombre || L('Sin nombre', 'Без имени')} ({trClases(r.clase)} {r.nivel})</option>)}
              </select>
            </label>)}
          </section>
        )}

        {soyMaster && <PanelDescansos partida={partida} miembros={miembros} onCambio={recargar} />}
        <h2 className="titulo-seccion espacio-arriba">{L('Jugadores', 'Игроки')} ({miembros.filter((m) => m.usuario !== partida.master || m.personaje).length})</h2>
        <div className="rejilla-personajes">
          {ordenar(miembros).map((m) => {
            const esMaster = m.usuario === partida.master;
            const puedeAbrir = !!m.pj && !!m.personaje && (soyMaster || m.usuario === usuario.id);
            return (
              <div key={`${m.usuario}:${m.personaje ?? ''}`} className={`tarjeta-personaje miembro ${ancho && sel && sel === m.personaje ? 'elegido' : ''}`}>
                <button className="miembro-cuerpo" disabled={!puedeAbrir} onClick={() => m.personaje && (ancho ? setSel(m.personaje) : onAbrirFicha(m.personaje))}>
                  {m.pj?.iniciativaActual != null && <span className="insignia-ini" title={L('Iniciativa', 'Инициатива')}>{m.pj.iniciativaActual}</span>}
                  <div className="retrato">{m.pj?.foto ? <img src={m.pj.foto} alt="" /> : <span>{esMaster && !m.pj ? '👑' : (m.pj?.nombre || m.alias || '?')[0]}</span>}</div>
                  <div className="tp-texto">
                    <strong>{esMaster && !m.pj ? L('Máster', 'Мастер') : m.pj ? (m.pj.nombre || L('Sin nombre', 'Без имени')) : L('Sin personaje', 'Без персонажа')}</strong>
                    <span>@{m.alias}{m.usuario === usuario.id ? ` (${L('tú', 'ты')})` : ''}{esMaster && m.pj ? ` · 👑 ${L('máster', 'мастер')}` : ''}</span>
                    {m.pj && <span>{linea(m.pj)}</span>}
                    {m.pj && <span className="nivel">❤️ {m.pj.pg?.actual ?? 0}/{m.pj.pg?.max ?? 0}{m.pj.pg?.temp ? ` (+${m.pj.pg.temp} ${L('temp.', 'врем.')})` : ''} · 🛡 {m.pj.ca}{m.pj.pm?.max ? ` · 🔷 ${m.pj.pm.actual}/${m.pj.pm.max}` : ''}</span>}
                    {m.pj && !soyMaster && <ChipsEstados estados={m.pj.estados} agotamiento={m.pj.agotamiento} detalles={m.pj.estadosDetalle} />}
                    {m.pj && m.pj.pg?.max > 0 && <div className="barra-vida mini"><div style={{ width: `${Math.max(0, Math.min(100, (100 * m.pj.pg.actual) / m.pj.pg.max))}%` }} /></div>}
                  </div>
                </button>
                {soyMaster && m.personaje && m.pj && <div className="botones-miembro">
                  <button className={`btn pequeno interruptor-activo ${inactivos.includes(m.personaje) ? 'inactivo' : 'activo'}`} title={(inactivos.includes(m.personaje) ? L('Inactivo. ', 'Неактивен. ') : L('Activo. ', 'Активен. ')) + L('Un jugador inactivo queda congelado: los descansos, el Amanecer, la Conserva, los contadores y el clima no le afectan.', 'Неактивный игрок заморожен: отдых, рассвет, сроки хранения, счётчики и климат его не касаются.')}
                    onClick={() => { const id = m.personaje!; accion(() => cambiarCampana(partida.id, (c) => { const rev = { ...(c.atadoRevisado ?? {}) }; delete rev[id]; return { ...c, atadoRevisado: rev, inactivos: (c.inactivos ?? []).includes(id) ? (c.inactivos ?? []).filter((x) => x !== id) : [...(c.inactivos ?? []), id] }; })); }}
                    aria-label={inactivos.includes(m.personaje) ? L('Inactivo', 'Неактивен') : L('Activo', 'Активен')}>
                    {inactivos.includes(m.personaje) ? '💤' : '✅'}</button>
                  {!esMaster && m.usuario !== partida.master && <button className="btn peligro pequeno" onClick={() => expulsar(m)}>{L('Expulsar', 'Исключить')}</button>}
                </div>}
                {soyMaster && !(m.personaje && m.pj) && !esMaster && m.usuario !== partida.master && <button className="btn peligro pequeno expulsar-lista" onClick={() => expulsar(m)}>{L('Expulsar', 'Исключить')}</button>}
              </div>
            );
          })}
        </div>
        {soyMaster && <p className="nota">{L('Como máster puedes abrir y editar la hoja de cualquier jugador.', 'Как мастер ты можешь открыть и править лист любого игрока.')}</p>}
        {soyMaster && <PanelBotin partida={partida} />}
        {soyMaster && <RevisarObjetos partida={partida} miembros={miembros} />}
        {!soyMaster && <div className="pie-partida">
          <button className="btn peligro" onClick={async () => { if (confirm(L('¿Salir de esta partida?', 'Выйти из этой партии?'))) { try { await quitarMiembro(partida.id, usuario.id); onVolver(); } catch (e) { alert((e as Error).message); } } }}>{L('Salir de la partida', 'Выйти из партии')}</button>
        </div>}
        </>}
      </main>
      {ancho && (
        <section className="partida-panel">
          {sel ? <Ficha key={sel} id={sel} ajeno={miembros.find((m) => m.personaje === sel)?.usuario !== usuario.id} volverTexto={soyMaster ? L('Volver al combate', 'Назад к бою') : L('Cerrar', 'Закрыть')} onVolver={() => { setSel(null); recargar(); }} />
            : soyMaster ? <div className={`contenido panel-master ${vistaDerecha === 'combate' ? 'combate-fijo' : ''}`}>
              <div className="segmentado vista-partida">
                <button className={vistaDerecha === 'combate' ? 'activo' : ''} onClick={() => setVista('combate')}>⚔️ {L('Combate', 'Бой')}</button>
                <button className={vistaDerecha === 'suelo' ? 'activo' : ''} onClick={() => setVista('suelo')}>🪨 {L('Suelo, botines y tabernas', 'Пол, сундуки и таверны')}</button>
                <button className={vistaDerecha === 'conocimientos' ? 'activo' : ''} onClick={() => setVista('conocimientos')}>📚 {L('Conocimientos', 'Знания')}</button>
                <button className={vistaDerecha === 'biblioteca' ? 'activo' : ''} onClick={() => setVista('biblioteca')}>🏛️ {L('Biblioteca', 'Библиотека')}</button>
              </div>
              {zonaDe(vistaDerecha)}
            </div>
            : <div className="panel-vacio"><span>📜</span><p>{L('Elige tu personaje de la lista para abrir su hoja aquí.', 'Выбери своего персонажа слева, чтобы открыть его лист здесь.')}</p></div>}
        </section>
      )}
      </div>
    </div>
  );
}


/** Ventana para crear una partida nueva. */
export function ModalCrearPartida({ onClose, onCreada }: { onClose: () => void; onCreada: (id: string) => void }) {
  const [nombre, setNombre] = useState('');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const crear = async () => {
    if (!nombre.trim()) { setMsg(L('Ponle un nombre.', 'Дай ей название.')); return; }
    setOcupado(true); setMsg('');
    try { const p = await crearPartida(nombre); onCreada(p.id); } catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo={L('Nueva partida', 'Новая партия')} onClose={onClose} pie={<button className="btn primario" disabled={ocupado} onClick={crear}>{ocupado ? '…' : L('Crear', 'Создать')}</button>}>
      <p className="nota">{L('Serás el máster. Luego podrás invitar a tus amigos con un código.', 'Ты будешь мастером. Потом сможешь пригласить друзей по коду.')}</p>
      <input className="campo" autoFocus maxLength={60} placeholder={L('Nombre de la partida', 'Название партии')} value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && crear()} />
      {msg && <p className="error">{msg}</p>}
    </Modal>
  );
}

/** Ventana para entrar en una partida con el código (también se abre sola desde el enlace de invitación). */
export function ModalUnirse({ codigoInicial = '', onClose, onUnido }: { codigoInicial?: string; onClose: () => void; onUnido: (id: string) => void }) {
  const [codigo, setCodigo] = useState(codigoInicial);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const entrar = async () => {
    if (codigo.trim().length < 4) { setMsg(L('Escribe el código que te ha dado el máster.', 'Введи код, который дал мастер.')); return; }
    setOcupado(true); setMsg('');
    try { onUnido(await unirse(codigo)); } catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo={L('Unirse a una partida', 'Войти в партию')} onClose={onClose} pie={<button className="btn primario" disabled={ocupado} onClick={entrar}>{ocupado ? '…' : L('Entrar', 'Войти')}</button>}>
      <input className="campo codigo-entrada" autoFocus maxLength={10} autoCapitalize="characters" autoComplete="off" placeholder="ABC123" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && entrar()} />
      {msg && <p className="error">{msg}</p>}
    </Modal>
  );
}


/** Ficha completa de un objeto (para que el máster lo vea antes de decidir). `otro`: el que se compara, para marcar lo distinto. */
function FichaObjeto({ it, titulo, otro }: { it: Item; titulo: string; otro?: Item }) {
  const cat = CATEGORIAS_ITEM.find((c) => c.id === it.tipo);
  const distinto = (f: (x: Item) => unknown) => !!otro && JSON.stringify(f(it) ?? null) !== JSON.stringify(f(otro) ?? null);
  const marca = (b: boolean) => (b ? 'dif' : '');
  return (
    <div className="ficha-objeto">
      <span className="etq-pequena">{titulo}</span>
      <strong className={marca(distinto((x) => x.nombre))}>{td(it.nombre)}</strong>
      <small className={marca(distinto((x) => [x.tipo, x.precio]))}>{cat ? L(cat.nombre, cat.ru) : it.tipo}{it.precio ? ` · ${it.precio}` : ''}</small>
      <div className={marca(distinto((x) => x.detalles))}><ListaDatos datos={datosObjeto(it)} /></div>
      {(it.magico || it.bonos?.length) ? <p className={`nota ${marca(distinto((x) => [x.magico, x.bonos]))}`}>✨ {[it.magico && `+${it.magico}`, it.bonos?.length && textoBonos(it)].filter(Boolean).join(' · ')}</p> : null}
      {it.descripcion?.trim() ? <div className={marca(distinto((x) => x.descripcion?.trim()))}><TextoLargo texto={it.descripcion} /></div> : <p className={`nota pequena ${marca(distinto((x) => x.descripcion?.trim()))}`}>{L('Sin descripción.', 'Без описания.')}</p>}
    </div>
  );
}

/**
 * Máster: cuando entra un personaje con objetos creados por su jugador, pregunta si van a la biblioteca de la campaña.
 * Si ya hay uno con el mismo nombre (y distinto), elige cuál se queda o conserva los dos renombrando uno
 * (se renombra en todos los personajes que lo llevan).
 */
function RevisarObjetos({ partida, miembros }: { partida: Partida; miembros: Miembro[] }) {
  const [bib, setBib] = useState<Item[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [renombrar, setRenombrar] = useState<null | 'pj' | 'campana'>(null);
  const [nuevo, setNuevo] = useState('');
  useEffect(() => {
    const cargar = () => { bibliotecaDe(partida.id).then((b) => setBib(b.items)).catch(() => {}); };
    cargar();
    window.addEventListener('alijos-cambio', cargar);
    return () => window.removeEventListener('alijos-cambio', cargar);
  }, [partida.id]);
  if (!bib) return null;
  const vistos = new Set(revisados(bib));
  const visibles = visiblesBiblioteca(bib);
  let pend: { m: Miembro; it: Item; f: string; igual: Item | undefined } | null = null;
  for (const m of miembros) {
    for (const it of m.pj?.propios ?? []) {
      const f = firmaObjeto(it);
      if (vistos.has(f)) continue;
      const igual = visibles.find((x) => clave(x.nombre) === clave(it.nombre));
      if (igual && firmaObjeto(igual) === f) continue;
      pend = { m, it, f, igual }; break;
    }
    if (pend) break;
  }
  if (!pend) return null;
  const { m, it, f, igual } = pend;
  const quien = m.pj?.nombre || m.alias;
  /** Cambia el objeto (por su firma) en todos los personajes de la campaña que lo llevan. */
  const enTodos = async (firma: string, g: (x: Item) => Item) => {
    for (const mm of miembros) if (mm.personaje && (mm.pj?.propios ?? []).some((x) => firmaObjeto(x) === firma)) await cambiarObjetosJugador(mm.personaje, (x) => (firmaObjeto(x) === firma ? g(x) : x));
  };
  const hacer = async (g: () => Promise<unknown>) => {
    setOcupado(true);
    try { await g(); setRenombrar(null); setNuevo(''); } catch (e) { alert((e as Error).message); } finally { setOcupado(false); }
  };
  const existeNombre = (n: string) => visibles.some((x) => clave(x.nombre) === clave(n)) || miembros.some((mm) => (mm.pj?.propios ?? []).some((x) => clave(x.nombre) === clave(n)));
  const okNuevo = !!nuevo.trim() && !existeNombre(nuevo);
  return (
    <Modal titulo={L('Objeto creado por un jugador', 'Предмет, созданный игроком')} onClose={() => hacer(() => marcarRevisado(partida.id, [f]))}>
      {!igual ? <>
        <p>{L(`${quien} tiene un objeto creado: «${it.nombre}». ¿Quieres añadirlo a la biblioteca de la campaña?`, `У ${quien} есть созданный предмет: «${it.nombre}». Добавить его в библиотеку кампании?`)}</p>
        <FichaObjeto it={it} titulo={`👤 ${quien}`} />
        <div className="lista-opciones">
          <button className="btn primario" disabled={ocupado} onClick={() => hacer(async () => { await guardarEnBiblioteca(partida.id, [it]); await marcarRevisado(partida.id, [f]); })}>📚 {L('Sí, añadirlo', 'Да, добавить')}</button>
          <button className="btn" disabled={ocupado} onClick={() => hacer(() => marcarRevisado(partida.id, [f]))}>{L('No', 'Нет')}</button>
        </div>
      </> : !renombrar ? <>
        <p>{L(`${quien} tiene un objeto creado, «${it.nombre}», y en la campaña ya existe uno con ese nombre. ¿Cuál quieres conservar?`, `У ${quien} есть созданный предмет «${it.nombre}», а в кампании уже есть предмет с таким названием. Какой оставить?`)}</p>
        <div className="comparar-objetos">
          <FichaObjeto it={igual} otro={it} titulo={`📚 ${L('Campaña', 'Кампания')}`} />
          <FichaObjeto it={it} otro={igual} titulo={`👤 ${quien}`} />
        </div>
        <p className="nota pequena">{L('En amarillo, lo que cambia entre los dos.', 'Жёлтым отмечено, чем они отличаются.')}</p>
        <div className="lista-opciones">
          <button className="btn" disabled={ocupado} onClick={() => hacer(async () => { await enTodos(f, (x) => ({ ...structuredClone(igual), id: x.id, cantidad: x.cantidad })); await marcarRevisado(partida.id, [f]); })}>📚 {L('El de la campaña (el del personaje pasa a ser igual)', 'Из кампании (у персонажа станет таким же)')}</button>
          <button className="btn" disabled={ocupado} onClick={() => hacer(async () => { await guardarEnBiblioteca(partida.id, [it]); await marcarRevisado(partida.id, [f]); })}>👤 {L(`El de ${quien} (reemplaza al de la campaña)`, `Предмет ${quien} (заменит в кампании)`)}</button>
          <button className="btn" disabled={ocupado} onClick={() => setRenombrar('pj')}>✏️ {L('Los dos (renombrando uno)', 'Оба (переименовав один)')}</button>
        </div>
      </> : <>
        <p>{L('Para conservar los dos, uno tiene que cambiar de nombre. Se renombra en todos los personajes que lo llevan.', 'Чтобы оставить оба, один нужно переименовать. Название сменится у всех персонажей, у которых он есть.')}</p>
        <div className="segmentado">
          <button className={renombrar === 'pj' ? 'activo' : ''} onClick={() => setRenombrar('pj')}>👤 {L(`El de ${quien}`, `Предмет ${quien}`)}</button>
          <button className={renombrar === 'campana' ? 'activo' : ''} onClick={() => setRenombrar('campana')}>📚 {L('El de la campaña', 'Из кампании')}</button>
        </div>
        <label className="etiqueta"><span>{L('Nuevo nombre', 'Новое название')}</span><input className="campo" autoFocus value={nuevo} placeholder={`${it.nombre} (2)`} onChange={(e) => setNuevo(e.target.value)} /></label>
        {nuevo.trim() && !okNuevo && <p className="error">{L('Ya hay un objeto con ese nombre.', 'Предмет с таким названием уже есть.')}</p>}
        <div className="fila-botones">
          <button className="btn" onClick={() => setRenombrar(null)}>‹ {L('Atrás', 'Назад')}</button>
          <button className="btn primario" disabled={!okNuevo || ocupado} onClick={() => hacer(async () => {
            const n = nuevo.trim();
            if (renombrar === 'pj') {
              await enTodos(f, (x) => ({ ...x, nombre: n }));
              await guardarEnBiblioteca(partida.id, [{ ...it, nombre: n }]);
              await marcarRevisado(partida.id, [f, firmaObjeto({ ...it, nombre: n })]);
            } else {
              const fc = firmaObjeto(igual);
              await renombrarEnBiblioteca(partida.id, igual.nombre, n);
              await enTodos(fc, (x) => ({ ...x, nombre: n }));
              await guardarEnBiblioteca(partida.id, [it]);
              await marcarRevisado(partida.id, [f, firmaObjeto({ ...igual, nombre: n })]);
            }
          })}>{L('Renombrar y conservar los dos', 'Переименовать и оставить оба')}</button>
        </div>
      </>}
    </Modal>
  );
}
