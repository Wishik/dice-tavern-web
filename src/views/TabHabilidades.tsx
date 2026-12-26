import { gastarVentaja, lineasSalvacion, type Ventaja } from '../comidaBebida';
import { dadosEn } from '../bonos';
import { useFicha } from './Ficha';
import { Check, PuntoRojo, Seccion } from '../ui';
import { useDados } from '../dice';
import { compSalvacionAuto, HABILIDADES, avisosTirada, gastarUnUso, textoBonos, bonosManoEn, claseTemporal, temporalesEn, conDados, conSigno, textoMod, desgloseHabilidad, desgloseSalvacion, idHabilidad, valorHabilidad, valorSalvacion } from '../rules';
import { compObjetoSalv } from '../bonosObjetos';
import { ModalDesglose } from './Desglose';
import { ATRIBUTOS, NOMBRE_ATRIBUTO, type Atributo } from '../types';
import { buscarClase } from '../avisos';
import { bonoHabilidad, bonoSalvacion } from '../bonos';
import { anotarOrden, habilidadesTrasfondo, limitesHabilidades, sobrantes } from '../limitesHabilidades';
import { createContext, useContext, useState } from 'react';
import { L, T, RU_ATRIBUTOS, RU_CLASES, RU_HABILIDADES, RU_NOMBRE_ATRIBUTO } from '../i18n';

const DeMas = createContext<{ comp: Set<string>; pericia: Set<string> }>({ comp: new Set(), pericia: new Set() });
const AbrirDesglose = createContext<(d: string) => void>(() => {});

/** Botón pequeño con la suma de los bonus a mano (o ＋ si no hay): abre el desglose. */
/** Poner o quitar competencias y pericias solo en modo editar (hoja desbloqueada). */
function sinEditar(cerrado: boolean) {
  if (cerrado) alert(L('Para poner o quitar competencias y pericias, desbloquea la hoja con el candado de la lista de personajes (modo editar).', 'Чтобы ставить или убирать владения и компетентность, разблокируй лист замком в списке персонажей.'));
  return cerrado;
}

function BotonBonus({ donde }: { donde: string }) {
  const { p } = useFicha();
  const abrir = useContext(AbrirDesglose);
  const l = bonosManoEn(p, donde);
  const suma = l.reduce((s, b) => s + (b.valor || 0), 0);
  const dd = l.map((b) => b.dado).filter(Boolean) as string[];
  const texto = textoBonos(suma, dd);
  return <button type="button" className={`bonus-mano ${l.length ? 'con' : ''} ${claseTemporal(temporalesEn(p, donde).slice(0, l.length))}`} onClick={() => abrir(donde)} title={L('De dónde sale y bonus a mano', 'Откуда и свои бонусы')}>{l.length ? texto : '＋'}</button>;
}

const GRUPOS = [['cognitivas', 'Habilidades cognitivas', 'Умственные навыки'], ['fisicas', 'Habilidades físicas', 'Физические навыки'], ['sociales', 'Habilidades sociales', 'Социальные навыки']] as const;

export function TabHabilidades() {
  const { p, upd, clases, trasfondos, avisos, bloqueado, ajeno } = useFicha();
  const { tirarD20 } = useDados();
  const clase = buscarClase(clases, p.clase);
  const sugeridas = new Set<string>();
  if (clase) (clase.atributos.habilidades.includes('*') ? HABILIDADES.map((h) => h.id) : clase.atributos.habilidades.map((h) => idHabilidad(h)).filter(Boolean) as string[]).forEach((x) => sugeridas.add(x));
  const marcadasComp = Object.entries(p.habilidades).filter(([, h]) => h.comp).map(([id]) => id);
  const marcadasPer = Object.entries(p.habilidades).filter(([, h]) => h.pericia).map(([id]) => id);
  const nComp = marcadasComp.length;
  const nPericia = marcadasPer.length;
  const lim = limitesHabilidades(p, clase, trasfondos);
  const esperadas = lim.comp;
  const periciasEsperadas = lim.pericia;
  const deTrasfondo = habilidadesTrasfondo(p, trasfondos);
  const prioridad = [...deTrasfondo, ...sugeridas];
  const deMas = { comp: clase ? sobrantes(marcadasComp, esperadas, p.ordenHabilidades?.comp, prioridad) : new Set<string>(), pericia: clase ? sobrantes(marcadasPer, periciasEsperadas, p.ordenHabilidades?.pericia, prioridad) : new Set<string>() };
  const flexibles = lim.fuentes.filter((x) => x.flexible).map((x) => x.es);
  const [desglose, setDesglose] = useState<string | null>(null);
  const tituloDesglose = (d: string) => {
    const [t, id] = d.split(':');
    if (t === 'salv') return L(`Salvación de ${NOMBRE_ATRIBUTO[id as Atributo]}`, `Спасбросок: ${T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[id as Atributo])}`);
    const h = HABILIDADES.find((x) => x.id === id)!;
    return T(RU_HABILIDADES, h.id) === h.id ? h.nombre : T(RU_HABILIDADES, h.id);
  };

  return (
    <AbrirDesglose.Provider value={setDesglose}>
    <div className="tab">
      <Seccion titulo="Límites">
        {!clase ? <p className="nota">{L('Elige tu clase en la pestaña Personaje para ver cuántas competencias te tocan.', 'Выбери класс на вкладке «Персонаж», чтобы увидеть, сколько владений положено.')}</p> : (
          <ul className="limites">
            <li className={nComp > esperadas ? 'pasado' : nComp < esperadas ? 'falta' : 'ok'}>
              <span>{L('Competencias', 'Владения')}</span><strong>{nComp} / {esperadas}</strong>
              <small>{lim.fuentes.filter((x) => x.comp > 0).map((x) => `${x.comp >= 18 ? L('todas', 'все') : x.comp} ${x === lim.fuentes[0] && clase ? T(RU_CLASES, p.clase) : L(x.es, x.ru)}`).join(' + ')}{nComp > esperadas && <> · <b className="error">{L(`${nComp - esperadas} de más`, `лишних: ${nComp - esperadas}`)}</b></>}{avisos.habilidades > 0 && <> · <PuntoRojo /> {L('te faltan', 'не хватает')} {avisos.habilidades}</>}</small>
            </li>
            {periciasEsperadas > 0 && (
              <li className={nPericia > periciasEsperadas ? 'pasado' : nPericia < periciasEsperadas ? 'falta' : 'ok'}>
                <span>{L('Pericias', 'Компетентность')}</span><strong>{nPericia} / {periciasEsperadas}</strong>
                <small>{lim.fuentes.filter((x) => x.pericia > 0 || x.flexible).map((x) => `${x.pericia || x.comp} ${L(x.es, x.ru)}`).join(' + ')}{nPericia > periciasEsperadas && <> · <b className="error">{L(`${nPericia - periciasEsperadas} de más`, `лишних: ${nPericia - periciasEsperadas}`)}</b></>}{nPericia < periciasEsperadas && <> · <PuntoRojo /> {L('te faltan', 'не хватает')} {periciasEsperadas - nPericia}</>}</small>
              </li>
            )}
          </ul>
        )}
        {clase && <p className="nota pequena">{L('◆ = habilidades que ofrece tu clase. Las que pasan del límite salen en rojo (⚠). Las competencias fijas de tu raza (★) no cuentan: ya se suman solas.', '◆ = навыки, которые даёт твой класс. Всё, что сверх лимита, отмечено красным (⚠). Фиксированные владения от расы (★) не считаются: они уже прибавлены сами.')}{flexibles.length > 0 && L(` ${flexibles.join(', ')}: competencia o, si ya la tienes, pericia (cuenta en los dos límites).`, ` ${flexibles.join(', ')}: владение или, если уже есть, компетентность (учтено в обоих лимитах).`)}</p>}
      </Seccion>
      <DeMas.Provider value={deMas}>
      <div className="fila-2-tarjetas">
        <div>{GRUPOS.slice(0, 1).map(([g, t, tru]) => <Grupo key={g} grupo={g} titulo={L(t, tru)} sugeridas={sugeridas} />)}</div>
        <div>{GRUPOS.slice(1).map(([g, t, tru]) => <Grupo key={g} grupo={g} titulo={L(t, tru)} sugeridas={sugeridas} />)}</div>
      </div>
      </DeMas.Provider>
      <p className="nota">{L('C = competencia, P = pericia. El botón ＋ junto al número enseña de dónde sale y deja añadir, cambiar o quitar bonus a mano (✎). Si hay bonus a mano u objetos, el número sale en verde si sube, en rojo si baja y en naranja si se compensan. Los bonos de raza y dotes ya se suman solos: no los repitas.', 'В = владение, К = компетентность. Кнопка ＋ рядом с числом показывает, из чего оно складывается, и позволяет добавить, изменить или убрать свои бонусы (✎). Если есть свои бонусы, число зелёное. Бонусы расы и черт уже прибавлены сами: не дублируй их.')}</p>
      {desglose && <ModalDesglose dados unUso donde={desglose} titulo={tituloDesglose(desglose)} conSignoTotal onClose={() => setDesglose(null)}
        textoTotal={(q) => { const [t, id] = desglose.split(':'); const v = t === 'salv' ? valorSalvacion(q, id as Atributo) : valorHabilidad(q, id); return String(textoMod(conDados(v, dadosEn(q, desglose)))); }}
        calcular={(q) => { const [t, id] = desglose.split(':'); const lineas = t === 'salv' ? desgloseSalvacion(q, id as Atributo) : desgloseHabilidad(q, id); return { lineas, total: lineas.reduce((s, x) => s + x.valor, 0) }; }}
        nota={L('Competencia y pericia se marcan con las casillas C y P.', 'Владение и компетентность отмечаются галочками В и К.')} />}
    </div>
    </AbrirDesglose.Provider>
  );
}

function Grupo({ grupo, titulo, sugeridas }: { grupo: string; titulo: string; sugeridas: Set<string> }) {
  const { p, upd, bloqueado, ajeno } = useFicha();
  const { tirarD20 } = useDados();
  const deMas = useContext(DeMas);
  const orden = (x: { ordenHabilidades?: { comp: string[]; pericia: string[] } }, id: string, comp?: boolean, pericia?: boolean) => {
    const o = x.ordenHabilidades ?? { comp: [], pericia: [] };
    x.ordenHabilidades = { comp: comp === undefined ? o.comp : anotarOrden(o.comp, id, comp), pericia: pericia === undefined ? o.pericia : anotarOrden(o.pericia, id, pericia) };
  };
  return (
    <Seccion titulo={titulo}>
      <div className="cab-cp"><span>{L('C', 'В')}</span><span>{L('P', 'К')}</span></div>
      <ul className="lista-tiradas">
        {HABILIDADES.filter((h) => h.grupo === grupo).map((h) => {
          const st = p.habilidades[h.id];
          const v = valorHabilidad(p, h.id);
          const r = bonoHabilidad(p, h.id, st.comp);
          return (
            <li key={h.id} className={`${r.origen.length ? 'con-rasgo' : ''} ${deMas.comp.has(h.id) || deMas.pericia.has(h.id) ? 'de-mas' : ''}`}>
              <Check valor={st.comp || !!r.comp} clase={deMas.comp.has(h.id) ? 'de-mas' : !st.comp && r.compObjeto ? 'comp-objeto' : !st.comp && r.comp ? 'comp-auto' : ''} titulo={deMas.comp.has(h.id) ? L('Competencia (pasa del límite)', 'Владение (сверх лимита)') : !st.comp && r.comp ? L(`Competencia automática: ${r.origen.join(', ')}`, `Владение автоматически: ${r.origen.join(', ')}`) : 'Competencia'}
                set={() => { const b = !st.comp; if (sinEditar(!!(bloqueado || ajeno))) return; upd((x) => { const quitaP = !b && x.habilidades[h.id].pericia; x.habilidades[h.id].comp = b; if (!b) x.habilidades[h.id].pericia = false; orden(x, h.id, b, quitaP ? false : undefined); }); }} />
              <Check valor={st.pericia || r.periciaObjeto} clase={deMas.pericia.has(h.id) ? 'de-mas' : !st.pericia && r.periciaObjeto ? 'comp-objeto' : ''} titulo={deMas.pericia.has(h.id) ? L('Pericia (pasa del límite)', 'Компетентность (сверх лимита)') : !st.pericia && r.periciaObjeto ? L('Pericia por un objeto equipado', 'Компетентность от надетого предмета') : 'Pericia'}
                set={() => { const b = !st.pericia; if (sinEditar(!!(bloqueado || ajeno))) return; upd((x) => { const ponC = b && !x.habilidades[h.id].comp; x.habilidades[h.id].pericia = b; if (b) x.habilidades[h.id].comp = true; orden(x, h.id, ponC ? true : undefined, b); }); }} />
              <span className="lt-nombre">{T(RU_HABILIDADES, h.id) === h.id ? h.nombre : T(RU_HABILIDADES, h.id)} <small>({T(RU_ATRIBUTOS, h.atributo.slice(0, 3))})</small>{sugeridas.has(h.id) && !st.comp && !r.comp && <span className="sugerida">◆</span>}
                </span>
              <BotonBonus donde={`hab:${h.id}`} />
              <button className={`lt-valor ${claseTemporal(temporalesEn(p, `hab:${h.id}`))}`} onClick={() => tirarD20(T(RU_HABILIDADES, h.id) === h.id ? h.nombre : T(RU_HABILIDADES, h.id), conDados(v, dadosEn(p, `hab:${h.id}`)), [...r.notas, ...avisosTirada(p, 'habilidad', h.atributo, h.id)], () => upd((x) => gastarUnUso(x, [`hab:${h.id}`])), 'habilidad')}>{textoMod(conDados(v, dadosEn(p, `hab:${h.id}`)))}</button>
            </li>
          );
        })}
      </ul>
    </Seccion>
  );
}

/** Tiradas de salvación (y contra la muerte). Desde el 18-dic van en la pestaña Combate (Катя), entre «Otros ataques» y «Suelo». */
export function SeccionSalvaciones() {
  const { p, upd, bloqueado, ajeno } = useFicha();
  const { tirarD20 } = useDados();
  const [desglose, setDesglose] = useState<string | null>(null);
  return (
    <AbrirDesglose.Provider value={setDesglose}>
      <Seccion titulo="Tiradas de salvación">
        <ul className="lista-tiradas">
          {ATRIBUTOS.map((a) => {
            const v = valorSalvacion(p, a);
            return (
              <li key={a}>
                {(() => {
                  const auto = compSalvacionAuto(p, a), obj = compObjetoSalv(p, a);
                  const extra = !p.salvaciones[a].comp && (auto || obj.length);
                  return <Check valor={p.salvaciones[a].comp || !!extra} clase={!p.salvaciones[a].comp && !auto && obj.length ? 'comp-objeto' : extra ? 'comp-auto' : ''}
                    titulo={!p.salvaciones[a].comp && !auto && obj.length ? L(`Competencia por ${obj.join(', ')} (equipado)`, `Владение от ${obj.join(', ')} (надет)`) : auto && !p.salvaciones[a].comp ? L(`Competencia automática: ${auto}`, `Владение автоматически: ${auto}`) : 'Competencia'}
                    set={() => { const b = !p.salvaciones[a].comp; if (sinEditar(!!(bloqueado || ajeno))) return; upd((x) => { x.salvaciones[a].comp = b; }); }} />;
                })()}
                <span className="lt-nombre">{T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a])}</span>
                <BotonBonus donde={`salv:${a}`} />
                <button className={`lt-valor ${claseTemporal(temporalesEn(p, `salv:${a}`))}`} onClick={() => tirarD20(L(`Salvación de ${NOMBRE_ATRIBUTO[a]}`, `Спасбросок: ${T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a])}`), conDados(v, dadosEn(p, `salv:${a}`)), avisosTirada(p, 'salvacion', a), () => upd((x) => { gastarUnUso(x, [`salv:${a}`]); if (a === 'SAB' || a === 'CAR') gastarVentaja(x, a as Ventaja); }), 'salvacion')}>{textoMod(conDados(v, dadosEn(p, `salv:${a}`)))}</button>
              </li>
            );
          })}
          {lineasSalvacion(p).map((l) => {
            const v = valorSalvacion(p, l.atr);
            return (
              <li key={l.id} className="linea-ventaja">
                <span />
                <span className="lt-nombre">{l.texto} <small>· {L('ventaja', 'преимущество')}: {l.por}</small></span>
                <span />
                <button className="lt-valor" onClick={() => tirarD20(l.texto, conDados(v, dadosEn(p, `salv:${l.atr}`)), [L(`Ventaja: ${l.por} (se gasta con esta tirada).`, `Преимущество: ${l.por}.`), ...avisosTirada(p, 'salvacion', l.atr)], () => upd((x) => { gastarUnUso(x, [`salv:${l.atr}`]); gastarVentaja(x, l.id); }), 'salvacion')}>{textoMod(conDados(v, dadosEn(p, `salv:${l.atr}`)))}</button>
              </li>
            );
          })}
        </ul>
        <div className="muerte">
          <span>{L('Contra muerte', 'От смерти')}</span>
          <div className="fila-muerte">
            {[0, 1, 2].map((i) => <button key={'e' + i} className={`corazon ${p.muerte.exitos > i ? 'on' : ''}`} onClick={() => upd((x) => { x.muerte.exitos = x.muerte.exitos > i ? i : i + 1; })}>{'\u2665\uFE0E'}</button>)}
          </div>
          <div className="fila-muerte">
            {[0, 1, 2].map((i) => <button key={'f' + i} className={`calavera ${p.muerte.fallos > i ? 'on' : ''}`} onClick={() => upd((x) => { x.muerte.fallos = x.muerte.fallos > i ? i : i + 1; })}>{'\u2620\uFE0E'}</button>)}
          </div>
          <button className="btn" onClick={() => tirarD20(L('Salvación contra muerte', 'Спасбросок от смерти'), 0, [], undefined, 'salvacion')}>{L('Tirar', 'Бросить')}</button>
        </div>
      </Seccion>
      {desglose && <ModalDesglose dados unUso donde={desglose} titulo={L(`Salvación de ${NOMBRE_ATRIBUTO[desglose.split(':')[1] as Atributo]}`, `Спасбросок: ${T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[desglose.split(':')[1] as Atributo])}`)} conSignoTotal onClose={() => setDesglose(null)}
        textoTotal={(q) => String(textoMod(conDados(valorSalvacion(q, desglose.split(':')[1] as Atributo), dadosEn(q, desglose))))}
        calcular={(q) => { const lineas = desgloseSalvacion(q, desglose.split(':')[1] as Atributo); return { lineas, total: lineas.reduce((s, x) => s + x.valor, 0) }; }}
        nota={L('La competencia se marca con la casilla C.', 'Владение отмечается галочкой В.')} />}
    </AbrirDesglose.Provider>
  );
}
