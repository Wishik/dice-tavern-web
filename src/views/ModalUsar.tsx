import { useState } from 'react';
import { useFicha } from './Ficha';
import { Modal } from '../ui';
import { useDados } from '../dice';
import { L } from '../i18n';
import { td } from '../datosRu';
import { estadosPorVida } from '../estados';
import { porId } from '../contenedores';
import type { Personaje } from '../types';
import { accionesDe, aceitePara, aplicarUso, cdDe, comprobarUso, costeAcciones, dadosDe, dejarRecipienteEnSuelo, objetoDeUso, recargarLampara, type AccionUso, type DondeUso, type ResultadoUso } from '../usar';

/** Azar repetible: la misma secuencia para la simulación y para el cambio de verdad. */
function azarFijo() { const v = Array.from({ length: 2000 }, () => Math.random()); return () => { let i = 0; return () => v[i++ % v.length]; }; }

/** Botón Usar: elegir la acción, ver lo que cuesta y confirmarla; la app tira y aplica el gasto. */
export function ModalUsar({ id, donde, onClose }: { id: string; donde: DondeUso; onClose: () => void }) {
  const { p, upd } = useFicha();
  const { tirar } = useDados();
  const it = porId(p, id);
  const [acc, setAcc] = useState<AccionUso | null>(null);
  const [yoMismo, setYoMismo] = useState(true);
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
  const cd = cdDe(p, a);

  // 3) Resultado.
  if (res) {
    const vacio = res.recipienteVacio && !vacioHecho;
    return (
      <Modal titulo={titulo} onClose={onClose} pie={vacio ? undefined : <button className="btn primario" onClick={onClose}>{L('Hecho', 'Готово')}</button>}>
        <ul className="lista-resultado">{[...res.lineas, ...extra].map((t, i) => <li key={i}>{t}</li>)}</ul>
        {dados.dano && <button className="btn" onClick={() => tirar(`${fijo.o.nombre}: ${L('daño', 'урон')}`, dados.dano!.formula, 'normal', 'combate', [{ formula: dados.dano!.formula, tipo: dados.dano!.tipo }])}>🎲 {L(`Daño si falla: ${dados.dano.formula} ${dados.dano.tipo}`, `Урон при провале: ${dados.dano.formula}`)}</button>}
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
  const bloqueo = it ? comprobarUso(p, it, a) : L('El objeto ya no está.', 'Предмета уже нет.');
  const coste = costeAcciones(fijo.item, a, donde);
  const confirmar = () => {
    const az = azarFijo();
    const r = aplicarUso(structuredClone(p), id, a, az());
    upd((x) => { aplicarUso(x, id, a, az()); });
    const mas: string[] = [];
    if (a.lanzar) mas.push(L('El recipiente se rompe al lanzarlo: no se pregunta nada.', 'Сосуд разбивается при броске.'));
    if (dados.cura) {
      const t = tirar(`${fijo.o.nombre}: ${L('curación', 'лечение')}`, dados.cura);
      if (t) {
        if (yoMismo) {
          upd((x: Personaje) => { const antes = x.pg.actual; x.pg.actual = Math.min(x.pg.max, Math.max(0, x.pg.actual) + t.total); if (antes <= 0 && x.pg.actual > 0) x.estados = estadosPorVida(x.estados, x.pg.actual, false); });
          mas.push(L(`Recuperas ${t.total} puntos de golpe.`, `Ты восстанавливаешь ${t.total} ПЗ.`));
        } else mas.push(L(`La otra criatura recupera ${t.total} puntos de golpe.`, `Другое существо восстанавливает ${t.total} ПЗ.`));
      }
    }
    if (dados.temporales) {
      const t = tirar(`${fijo.o.nombre}: ${L('PG temporales', 'временные ПЗ')}`, dados.temporales);
      if (t) { upd((x: Personaje) => { x.pg.temp = Math.max(x.pg.temp ?? 0, t.total); }); mas.push(L(`Ganas ${t.total} puntos de golpe temporales (1 hora; no se suman a los que ya tengas: se queda el mayor).`, `+${t.total} временных ПЗ.`)); }
    }
    setExtra(mas);
    setRes(r);
  };
  return (
    <Modal titulo={titulo} onClose={onClose} pie={<button className="btn primario" disabled={!!bloqueo} onClick={confirmar}>{a.nombre.length < 30 ? a.nombre : L('Usar', 'Использовать')}</button>}>
      {fijo.acciones.length > 1 && <button className="btn enlace" onClick={() => setAcc(null)}>← {L('Otra acción', 'Другое действие')}</button>}
      {a.texto && <p>{a.texto}</p>}
      {bloqueo && <p className="aviso-rojo">⛔ {bloqueo}</p>}
      <div className="nota">
        <strong>{L('Lo que cuesta', 'Сколько стоит')}</strong>
        <ul>{coste.partes.map((t, i) => <li key={i}>{t}</li>)}</ul>
        {coste.resumen && <p><strong>{coste.resumen}</strong></p>}
      </div>
      {cd !== null && <p className="nota">{L(`Quien lo sufra hace la TS con CD ${cd}${/CD\s*\d+/.test(a.texto) ? '' : ' (8 + tu Destreza + tu bonificador por competencia)'}.`, `СЛ спасброска: ${cd}.`)}</p>}
      {dados.cura && <label className="casilla"><input type="checkbox" checked={yoMismo} onChange={(e) => setYoMismo(e.target.checked)} /> {L(`Me la bebo yo (se suman los PG: ${dados.cura})`, `Пью сам (${dados.cura})`)}</label>}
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
      <p className="nota">{L('Un frasco de aceite (5 dosis) da 6 horas de luz. El frasco vacío se queda donde estaba.', 'Фляга масла (5 доз) — 6 часов света.')}</p>
      {frascos.length === 0 ? <p className="aviso-rojo">⛔ {L('No llevas ningún recipiente con 5 dosis de aceite.', 'Нет сосуда с 5 дозами масла.')}</p>
        : <div className="lista-opciones">{frascos.map((f) => <button key={f.id} className="btn" onClick={() => {
          const err = recargarLampara(structuredClone(p), id, f.id);
          if (err) { alert(err); return; }
          upd((x) => { recargarLampara(x, id, f.id); });
          onClose();
        }}>{td(f.nombre)} · {f.liquido!.dosis} {L('dosis', 'доз')}</button>)}</div>}
    </Modal>
  );
}
