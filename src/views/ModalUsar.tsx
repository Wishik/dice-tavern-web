import { useEffect, useState } from 'react';
import { cargarPartida, curarOtro } from '../partidas';
import { useFicha } from './Ficha';
import { Modal } from '../ui';
import { useDados } from '../dice';
import { L } from '../i18n';
import { td } from '../datosRu';
import { estadosPorVida } from '../estados';
import { esRecipiente, porId } from '../contenedores';
import { bebidaDe, claseComida, claseReducida, CLASES_COMIDA, malSeVe } from '../estadosBase';
import { beber, comer, comerMalEstado } from '../comidaBebida';
import { campanaActual, descansoEnMarcha, factorTamano } from '../campana';
import type { Personaje } from '../types';
import { registrarUso } from '../tiradasPartida';
import { comidaDe, gastoDe, accionesDe, aceitePara, aplicarUso, atributoDePrueba, cdDe, competenteHerramienta, comprobarUso, costeAcciones, dadosDe, dejarRecipienteEnSuelo, esUntar, estaDesafinado, modPrueba, objetoDeUso, recargarLampara, untarEn, type AccionUso, type DondeUso, type ResultadoUso } from '../usar';
import { avisosTirada, conSigno } from '../rules';

/** Azar repetible: la misma secuencia para la simulación y para el cambio de verdad. */
function azarFijo() { const v = Array.from({ length: 2000 }, () => Math.random()); return () => { let i = 0; return () => v[i++ % v.length]; }; }

/** Botón Usar: elegir la acción, ver lo que cuesta y confirmarla; la app tira y aplica el gasto. */
export function ModalUsar({ id, donde, onClose }: { id: string; donde: DondeUso; onClose: () => void }) {
  const { p, upd } = useFicha();
  const { tirar, tirarD20 } = useDados();
  const [destino, setDestino] = useState('');
  const it = porId(p, id);
  const [acc, setAcc] = useState<AccionUso | null>(null);
  // «Usar sobre otro» (v1.5): yo, otro personaje de la partida (se le aplica en su hoja) u otra criatura.
  const [objetivo, setObjetivo] = useState('yo');
  const yoMismo = objetivo === 'yo';
  const [companeros, setCompaneros] = useState<{ id: string; nombre: string }[]>([]);
  useEffect(() => {
    const partida = campanaActual().partida;
    if (!partida) return;
    cargarPartida(partida).then((d) => setCompaneros(d.miembros.filter((m) => m.personaje && m.pj && m.personaje !== p.id).map((m) => ({ id: m.personaje!, nombre: m.pj!.nombre || `@${m.alias}` })))).catch(() => {});
  }, []);
  const [res, setRes] = useState<ResultadoUso | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const [vacioHecho, setVacioHecho] = useState(false);
  // Lo que se enseña se fija al empezar: tras usarlo, el objeto puede haber cambiado o desaparecido.
  const [fijo] = useState(() => it ? { nombre: it.nombre, acciones: accionesDe(it), o: objetoDeUso(it), item: structuredClone(it) } : null);
  if (!fijo) return null;
  const a = acc ?? (fijo.acciones.length === 1 ? fijo.acciones[0] : null);
  const titulo = `${L('Usar', 'Использовать')}: ${td(fijo.o.nombre)}`;

  // 1) Elegir la acción, si hay varias.
  if (!a) return (
    <Modal titulo={titulo} onClose={onClose}>
      <p className="nota">{L('¿Qué quieres hacer?', 'Что сделать?')}</p>
      <div className="lista-opciones">
        {fijo.acciones.map((x, i) => <button key={i} className="btn" onClick={() => setAcc(x)}><strong>{x.nombre}</strong><br /><small>{x.texto}</small></button>)}
      </div>
    </Modal>
  );

  const dados = dadosDe(fijo.item, a);
  /** Pociones, elixires, antitoxina y lo que cure: se pueden usar sobre otro. */
  const sobreOtro = !!dados.cura || !!dados.temporales || /poci[oó]n|elixir|antitoxina/i.test(fijo.o.nombre);
  const cd = cdDe(p, a);
  // v1.5: comida y bebida aplican sus estados. Sin alcohol, durante un descanso se gastan 2 usos; las criaturas Pequeñas gastan la mitad y las Grandes el doble (comida y bebida; la hidratación cuenta igual).
  const comida = comidaDe(fijo.item);
  const bebida = esRecipiente(fijo.item) && fijo.item.liquido ? bebidaDe(fijo.item.liquido.item.nombre) : null;
  const enDescanso = descansoEnMarcha();
  const factor = factorTamano(p.tamano);
  const tragos = bebida ? (bebida.grado === 0 && enDescanso ? 2 : 1) : 0;
  // Comida empezada: se come lo que quede (hasta lo que le toca); si es menos, alimenta una categoría menos por cada mitad que falta.
  const comido = comida && it ? Math.min(factor, gastoDe(it).queda) : 0;
  const nGasto = comida ? (comido > 0 ? comido : factor) : bebida ? tragos * factor : undefined;
  const sinDescanso = comida && !comida.racion && enDescanso === false ? L('Solo puedes comer raciones de viaje fuera de un descanso.', 'Вне отдыха можно есть только походный паёк.') : null;

  // 3) Resultado.
  if (res) {
    const vacio = res.recipienteVacio && !vacioHecho;
    return (
      <Modal titulo={titulo} onClose={onClose} pie={vacio ? undefined : <button className="btn primario" onClick={onClose}>{L('Hecho', 'Готово')}</button>}>
        <ul className="lista-resultado">{[...res.lineas, ...extra].map((t, i) => <li key={i}>{t}</li>)}</ul>
        {dados.dano && !esUntar(a) && <button className="btn" onClick={() => tirar(`${fijo.o.nombre}: ${L('daño', 'урон')}`, dados.dano!.formula, 'normal', 'combate', [{ formula: dados.dano!.formula, tipo: dados.dano!.tipo }])}>🎲 {L(`Daño si falla: ${dados.dano.formula} ${dados.dano.tipo}`, `Урон при провале: ${dados.dano.formula}`)}</button>}
        {cd !== null && <p className="nota">{L(`CD para el DM: ${cd}.`, `СЛ для мастера: ${cd}.`)}</p>}
        {vacio && <div className="aviso-pregunta">
          <p><strong>{L('¿Conservar el recipiente?', 'Оставить сосуд?')}</strong></p>
          <div className="lista-opciones">
            <button className="btn" onClick={() => { setVacioHecho(true); setExtra((e) => [...e, L('Guardas el recipiente vacío donde estaba.', 'Пустой сосуд остаётся на месте.')]); }}>{L('Sí: lo guardo donde estaba', 'Да: оставить на месте')}</button>
            <button className="btn" onClick={() => {
              const az = azarFijo();
              const roto = (() => { const x = structuredClone(p); return dejarRecipienteEnSuelo(x, res.recipienteVacio!, az()); })();
              upd((x) => { dejarRecipienteEnSuelo(x, res.recipienteVacio!, az()); });
              setVacioHecho(true);
              setExtra((e) => [...e, roto ? L('Lo dejas caer: es frágil y se rompe.', 'Ты роняешь его: он хрупкий и разбивается.') : L('Lo dejas caer al suelo (no se ha roto).', 'Ты роняешь его на землю (не разбился).')]);
            }}>{L('No: lo dejo caer al suelo', 'Нет: уронить на землю')}</button>
          </div>
        </div>}
      </Modal>
    );
  }

  // 2) Comprobaciones y confirmar.
  const bloqueo = sinDescanso ?? (it ? comprobarUso(p, it, a, nGasto) : L('El objeto ya no está.', 'Предмета уже нет.'));
  const coste = costeAcciones(fijo.item, a, donde);
  // Untar veneno: en un arma que lleves (manos o cinturón) o en un contenedor de munición (hasta 3 piezas).
  const untar = esUntar(a);
  const armas = untar ? [p.equipo.manoHabil, p.equipo.manoTorpe, p.equipo.carcaj, ...p.cinturon.items].filter((y): y is NonNullable<typeof y> => !!y && (y.tipo === 'arma' || y.tipo === 'contenedorMunicion')) : [];
  const confirmar = (prueba?: string) => {
    if (untar && !destino) { alert(L('Elige en qué arma o munición lo untas.', 'Выбери оружие или боеприпасы.')); return; }
    const az = azarFijo();
    const usosBebida = bebida && it ? Math.min(nGasto ?? 1, gastoDe(it).queda) : 0;
    const tragosBebidos = usosBebida / factor;
    const r = aplicarUso(structuredClone(p), id, a, az(), bebida ? usosBebida : nGasto);
    upd((x) => { aplicarUso(x, id, a, az(), bebida ? usosBebida : nGasto); });
    if (comida) {
      const clase0 = claseComida(comida.clase) ?? 'comun';
      const clase = claseReducida(clase0, factor, comido);
      const poco = comido < factor - 1e-9 ? L(`Solo había ${comido === 0.5 ? 'media ración' : `${comido} de ración`} y te tocaba ${factor === 1 ? 'una entera' : factor}: `, 'Порция меньше нужной: ') : '';
      if (!clase && !comida.diasMal) {
        registrarUso(`ha comido ${fijo.o.nombre} (${comido} de ${factor}): no le alimenta`);
        setExtra([poco + L('no te ha alimentado (es como no haber comido).', 'не насытило.')]);
        setRes(r);
        return;
      }
      const hacer = (x: Personaje) => (comida.diasMal ? comerMalEstado(x, fijo.o.nombre, p.nombre, comida.diasMal) : comer(x, fijo.o.nombre, clase!));
      const texto = hacer(structuredClone(p));
      upd((x) => { hacer(x); });
      // El historial solo lo ve el máster: dice siempre si estaba en mal estado, también los días 1–3 que el jugador no nota (Катя 30-dic).
      registrarUso(comida.diasMal && !malSeVe(comida.diasMal) ? `${texto} (día ${comida.diasMal} en mal estado: el jugador no lo sabe)` : texto);
      setExtra([comida.diasMal ? (malSeVe(comida.diasMal) ? L('Le sale al DM la TS de CON (Superada o Fallada).', 'Мастер решит спасбросок ТЕЛ.') : L(`Te has comido ${td(fijo.o.nombre)}.`, `Съедено: ${td(fijo.o.nombre)}.`)) : poco + L(`Estado: ${CLASES_COMIDA[clase!].estado} (${texto.match(/\((.*)\)$/)?.[1] ?? ''}).`, texto)]);
      setRes(r);
      return;
    }
    if (bebida) {
      const pg = bebida.pg ? tirar(`${fijo.o.nombre}: ${L('Vigorizado (PG temporales)', 'временные ПЗ')}`, bebida.pg)?.total : undefined;
      const efectos = beber(structuredClone(p), fijo.o.nombre, p.nombre, tragosBebidos, pg);
      upd((x) => { beber(x, fijo.o.nombre, p.nombre, tragosBebidos, pg); });
      registrarUso(`ha bebido ${fijo.o.nombre} (${r.gastado ?? '1 uso'})${efectos.length ? `: ${efectos.join(', ')}` : ''}`);
      setExtra(efectos.length ? [L(`Efectos: ${efectos.join(', ')}.`, efectos.join(', '))] : []);
      setRes(r);
      return;
    }
    const mas: string[] = [];
    const companero = companeros.find((c) => c.id === objetivo);
    if (sobreOtro && !yoMismo && !dados.cura && !dados.temporales) mas.push(L(`Se lo das a ${companero?.nombre ?? 'otra criatura'}: el efecto es para quien lo recibe.`, `Применено к ${companero?.nombre ?? 'другому существу'}.`));
    /** Para el historial de tiradas (v1.3): «ha usado Poción de curación (1 uso): cura 9». */
    const log: string[] = [];
    if (a.lanzar) mas.push(L('El recipiente se rompe al lanzarlo: no se pregunta nada.', 'Сосуд разбивается при броске.'));
    if (dados.cura) {
      const t = tirar(`${fijo.o.nombre}: ${L('curación', 'лечение')}`, dados.cura);
      if (t) {
        if (yoMismo) {
          upd((x: Personaje) => { const antes = x.pg.actual; x.pg.actual = Math.min(x.pg.max, Math.max(0, x.pg.actual) + t.total); if (antes <= 0 && x.pg.actual > 0) x.estados = estadosPorVida(x.estados, x.pg.actual, false, x.pg.max); });
          log.push(`cura ${t.total}`);
          mas.push(L(`Recuperas ${t.total} puntos de golpe.`, `Ты восстанавливаешь ${t.total} ПЗ.`));
        } else if (companero) {
          log.push(`cura ${t.total} a ${companero.nombre}`);
          mas.push(L(`${companero.nombre} recupera ${t.total} puntos de golpe.`, `${companero.nombre} восстанавливает ${t.total} ПЗ.`));
          curarOtro(companero.id, t.total).catch((e) => alert(L(`No se pudo curar a ${companero.nombre}: ${(e as Error).message}`, `Не удалось вылечить: ${(e as Error).message}`)));
        } else { log.push(`cura ${t.total} a otra criatura`); mas.push(L(`La otra criatura recupera ${t.total} puntos de golpe.`, `Другое существо восстанавливает ${t.total} ПЗ.`)); }
      }
    }
    if (dados.temporales) {
      const t = tirar(`${fijo.o.nombre}: ${L('PG temporales', 'временные ПЗ')}`, dados.temporales);
      if (t && companero) { log.push(`${t.total} PG temporales a ${companero.nombre}`); curarOtro(companero.id, 0, t.total).catch((e) => alert((e as Error).message)); mas.push(L(`${companero.nombre} gana ${t.total} PG temporales.`, `${companero.nombre}: +${t.total} врем. ПЗ.`)); }
      else if (t && !yoMismo) { log.push(`${t.total} PG temporales a otra criatura`); mas.push(L(`La otra criatura gana ${t.total} PG temporales.`, `+${t.total} врем. ПЗ.`)); }
      else if (t) { log.push(`${t.total} PG temporales`); upd((x: Personaje) => { x.pg.temp = Math.max(x.pg.temp ?? 0, t.total); }); mas.push(L(`Ganas ${t.total} puntos de golpe temporales (1 hora; no se suman a los que ya tengas: se queda el mayor).`, `+${t.total} временных ПЗ.`)); }
    }
    if (untar) {
      upd((x) => { untarEn(x, destino, a, fijo.o.nombre); });
      const d = armas.find((y) => y.id === destino);
      mas.push(L(`Untado en ${d ? td(d.nombre) : 'el arma'}: se suma solo al daño en Combate. Quítalo allí cuando pase el minuto.`, `Нанесено на ${d ? td(d.nombre) : 'оружие'}.`));
    }
    if (prueba && it) {
      const ap = atributoDePrueba(prueba);
      const avisos = [
        ...(competenteHerramienta(p, it) ? [L(`Ventaja: eres competente con ${td(it.nombre)}.`, `Преимущество: владение ${td(it.nombre)}.`)] : []),
        ...(estaDesafinado(it) ? [L('Desventaja: el instrumento está desafinado.', 'Помеха: инструмент расстроен.')] : []),
        ...(ap ? avisosTirada(p, 'habilidad', ap.atr, ap.habilidad) : []),
      ];
      tirarD20(`${td(it.nombre)}: ${a.nombre} (${prueba})`, modPrueba(p, prueba), avisos, undefined, 'habilidad');
    }
    if (prueba) log.push(`prueba de ${prueba}`);
    if (untar) { const d = armas.find((y) => y.id === destino); if (d) log.push(`untado en ${d.nombre}`); }
    if (sobreOtro && !yoMismo && !dados.cura && !dados.temporales) log.push(`sobre ${companero?.nombre ?? 'otra criatura'}`);
    if (r.gastado || a.gasta) registrarUso(`ha usado ${fijo.o.nombre}${r.gastado ? ` (${r.gastado})` : ''}${log.length ? `: ${log.join(', ')}` : ''}`);
    setExtra(mas);
    setRes(r);
  };
  const pruebas = a.pruebas ?? [];
  return (
    <Modal titulo={titulo} onClose={onClose} pie={pruebas.length ? undefined : <button className="btn primario" disabled={!!bloqueo} onClick={() => confirmar()}>{a.nombre.length < 30 ? a.nombre : L('Usar', 'Использовать')}</button>}>
      {fijo.acciones.length > 1 && <button className="btn enlace" onClick={() => setAcc(null)}>← {L('Otra acción', 'Другое действие')}</button>}
      {a.texto && <p>{a.texto}</p>}
      {bloqueo && <p className="aviso-rojo">⛔ {bloqueo}</p>}
      <div className="nota">
        <strong>{L('Lo que cuesta', 'Сколько стоит')}</strong>
        <ul>{coste.partes.map((t, i) => <li key={i}>{t}</li>)}</ul>
        {coste.resumen && <p><strong>{coste.resumen}</strong></p>}
      </div>
      {cd !== null && <p className="nota">{L(`Quien lo sufra hace la TS con CD ${cd}${/CD\s*\d+/.test(a.texto) ? '' : ' (8 + tu Destreza + tu bonificador por competencia)'}.`, `СЛ спасброска: ${cd}.`)}</p>}
      {sobreOtro && <label className="etiqueta"><span>{L('¿Sobre quién?', 'На кого?')}</span>
        <select className="campo" value={objetivo} onChange={(e) => setObjetivo(e.target.value)}>
          <option value="yo">{L('Sobre mí', 'На себя')}{dados.cura ? ` (${dados.cura})` : ''}</option>
          {companeros.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          <option value="otra">{L('Otra criatura', 'Другое существо')}</option>
        </select></label>}
      {untar && <label className="etiqueta">{L('¿Dónde lo untas?', 'Куда нанести?')}
        <select className="campo" value={destino} onChange={(e) => setDestino(e.target.value)}>
          <option value="">{L('— Elige —', '— Выбери —')}</option>
          {armas.map((y) => <option key={y.id} value={y.id}>{td(y.nombre)}{y.tipo === 'contenedorMunicion' ? L(' (hasta 3 piezas de munición)', ' (до 3 боеприпасов)') : ''}</option>)}
        </select></label>}
      {untar && armas.length === 0 && <p className="aviso-rojo">⛔ {L('No llevas ningún arma ni contenedor de munición en las manos, el hueco de munición o el cinturón.', 'Нет оружия или контейнера с боеприпасами.')}</p>}
      {pruebas.length > 0 && it && <>
        <p className="nota">{L('Usarla gasta 1 uso. Elige la prueba (característica + tu bonificador por competencia, que en herramientas se suma siempre):', 'Тратит 1 использование. Выбери проверку:')}</p>
        <div className="lista-opciones">{pruebas.map((x) => <button key={x} className="btn primario" disabled={!!bloqueo} onClick={() => confirmar(x)}>🎲 {x} {conSigno(modPrueba(p, x))}{competenteHerramienta(p, it) ? L(' · ventaja', ' · преимущ.') : ''}</button>)}</div>
      </>}
      {a.lanzar && <p className="nota">{L('Al lanzarlo, el recipiente se rompe y se pierde todo su contenido.', 'При броске сосуд разбивается, всё содержимое теряется.')}</p>}
    </Modal>
  );
}

/** Recargar una lámpara o linterna con un frasco de aceite (6 horas). */
export function ModalRecargar({ id, onClose }: { id: string; onClose: () => void }) {
  const { p, upd } = useFicha();
  const frascos = aceitePara(p);
  return (
    <Modal titulo={L('Recargar con aceite', 'Заправить маслом')} onClose={onClose}>
      <p className="nota">{L('Cada uso de aceite (0,25 L) da 3 horas de luz, hasta 6 (un frasco lleva 2 usos). El recipiente vacío se queda donde estaba.', 'Каждое использование масла — 3 часа света, до 6.')}</p>
      {frascos.length === 0 ? <p className="aviso-rojo">⛔ {L('No llevas ningún recipiente con aceite.', 'Нет сосуда с маслом.')}</p>
        : <div className="lista-opciones">{frascos.map((f) => <button key={f.id} className="btn" onClick={() => {
          const err = recargarLampara(structuredClone(p), id, f.id);
          if (err) { alert(err); return; }
          upd((x) => { recargarLampara(x, id, f.id); });
          onClose();
        }}>{td(f.nombre)} · {f.liquido!.usos} {L('usos', 'исп.')}</button>)}</div>}
    </Modal>
  );
}
