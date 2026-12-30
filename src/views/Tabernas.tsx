import { useState } from 'react';
import { useFicha } from './Ficha';
import { Modal } from '../ui';
import { useDados } from '../dice';
import { L } from '../i18n';
import { td } from '../datosRu';
import { cambiarItems, type Alijo } from '../alijos';
import type { Item, Personaje } from '../types';
import { bebidaDe, claseComida, claseReducida, CLASES_COMIDA, malSeVe } from '../estadosBase';
import { beber, comer, comerMalEstado } from '../comidaBebida';
import { factorTamano } from '../campana';
import { comidaDe } from '../usar';
import { pagar, textoPC, valorTotalPC } from '../monedero';
import { registrarUso } from '../tiradasPartida';
import { gastarEnTaberna, nombreTaberna, usoTaberna, usosDisponibles } from '../tabernas';

const simular = <T,>(p: Personaje, f: (x: Personaje) => T): T => f(structuredClone(p));

/** Lo que se gasta y se paga al usar un objeto de la taberna (en la taberna se cuenta como si fuera un descanso). */
function calculo(p: Personaje, it: Item) {
  const c = calculoBase(p, it);
  return (it.gratis ?? 0) >= 1 ? { ...c, total: 0, gratis: true } : { ...c, gratis: false };
}
function calculoBase(p: Personaje, it: Item) {
  const u = usoTaberna(it);
  if (u.tipo === 'bebida') {
    const b = bebidaDe(u.nombre);
    const tragos = b && b.grado === 0 ? 2 : 1; // sin alcohol, durante un descanso se beben 2 usos
    const g = tragos * factorTamano(p.tamano); // Pequeña: la mitad de cada uso; Grande: el doble
    return { u, g, toca: g, tragos, total: Math.ceil(u.precioUso * g - 1e-9), texto: L(`${g} ${g === 1 ? 'uso' : 'usos'}`, `${g} исп.`) };
  }
  if (u.tipo === 'comida') {
    const toca = factorTamano(p.tamano);
    const g = Math.min(toca, usosDisponibles(it)); // si queda menos, se come lo que hay (alimenta menos)
    return { u, g, toca, tragos: 0, total: Math.ceil(u.precioComida * g - 1e-9), texto: g === 1 ? L('1 comida', '1 приём пищи') : g < 1 ? L('media comida (Pequeño)', 'полпорции') : L(`${g} comidas (${g === 4 ? 'Gargantuesca' : 'Grande'})`, `${g} порции`) };
  }
  return { u, g: 1, toca: 1, tragos: 0, total: u.precio, texto: L('1 unidad', '1 шт.') };
}

/** En el inventario del jugador: las tabernas que el máster le enseña. Se usa lo de allí sin cogerlo, pagando. */
export function SeccionTabernas({ tabernas, onCambio }: { tabernas: Alijo[]; onCambio: () => void }) {
  const { p, ajeno } = useFicha();
  const [usando, setUsando] = useState<{ a: Alijo; it: Item } | null>(null);
  return <>
    <h4 className="titulo-alijo">🍺 {L('Tabernas', 'Таверны')}</h4>
    <p className="nota pequena">{L('Usa lo que hay allí mismo, sin cogerlo: pagas el producto y cuenta como si estuvieras en un descanso.', 'Используй на месте, не забирая: платишь за продукт; считается отдыхом.')}</p>
    {tabernas.map((a) => (
      <div key={a.id} className="alijo">
        <div className="cab-alijo"><strong>🍺 {nombreTaberna(a) || L('Taberna', 'Таверна')}</strong></div>
        {a.items.length === 0 ? <p className="vacio">{L('No hay nada.', 'Пусто.')}</p> : (
          <ul className="lista-suelo-master">{a.items.map((it) => {
            const c = calculo(p, it);
            const hay = usosDisponibles(it);
            return (
              <li key={it.id}>
                <div className="sm-nombre"><strong>{td(it.nombre)}</strong>
                  <small className="nota pequena">{c.gratis ? `🎁 ${L(`gratis (quedan ${it.gratis})`, `бесплатно (${it.gratis})`)}` : c.total > 0 ? textoPC(c.total) : L('gratis', 'бесплатно')} · {c.texto}{Number.isFinite(hay) ? ` · ${L('quedan', 'осталось')} ${Math.floor(hay * 10) / 10}` : ''}</small>
                </div>
                {!ajeno && <span className="acciones-fila"><button className="btn pequeno primario" disabled={hay < c.g} onClick={() => setUsando({ a, it })}>{L('Usar', 'Использовать')}</button></span>}
              </li>
            );
          })}</ul>
        )}
      </div>
    ))}
    {usando && <ModalUsarTaberna a={usando.a} it={usando.it} onClose={() => setUsando(null)} onCambio={onCambio} />}
  </>;
}

function ModalUsarTaberna({ a, it, onClose, onCambio }: { a: Alijo; it: Item; onClose: () => void; onCambio: () => void }) {
  const { p, upd } = useFicha();
  const { tirar } = useDados();
  const [hecho, setHecho] = useState<string[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const c = calculo(p, it);
  const comida = c.u.tipo === 'comida' ? comidaDe(it) : null;
  const llega = c.gratis || c.total <= 0 || !!simular(p, (x) => pagar(x, c.total));
  const usar = async () => {
    if (!llega) return;
    setOcupado(true);
    // 1) Gasta las existencias de la taberna (si otro lo ha gastado antes, no se cobra).
    let habia = false;
    let gratis = false;
    try {
      await cambiarItems(a.id, (l) => l.flatMap((x) => {
        if (x.id !== it.id) return [x];
        habia = usosDisponibles(x) >= c.g - 1e-9;
        if (!habia) return [x];
        const y = gastarEnTaberna(x, c.g);
        if (!y) return [];
        // Consumición gratis: se gasta una aunque el precio haya cambiado mientras tanto.
        if ((x.gratis ?? 0) >= 1) { gratis = true; const z = { ...y }; if (x.gratis! > 1) z.gratis = x.gratis! - 1; else delete z.gratis; return [z]; }
        return [y];
      }));
    } catch (e) { alert((e as Error).message); setOcupado(false); return; }
    window.dispatchEvent(new Event('alijos-cambio'));
    onCambio();
    if (!habia) { alert(L('Ya no queda.', 'Уже закончилось.')); setOcupado(false); onClose(); return; }
    // 2) Paga y aplica el efecto en la hoja.
    const lineas: string[] = [];
    const total = gratis ? 0 : calculoBase(p, it).total;
    if (gratis) lineas.push(L('🎁 Invita la casa (o un compañero): no pagas nada.', '🎁 Угощение: бесплатно.'));
    if (total > 0) lineas.push(L(`Pagas ${textoPC(total)}.`, `Ты платишь ${textoPC(total)}.`));
    if (c.u.tipo === 'bebida') {
      const b = bebidaDe(c.u.nombre);
      const pg = b?.pg ? tirar(`${c.u.nombre}: ${L('Vigorizado (PG temporales)', 'временные ПЗ')}`, b.pg)?.total : undefined;
      const nombre = c.u.nombre;
      const ef = beber(structuredClone(p), nombre, p.nombre, c.tragos, pg);
      upd((x) => { if (total > 0) pagar(x, total); beber(x, nombre, p.nombre, c.tragos, pg); });
      registrarUso(`ha bebido ${nombre} en ${nombreTaberna(a)} (${c.texto})${total > 0 ? ` y ha pagado ${textoPC(total)}` : ''}${ef.length ? `: ${ef.join(', ')}` : ''}`);
      if (ef.length) lineas.push(L(`Efectos: ${ef.join(', ')}.`, ef.join(', ')));
    } else if (comida) {
      const clase = claseReducida(claseComida(comida.clase) ?? 'comun', c.toca, c.g);
      const hacer = (x: Personaje) => (comida.diasMal ? comerMalEstado(x, it.nombre, p.nombre, comida.diasMal) : clase ? comer(x, it.nombre, clase) : `ha comido ${it.nombre} (${c.g} de ${c.toca}): no le alimenta`);
      const texto = hacer(structuredClone(p));
      upd((x) => { if (total > 0) pagar(x, total); hacer(x); });
      registrarUso(`${comida.diasMal && !malSeVe(comida.diasMal) ? `${texto} (día ${comida.diasMal} en mal estado: el jugador no lo sabe)` : texto} en ${nombreTaberna(a)}${total > 0 ? ` y ha pagado ${textoPC(total)}` : ''}`);
      lineas.push(comida.diasMal ? (malSeVe(comida.diasMal) ? L('Le sale al DM la TS de CON (Superada o Fallada).', 'Мастер решит спасбросок ТЕЛ.') : L(`Te has comido ${td(it.nombre)}.`, `Съедено: ${td(it.nombre)}.`)) : clase ? L(`Estado: ${CLASES_COMIDA[clase].estado}${c.g < c.toca ? ' (era menos de lo que te toca)' : ''}.`, CLASES_COMIDA[clase].estado) : L('Era muy poco: no te ha alimentado.', 'Слишком мало: не насытило.'));
    } else {
      upd((x) => { if (total > 0) pagar(x, total); });
      registrarUso(`ha usado ${it.nombre} en ${nombreTaberna(a)}${total > 0 ? ` y ha pagado ${textoPC(total)}` : ''}`);
      lineas.push(L(`Has usado ${td(it.nombre)}.`, `Использовано: ${td(it.nombre)}.`));
    }
    setHecho(lineas);
    setOcupado(false);
  };
  const titulo = `🍺 ${td(it.nombre)}`;
  if (hecho) return (
    <Modal titulo={titulo} onClose={onClose} pie={<button className="btn primario" onClick={onClose}>{L('Hecho', 'Готово')}</button>}>
      <ul className="lista-resultado">{hecho.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </Modal>
  );
  return (
    <Modal titulo={titulo} onClose={onClose}
      pie={<button className="btn primario" disabled={!llega || ocupado} onClick={usar}>{c.total > 0 ? L(`Usar por ${textoPC(c.total)}`, `Использовать за ${textoPC(c.total)}`) : L('Usar', 'Использовать')}</button>}>
      {it.descripcion && <p>{it.descripcion}</p>}
      <p className="nota">{L(`Gastas ${c.texto} de la taberna, sin cogerlo. Cuenta como si estuvieras en un descanso.`, `Тратится ${c.texto}; считается отдыхом.`)}</p>
      {!llega && <p className="aviso-rojo">⛔ {L(`No te llega: cuesta ${textoPC(c.total)} y llevas ${textoPC(valorTotalPC(p))}.`, `Не хватает: ${textoPC(c.total)}.`)}</p>}
    </Modal>
  );
}
