import { useState } from 'react';
import { useFicha } from './Ficha';
import { calcularCA, car, conSigno, modificador, percepcionPasiva } from '../rules';
import { avisarDanoConcentrado, ChipsEstados, estadosPorVida, muereAhora } from '../estados';
import { Numero, Seccion } from '../ui';
import { Contador } from '../dice';
import { L, RU_ATRIBUTOS, T } from '../i18n';
import { ATRIBUTOS } from '../types';
import { ListaEfectosCar, NuevoEfectoCar } from '../efectosCar';
import { ListaDefensas } from './Defensas';
import { defensasPersonaje } from '../defensas';

/** − [cantidad] + en una fila corta (daño/curar, quitar/devolver maná). */
export function MasMenos({ n, setN, menos, mas, tMenos, tMas }: { n: number; setN: (n: number) => void; menos: () => void; mas: () => void; tMenos: string; tMas: string }) {
  return (
    <div className="mas-menos">
      <button className="btn peligro" disabled={!n} title={tMenos} aria-label={tMenos} onClick={() => { menos(); setN(0); }}>−</button>
      <Numero valor={n} min={0} set={setN} ancho={64} />
      <button className="btn primario" disabled={!n} title={tMas} aria-label={tMas} onClick={() => { mas(); setN(0); }}>+</button>
    </div>
  );
}

/** Lo que el máster puede tocar de la hoja de un jugador: vida, estados e iniciativa (el inventario va en su pestaña). */
export function TabMaster() {
  const { p, upd } = useFicha();
  const [cant, setCant] = useState(0);
  const [cantPm, setCantPm] = useState(0);
  const danar = (n: number) => upd((x) => {
    const antes = x.pg.actual + (x.pg.temp ?? 0);
    let resto = n;
    const t = Math.min(x.pg.temp, resto); x.pg.temp -= t; resto -= t;
    x.pg.actual = Math.max(0, x.pg.actual - resto);
    x.estados = estadosPorVida(x.estados, x.pg.actual, false, x.pg.max);
    avisarDanoConcentrado(x, antes);
  });
  const curar = (n: number) => upd((x) => {
    const antes = x.pg.actual;
    x.pg.actual = Math.min(x.pg.max, Math.max(0, x.pg.actual) + n);
    if (antes <= 0 && x.pg.actual > 0) x.estados = estadosPorVida(x.estados, x.pg.actual, false, x.pg.max);
  });
  return (
    <div className="tab">
      <div className="fila-3-tarjetas">
        <Seccion titulo="PG (vida)" className="pg">
          <div className="pg-actual">
            {/* Vida actual: se escribe a mano (Катя, 18-dic); daño y curación con − n + debajo. */}
            <Numero className="valor-grande pg-editable" valor={p.pg.actual} min={0} max={p.pg.max} ancho={84} set={(n) => upd((x) => { const antes = x.pg.actual + (x.pg.temp ?? 0); x.pg.actual = Math.min(n, x.pg.max); x.estados = estadosPorVida(x.estados, x.pg.actual, false, x.pg.max); avisarDanoConcentrado(x, antes); })} />
            <span className="de">/ {p.pg.max}</span>
          </div>
          <div className="barra-vida"><div style={{ width: `${p.pg.max ? Math.max(0, Math.min(100, (p.pg.actual / p.pg.max) * 100)) : 0}%` }} /></div>
          <MasMenos n={cant} setN={setCant} menos={() => danar(cant)} mas={() => curar(cant)} tMenos={L('Daño', 'Урон')} tMas={L('Curar', 'Лечение')} />
          <p className="nota">{L('Temporales', 'Временные')}: <Numero valor={p.pg.temp} min={0} ancho={60} set={(n) => upd((x) => { x.pg.temp = n; })} /></p>
        </Seccion>
        <Seccion titulo={<>🧿 {L('Resistencias y vulnerabilidades', 'Сопротивления и уязвимости')}</>}>
          <ListaDefensas lista={defensasPersonaje(p)} />
        </Seccion>
        {p.pm.max > 0 && <Seccion titulo={L('Maná', 'Мана')} className="pg mana">
          <div className="pg-actual">
            <Contador valor={p.pm.actual} set={(n) => upd((x) => { x.pm.actual = Math.max(0, Math.min(n, x.pm.max)); })} min={0} max={p.pm.max} />
            <span className="de">/ {p.pm.max}</span>
          </div>
          <div className="barra-vida barra-mana"><div style={{ width: `${Math.max(0, Math.min(100, (p.pm.actual / p.pm.max) * 100))}%` }} /></div>
          <MasMenos n={cantPm} setN={setCantPm} menos={() => upd((x) => { x.pm.actual = Math.max(0, x.pm.actual - cantPm); })} mas={() => upd((x) => { x.pm.actual = Math.min(x.pm.max, x.pm.actual + cantPm); })} tMenos={L('Quitar maná', 'Убрать ману')} tMas={L('Devolver maná', 'Вернуть ману')} />
        </Seccion>}
        <Seccion titulo="Estados" className="ancho-completo">
          <ChipsEstados estados={p.estados} agotamiento={p.agotamiento} detalles={p.estadosDetalle} quien={p.nombre} vacio set={(e, a, d) => upd((x) => { if (muereAhora(x.estados, e)) { x.pg.actual = 0; x.pg.temp = 0; } x.estados = e; x.agotamiento = a; x.estadosDetalle = d; })} />
        </Seccion>
      </div>
      <Seccion titulo={L('Efectos en características y habilidades', 'Эффекты на характеристики и навыки')}>
        <p className="nota">{L('Sube o baja una característica o una habilidad de forma temporal (veneno, maldición, bendición…). El jugador lo verá con tu nota de cómo quitarlo. Se quita solo cuando tú lo quites.', 'Временно понизь или повысь характеристику (яд, проклятие, благословение…). Игрок увидит это вместе с твоей подсказкой, как снять. Снимается только тобой.')}</p>
        <ListaEfectosCar efectos={p.efectosCar} quitar={(id) => upd((x) => { x.efectosCar = (x.efectosCar ?? []).filter((e) => e.id !== id); })} />
        <NuevoEfectoCar onAnadir={(e) => upd((x) => { x.efectosCar = [...(x.efectosCar ?? []), e]; })} />
      </Seccion>
      <Seccion titulo={L('Resumen (solo lectura)', 'Сводка (только просмотр)')}>
        <div className="resumen-master">
          <span>🛡 {L('CA', 'КД')} <strong>{calcularCA(p).total}</strong></span>
          <span>👁 {L('Percepción pasiva', 'Пассивная внимательность')} <strong>{percepcionPasiva(p)}</strong></span>
                    {ATRIBUTOS.map((a) => <span key={a}>{T(RU_ATRIBUTOS, a)} <strong>{car(p, a)}</strong> ({conSigno(modificador(car(p, a)))})</span>)}
        </div>
      </Seccion>
    </div>
  );
}
