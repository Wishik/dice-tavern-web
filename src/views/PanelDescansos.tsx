import { useEffect, useState } from 'react';
import { backend } from '../store';
import { ajustarMaltrecho } from '../personaje';
import { useDatos, type Clase } from '../data';
import { buscarClase } from '../avisos';
import { L } from '../i18n';
import { Modal } from '../ui';
import { uid } from '../rules';
import type { Miembro, Partida } from '../partidas';
import type { ClaseComida, Personaje } from '../types';
import { cambiarCampana, type Campana } from '../campanaDatos';
import { amanecer as amanecerPj } from '../amanecer';
import { CLIMAS, climaNormal, diasEntre, esNormal, estacion, pedirTSClima, sumarDias, textoFecha, DIAS_MES, MESES, SEMANA, type Fecha } from '../clima';
import { CLAVE_DESCANSO, finCorto, finLargo, type ModoLargo } from '../descansosDM';

/** Máximo de descansos cortos al día (fijo, también para el DM). */
export const CORTOS_DIA = 2;

/** Jugadores activos de la partida (con personaje y sin marcar como inactivos). */
export const activosDe = (miembros: Miembro[], c: Campana) => miembros.filter((m) => m.personaje && m.pj && !(c.inactivos ?? []).includes(m.personaje));

/** Carga la hoja entera de un jugador, la cambia y guarda lo que el máster puede tocar. */
async function cambiarHoja(id: string, f: (x: Personaje) => void) {
  const x = await backend.cargar(id);
  if (!x) return;
  f(x);
  ajustarMaltrecho(x);
  x.actualizado = new Date().toISOString();
  await backend.guardarMaster(x);
}

type Ventana = null | 'inicioCorto' | 'inicioLargo' | 'amanecer' | 'finCorto' | 'finLargo';

/**
 * Panel de descansos del DM (Sistema de carga v1.5): corto (máx. 2 al día) con pausa y PG previstos;
 * largo con Iniciar → Amanecer → Finalizar. El estado va en partidas.combate.campana.
 */
export function PanelDescansos({ partida, miembros, onCambio }: { partida: Partida; miembros: Miembro[]; onCambio: () => void }) {
  const clases = useDatos<Clase[]>('clases');
  const [local, setLocal] = useState<Campana | null>(null);
  useEffect(() => setLocal(null), [partida]);
  const c: Campana = local ?? partida.combate?.campana ?? {};
  const d = c.descanso ?? null;
  const [ventana, setVentana] = useState<Ventana>(null);
  const [efectivo, setEfectivo] = useState<Record<string, boolean>>({});
  const [modos, setModos] = useState<Record<string, ModoLargo>>({});
  const [ocupado, setOcupado] = useState(false);
  const activos = activosDe(miembros, c);
  const cortosHoy = c.cortosHoy ?? 0;

  const cambiar = async (f: (c: Campana) => Campana) => { const n = await cambiarCampana(partida.id, f); setLocal(n); onCambio(); return n; };
  const hacer = async (f: () => Promise<unknown>) => {
    if (ocupado) return;
    setOcupado(true);
    try { await f(); } catch (e) { alert((e as Error).message); } finally { setOcupado(false); }
  };
  /** Estado de comida de cada jugador al empezar (en un descanso corto vale ese). */
  const comidas = () => Object.fromEntries(activos.map((m) => [m.personaje!, m.pj!.estados?.includes('comida') ? (m.pj!.estadosDetalle?.comida?.clase ?? null) : null])) as Record<string, ClaseComida | null>;

  const iniciar = (tipo: 'corto' | 'largo') => hacer(async () => {
    await cambiar((x) => ({ ...x, descanso: { id: uid(), tipo, comida: comidas() }, cortosHoy: tipo === 'corto' ? (x.cortosHoy ?? 0) + 1 : x.cortosHoy }));
    setVentana(tipo === 'corto' ? 'inicioCorto' : 'inicioLargo');
  });
  const pausar = (pausa: boolean) => hacer(() => cambiar((x) => (x.descanso ? { ...x, descanso: { ...x.descanso, pausa } } : x)));
  const [resumen, setResumen] = useState<{ nombre: string; lineas: string[] }[]>([]);
  const amanecer = () => hacer(async () => {
    // Cierra el día de cada jugador activo (media de comida → Desnutrido y dados; bebida → Deshidratado; Conserva +1 día).
    // Los descansos cortos vuelven a 2.
    const ajustes: Record<string, number> = {}, res: { nombre: string; lineas: string[] }[] = [];
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => { const r = amanecerPj(x, c.clima, c.efectos); ajustes[m.personaje!] = r.ajusteDg; res.push({ nombre: nombre(m), lineas: r.lineas }); });
    await cambiar((x) => (x.descanso ? { ...x, descanso: { ...x.descanso, amanecer: true, ajustes }, cortosHoy: 0 } : x));
    setResumen(res);
    setVentana('amanecer');
  });
  const finalizarCorto = () => hacer(async () => {
    if (!d) return;
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => { if (c.efectos?.clima !== false) pedirTSClima(x, c.clima); finCorto(x, d.id, buscarClase(clases, x.clase), efectivo[m.personaje!] ?? true); });
    await cambiar((x) => ({ ...x, descanso: null }));
    setVentana(null);
  });
  const finalizarLargo = () => hacer(async () => {
    if (!d) return;
    for (const m of activos) await cambiarHoja(m.personaje!, (x) => { if (c.efectos?.clima !== false) pedirTSClima(x, c.clima); finLargo(x, buscarClase(clases, x.clase), modos[m.personaje!] ?? 'efectivo', d.ajustes?.[m.personaje!] ?? 0); });
    // Se suma 1 día al calendario, efectivo o no.
    await cambiar((x) => ({ ...x, descanso: null, ...(x.calendario ? { calendario: { ...x.calendario, hoy: sumarDias(x.calendario.hoy, 1) } } : {}) }));
    setVentana(null);
  });
  const [fecha, setFecha] = useState<{ cual: 'hoy' | 'inicio'; f: Fecha } | null>(null);
  const guardarFecha = (cual: 'hoy' | 'inicio', f: Fecha) => hacer(async () => {
    await cambiar((x) => ({ ...x, calendario: cual === 'inicio' && !x.calendario ? { inicio: f, hoy: f } : { inicio: x.calendario!.inicio, hoy: x.calendario!.hoy, [cual]: f } }));
    setFecha(null);
  });
  const cambiarClima = (nuevo: string) => hacer(async () => {
    // Al volver a Normal: la CD vuelve a la inicial y se pregunta si quitar los niveles de Agotamiento (calor/frío).
    if (esNormal(nuevo) && !esNormal(c.clima)) {
      const quitar = confirm(L('¿Quitar los niveles de Agotamiento (calor) y (frío) de los jugadores activos?', 'Снять уровни истощения от жары и холода у активных игроков?'));
      for (const m of activos) await cambiarHoja(m.personaje!, (x) => climaNormal(x, quitar));
    }
    await cambiar((x) => ({ ...x, clima: nuevo }));
  });
  const abrirFin = () => { setEfectivo({}); setModos({}); setVentana(d?.tipo === 'corto' ? 'finCorto' : 'finLargo'); };

  const nombre = (m: Miembro) => m.pj?.nombre || `@${m.alias}`;
  const previstosDe = (m: Miembro) => { const x = m.pj?.estadosDetalle?.[CLAVE_DESCANSO]; return d && x?.nota === d.id ? { pg: x.pg ?? 0, dados: x.contador ?? 0 } : null; };

  return (
    <section className="tarjeta panel-descansos">
      <h3>{L('Descansos', 'Отдых')}</h3>
      {!d && (
        <div className="fila-botones">
          <button className="btn" disabled={ocupado || cortosHoy >= CORTOS_DIA || !activos.length} title={cortosHoy >= CORTOS_DIA ? L('Ya no quedan descansos cortos hoy: llegan 2 nuevos al Amanecer.', 'Короткие отдыхи на сегодня закончились: 2 новых — на рассвете.') : undefined}
            onClick={() => iniciar('corto')}>☀️ {L('Iniciar descanso corto', 'Начать короткий отдых')} ({CORTOS_DIA - cortosHoy}/{CORTOS_DIA})</button>
          <button className="btn" disabled={ocupado || !activos.length} onClick={() => iniciar('largo')}>🌙 {L('Iniciar descanso largo', 'Начать долгий отдых')}</button>
        </div>
      )}
      {d && (
        <>
          <p className="nota">
            {d.tipo === 'corto' ? L('☀️ Descanso corto en marcha.', '☀️ Идёт короткий отдых.') : d.amanecer ? L('🌅 Descanso largo: ya es de día.', '🌅 Долгий отдых: уже день.') : L('🌙 Descanso largo: es de noche.', '🌙 Долгий отдых: ночь.')}
            {d.pausa && <b> ⏸ {L('En pausa', 'На паузе')}</b>}
          </p>
          <div className="fila-botones">
            {d.pausa
              ? <button className="btn primario" disabled={ocupado} onClick={() => pausar(false)}>▶ {L('Reanudar', 'Продолжить')}</button>
              : <>
                {d.tipo === 'corto' && <button className="btn primario" disabled={ocupado} onClick={abrirFin}>☀️ {L('Finalizar descanso corto', 'Закончить короткий отдых')}</button>}
                {d.tipo === 'largo' && !d.amanecer && <button className="btn primario" disabled={ocupado} onClick={amanecer}>🌅 {L('Amanecer', 'Рассвет')}</button>}
                {d.tipo === 'largo' && d.amanecer && <button className="btn primario" disabled={ocupado} onClick={abrirFin}>🌙 {L('Finalizar descanso largo', 'Закончить долгий отдых')}</button>}
                <button className="btn" disabled={ocupado} onClick={() => pausar(true)}>⏸ {L('Pausar', 'Пауза')}</button>
              </>}
          </div>
          {d.tipo === 'corto' && (
            <ul className="lista-descanso">
              {activos.map((m) => { const pv = previstosDe(m); return <li key={m.personaje}>{nombre(m)}: {pv ? L(`${pv.dados} DG · +${pv.pg} PG previstos`, `${pv.dados} КХ · +${pv.pg} хитов`) : L('sin dados gastados', 'кости не потрачены')}</li>; })}
            </ul>
          )}
        </>
      )}

      <div className="fila-clima">
        <label className="etiqueta"><span>{L('Clima', 'Климат')}</span>
          <select className="campo" value={c.clima ?? 'normal'} disabled={ocupado} onChange={(e) => cambiarClima(e.target.value)}>
            {CLIMAS.map((x) => <option key={x.id} value={x.id}>{L(x.es, x.ru)}</option>)}
          </select>
        </label>
        <div className="efectos-campana">
          <span className="etq-filtro">{L('Efectos:', 'Эффекты:')}</span>
          {([['clima', L('🌡️ Clima (TS)', '🌡️ Климат')], ['comida', L('🍖 Desnutrido', '🍖 Голод')], ['bebida', L('💧 Deshidratado', '💧 Жажда')]] as const).map(([k, t]) => {
            const on = c.efectos?.[k] !== false;
            return <button key={k} type="button" disabled={ocupado} className={`chip-filtro ${on ? 'activo' : ''}`} title={on ? L('Activado: toca para desactivarlo', 'Включено') : L('Desactivado: toca para activarlo', 'Выключено')}
              onClick={() => hacer(() => cambiar((x) => ({ ...x, efectos: { ...(x.efectos ?? {}), [k]: !on } })))}>{on ? '✅' : '⛔'} {t}</button>;
          })}
        </div>
        {c.efectos?.clima !== false && <p className="nota pequena">{L('Al finalizar cada descanso, al DM le sale la TS de CON de clima de cada jugador activo: CD 10 (12 en los extremos), +2 por cada paso de ropa equivocada (templada en un extremo +2, la del clima contrario +4, sin ropa +6) y +1 por cada fallo. Con la ropa adecuada también la hacen (CD base). En clima Normal solo la hace quien no lleva ropa templada.', 'В конце каждого отдыха мастер получит спасбросок ТЕЛ от климата для каждого активного игрока.')}</p>}
      </div>
      <div className="calendario">
        <h4>📅 {L('Calendario', 'Календарь')}</h4>
        {c.calendario ? <>
          <p><b>{L('Hoy', 'Сегодня')}:</b> {textoFecha(c.calendario.hoy)} · {estacion(c.calendario.hoy.mes)}</p>
          <p className="nota"><b>{L('Inicio', 'Начало')}:</b> {textoFecha(c.calendario.inicio)} · {L(`Lleváis ${diasEntre(c.calendario.inicio, c.calendario.hoy)} días`, `Прошло дней: ${diasEntre(c.calendario.inicio, c.calendario.hoy)}`)}</p>
          <div className="fila-botones"><button className="btn pequeno" onClick={() => setFecha({ cual: 'hoy', f: c.calendario!.hoy })}>✏️ {L('Cambiar hoy', 'Изменить сегодня')}</button><button className="btn pequeno" onClick={() => setFecha({ cual: 'inicio', f: c.calendario!.inicio })}>✏️ {L('Cambiar inicio', 'Изменить начало')}</button></div>
        </> : <button className="btn pequeno" onClick={() => setFecha({ cual: 'inicio', f: { semana: 0, dia: 1, mes: 0, anio: 1492, texto: '' } })}>{L('Elegir fecha de inicio', 'Выбрать дату начала')}</button>}
      </div>
      {fecha && <Modal titulo={fecha.cual === 'hoy' ? L('Fecha de hoy', 'Сегодняшняя дата') : L('Fecha de inicio', 'Дата начала')} onClose={() => setFecha(null)}
        pie={<button className="btn primario" onClick={() => guardarFecha(fecha.cual, fecha.f)}>{L('Guardar', 'Сохранить')}</button>}>
        <div className="fila-fecha">
          <select className="campo" value={fecha.f.semana} onChange={(e) => setFecha({ ...fecha, f: { ...fecha.f, semana: +e.target.value } })}>{SEMANA.map((x, i) => <option key={x} value={i}>{x}</option>)}</select>
          <select className="campo" value={fecha.f.dia} onChange={(e) => setFecha({ ...fecha, f: { ...fecha.f, dia: +e.target.value } })}>{Array.from({ length: DIAS_MES[fecha.f.mes] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
          <select className="campo" value={fecha.f.mes} onChange={(e) => setFecha({ ...fecha, f: { ...fecha.f, mes: +e.target.value, dia: Math.min(fecha.f.dia, DIAS_MES[+e.target.value]) } })}>{MESES.map((x, i) => <option key={x} value={i}>{x}</option>)}</select>
          <input className="campo mini" inputMode="numeric" value={fecha.f.anio} onChange={(e) => setFecha({ ...fecha, f: { ...fecha.f, anio: Number(e.target.value.replace(/[^\d-]/g, '')) || 0 } })} />
        </div>
        <label className="etiqueta"><span>{L('Texto detrás del año (opcional)', 'Текст после года (необязательно)')}</span>
          <input className="campo" value={fecha.f.texto ?? ''} placeholder={L('p. ej. del Valle', 'напр. Долины')} onChange={(e) => setFecha({ ...fecha, f: { ...fecha.f, texto: e.target.value } })} /></label>
      </Modal>}

      {ventana === 'inicioCorto' && <Modal titulo={L('Descanso corto', 'Короткий отдых')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Empieza el descanso corto: preparar el campamento, comer y descansar.', 'Начинается короткий отдых: разбить лагерь, поесть и отдохнуть.')}</p>
        <p className="nota">{L('Los jugadores gastan dados de golpe y comen. Los PG se muestran como previstos y se aplican al finalizar.', 'Игроки тратят кости хитов и едят. Хиты видны как ожидаемые и прибавятся в конце.')}</p>
      </Modal>}
      {ventana === 'inicioLargo' && <Modal titulo={L('Descanso largo', 'Долгий отдых')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Empieza el descanso largo: la parte de la noche. Montar campamento, cena, descanso y guardias.', 'Начинается долгий отдых: ночная часть. Лагерь, ужин, сон и дозоры.')}</p>
      </Modal>}
      {ventana === 'amanecer' && <Modal titulo={L('Amanecer', 'Рассвет')} onClose={() => setVentana(null)} pie={<button className="btn primario" onClick={() => setVentana(null)}>{L('Vale', 'Ок')}</button>}>
        <p>{L('Ha terminado la noche. Empieza el día: desayuno y preparación para partir.', 'Ночь закончилась. Начинается день: завтрак и сборы в путь.')}</p>
        {resumen.map((r) => <div key={r.nombre} className="resumen-amanecer"><b>{r.nombre}</b><ul>{r.lineas.map((l) => <li key={l}>{l}</li>)}</ul></div>)}
      </Modal>}
      {ventana === 'finCorto' && <Modal titulo={L('Finalizar descanso corto', 'Закончить короткий отдых')} onClose={() => setVentana(null)}
        pie={<button className="btn primario" disabled={ocupado} onClick={finalizarCorto}>☀️ {L('Finalizar', 'Закончить')}</button>}>
        <p className="nota">{L('Efectivo: se aplican los PG, se recargan los rasgos de descanso corto, Intoxicado −1 y alcohol −3. No efectivo: solo la mitad de los PG previstos.', 'Эффективный: хиты, черты короткого отдыха, Отравление пищей −1, алкоголь −3. Неэффективный: только половина ожидаемых хитов.')}</p>
        <ul className="lista-descanso">
          {activos.map((m) => { const pv = previstosDe(m); return (
            <li key={m.personaje}><label><input type="checkbox" checked={efectivo[m.personaje!] ?? true} onChange={(e) => setEfectivo((x) => ({ ...x, [m.personaje!]: e.target.checked }))} /> {nombre(m)} · {L('Efectivo', 'Эффективный')}</label>
              {pv && <span className="nota"> (+{pv.pg} PG)</span>}</li>
          ); })}
        </ul>
      </Modal>}
      {ventana === 'finLargo' && <Modal titulo={L('Finalizar descanso largo', 'Закончить долгий отдых')} onClose={() => setVentana(null)}
        pie={<button className="btn primario" disabled={ocupado} onClick={finalizarLargo}>🌙 {L('Finalizar', 'Закончить')}</button>}>
        <p className="nota">{L('¿Para quién ha sido efectivo?', 'Для кого отдых был эффективным?')}</p>
        {activos.map((m) => (
          <div key={m.personaje} className="fila-modo-largo">
            <b>{nombre(m)}</b>
            <select className="campo" value={modos[m.personaje!] ?? 'efectivo'} onChange={(e) => setModos((x) => ({ ...x, [m.personaje!]: e.target.value as ModoLargo }))}>
              <option value="efectivo">{L('Efectivo', 'Эффективный')}</option>
              <option value="corto">{L('No efectivo, pero cuenta como descanso corto', 'Неэффективный, но считается коротким')}</option>
              <option value="nada">{L('No efectivo y no cuenta', 'Неэффективный и не считается')}</option>
            </select>
          </div>
        ))}
        <p className="nota pequena">{L('Efectivo: todos los PG, dados de golpe (con el ajuste de la comida), −1 Agotamiento, rasgos, Intoxicado −2, alcohol a 0. Cuenta como corto: la mitad de los PG que faltan y lo del descanso corto. En todos los casos avanzan Desnutrido y Deshidratado.', 'Эффективный: все хиты, кости хитов (с поправкой еды), −1 истощение, черты, Отравление пищей −2, алкоголь 0. Как короткий: половина недостающих хитов и короткий отдых. В любом случае растут Недоедание и Обезвоживание.')}</p>
      </Modal>}
    </section>
  );
}
