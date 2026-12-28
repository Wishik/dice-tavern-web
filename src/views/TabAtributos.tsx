import { useCampana } from '../campana';
import { dadoEnDescanso, previstos } from '../descansosDM';
import { clasesDe, nivelTotal, textoClases } from '../multiclase';
import { dadosEquipo } from '../bonosObjetos';
import { ListaEfectosCar } from '../efectosCar';
import { Bloq, useFicha } from './Ficha';
import { ChipsEstados, estadosPorVida, muereAhora } from '../estados';
import { useState } from 'react';
import { BotonAnadir, Etiqueta, Modal, Numero, Seccion, Texto } from '../ui';
import { Contador, NumeroAlSoltar, useDados } from '../dice';
import { NIVELES_CARGA } from '../huecos';
import { car, carPermanente, CONJUNTO_ESTANDAR, aplicarConjuntoEstandar, avisosIniciativa, avisosTirada, pgExtra, bonoCompetencia, calcularCA, conDados, conSigno, textoMod, desgloseCar, uid, type LineaDesglose, estadoCarga, iniciativa, modificador, percepcionPasiva, pgPorDefecto, valorPrueba, cambiarPgMax, claseTemporal, temporalesCar, temporalesEn } from '../rules';
import { bonoVelocidad, velocidadRasgo } from '../bonos';
import { velocidadesEfectivas } from '../estadosBase';
import { sumaEquipo } from '../bonosObjetos';
import { ATRIBUTOS, NOMBRE_ATRIBUTO, type Atributo, type RecursoExtra } from '../types';
import { buscarClase } from '../avisos';
import { fijarUsados, gruposDG } from '../dadosGolpe';
import { alTirarIniciativa, descansoCorto, descansoLargo, dgRecuperados, extraDadoGolpe, recursosPersonaje, recuperaExtra, resumenCorto } from '../recursos';
import { L, T, RU_CLASES, RU_NOMBRE_ATRIBUTO, idioma } from '../i18n';
import { MAX_DESCANSOS_CORTOS, catalogoRecursos, recordatoriosCorto } from '../descansoCorto';
import { useDatos, type Conjuro } from '../data';
import { ModalDesglose } from './Desglose';
import { SeccionDefensas } from './Defensas';

export function TabAtributos() {
  const { p, upd, clases, razas, bloqueado, ajeno } = useFicha();
  const todosConjuros = useDatos<Conjuro[]>('spells');
  const [corto, setCorto] = useState(false);
  const [anadirRec, setAnadirRec] = useState(false);
  const [editRec, setEditRec] = useState<RecursoExtra | null>(null);
  const cortosQuedan = Math.max(0, MAX_DESCANSOS_CORTOS - (p.descansosCortos ?? 0));
  const { tirarD20, tirar } = useDados();
  const carga = estadoCarga(p);
  const bc = bonoCompetencia(nivelTotal(p));
  const clase = buscarClase(clases, p.clase);
  const dado = clase?.atributos.dadoGolpe ?? '';
  // Multiclase: un grupo por tipo de dado; cada clase da tantos dados como niveles (Катя 28-dic).
  const grupos = gruposDG(p, (c) => buscarClase(clases, c)?.atributos.dadoGolpe);
  const recursos = recursosPersonaje(p, clase);
  const extraDg = extraDadoGolpe(p);
  const pen = carga.penalizacion;
  const vel = bonoVelocidad(p);
  const ajusteVel = (base: number, mult: number, extra = 0) => {
    const b = vel * mult + extra;
    const d = b + pen * mult;
    return (b !== 0 || pen !== 0) && <b className={d < 0 ? 'penal' : 'extra'}> ({[b && `${b > 0 ? '+' : ''}${b} ${L('bonos', 'бонусы')}`, pen && `${pen * mult} ${L('carga', 'груз')}`].filter(Boolean).join(', ')}) = {Math.max(0, base + d)}</b>;
  };
  // Estados que cambian la velocidad (Agarrado/Apresado/Incapacitado = 0; Ralentizado; agotamiento): todas las velocidades.
  const velBase = (() => { const o = (c: 'trepando' | 'nadando' | 'volando', k: 'trepar' | 'nadar' | 'volar') => parseInt(p.velocidad[c], 10) || velocidadRasgo(p, k)?.pies || 0;
    return { [L('andando', 'шагом')]: p.velocidad.andando, [L('corriendo', 'бегом')]: p.velocidad.corriendo, [L('trepando', 'лазая')]: o('trepando', 'trepar'), [L('nadando', 'плавая')]: o('nadando', 'nadar'), [L('volando', 'летая')]: o('volando', 'volar') }; })();
  const velEf = velocidadesEfectivas(velBase, p.estados ?? [], p.estadosDetalle ?? {}, p.agotamiento ?? 0, L);
  const cero = velEf.cero.length > 0;
  /** «→ N» junto a una velocidad cuando un estado o el agotamiento la cambian (vuelve sola al quitarse). */
  const finalVel = (nombre: string) => { const x = velEf.lista.find((v) => v.nombre === nombre); return x && x.final !== x.base ? <b className="penal" title={velEf.motivos.join('; ')}> → {x.final}</b> : null; };
  const [corregir, setCorregir] = useState(false);
  const ca = calcularCA(p);
  const [desglose, setDesglose] = useState<Atributo | 'CA' | null>(null);
  const pgDef = pgPorDefecto(p, dado) + (p.pgExtra ?? 0);
  // Campaña (v1.5): en un descanso corto del DM los dados de golpe dan PG previstos; los descansos de la hoja solo en modo editar.
  const camp = useCampana();
  const activo = !camp.c?.inactivos?.includes(p.id);
  const descCorto = camp.partida && activo && camp.c?.descanso?.tipo === 'corto' ? camp.c.descanso : null;
  const prev = previstos(p, descCorto?.id);
  const sinDescansos = !!camp.partida && bloqueado;
  const tituloSin = L('En la campaña los descansos los lleva el DM. Para descansar desde la hoja, activa el modo editar (lápiz en la lista de personajes).', 'В кампании отдыхами управляет мастер. Чтобы отдыхать из листа, включи режим правки (карандаш в списке персонажей).');

  return (
    <div className="tab">
      <Seccion titulo="Estados" className="seccion-estados">
        <ChipsEstados estados={p.estados} agotamiento={p.agotamiento} detalles={p.estadosDetalle} quien={p.nombre} modCon={modificador(car(p, 'CON'))} temp={{ valor: p.pg.temp ?? 0, set: (n) => upd((x) => { x.pg.temp = n; }) }} vacio set={(e, a, d) => upd((x) => { if (muereAhora(x.estados ?? [], e)) { x.pg.actual = 0; x.pg.temp = 0; } x.estados = e; x.agotamiento = a; x.estadosDetalle = d; })} />
      </Seccion>
      <div className="fila-3-tarjetas">
        <Seccion titulo="PG (vida)" className="pg">
          <div className="pg-actual">
            <Contador editable valor={p.pg.actual} set={(n) => upd((x) => { x.pg.actual = Math.min(n, x.pg.max); x.estados = estadosPorVida(x.estados ?? [], x.pg.actual, false, x.pg.max); })} min={-99} max={p.pg.max} />
            <button className="de enlace-max" disabled={bloqueado} onClick={() => setCorregir(true)} title={L('Corregir máximo', 'Исправить максимум')}>/ {p.pg.max}</button>
          </div>
          {pgExtra(p).length > 0 && <p className="nota pequena centro">{L('Incluye', 'Включая')} {pgExtra(p).map((x) => `+${x.valor} ${x.texto}`).join(', ')}</p>}
          <Etiqueta texto="Temporales"><Numero valor={p.pg.temp} min={0} set={(n) => upd((x) => { x.pg.temp = n; })} /></Etiqueta>
          {corregir && (
            <Modal titulo="Corregir PG máximos" onClose={() => setCorregir(false)}>
              <p className="nota">{L('Los PG máximos suben solos al tirar el dado de golpe al subir de nivel. Cámbialos aquí solo si hay que corregir algo.', 'Максимум хитов растёт сам, когда бросаешь кость хитов при повышении уровня. Меняй здесь, только если нужно что-то исправить.')}</p>
              <Etiqueta texto="PG máximos"><NumeroAlSoltar className="campo numero" valor={p.pg.max} set={(n) => upd((x) => { cambiarPgMax(x, Math.max(1, n)); })} /></Etiqueta>
            </Modal>
          )}
          {!bloqueado && pgDef > 0 && p.nivel === 1 && p.pg.max !== pgDef && (
            <button className="btn enlace pequeno" onClick={() => upd((x) => { cambiarPgMax(x, pgDef); x.pgDefNivel1 = pgDef; })}>↺ {L('Por defecto', 'По умолчанию')}: {pgDef}</button>
          )}
          {descCorto && prev.dados > 0 && <p className="nota pequena centro pg-previstos">❤️ +{prev.pg} {L('PG previstos', 'хитов ожидается')} ({prev.dados} DG) · {L('se suman al terminar el descanso', 'прибавятся в конце отдыха')}</p>}
          <div className="barra-vida"><div style={{ width: `${p.pg.max ? Math.max(0, Math.min(100, (p.pg.actual / p.pg.max) * 100)) : 0}%` }} /></div>
        </Seccion>
        {p.pm.max > 0 && (
          <Seccion titulo="Maná" className="pg mana">
            <div className="pg-actual">
              <Contador valor={p.pm.actual} set={(n) => upd((x) => { x.pm.actual = Math.max(0, Math.min(n, x.pm.max)); })} min={0} max={p.pm.max} />
              <span className="de">/ {p.pm.max}</span>
            </div>
            <div className="barra-vida barra-mana"><div style={{ width: `${Math.max(0, Math.min(100, (p.pm.actual / p.pm.max) * 100))}%` }} /></div>
            <p className="nota pequena centro">{L(`Por ${textoClases(p)}. Se recupera con descanso largo.`, `${textoClases(p)}. Восстанавливается после долгого отдыха.`)}</p>
          </Seccion>
        )}
        <div className="ancho-completo"><SeccionDefensas p={p} upd={upd} /></div>
        <Seccion titulo="Inspiración">
          <div className="fila-inspiracion">
            {[0, 1, 2, 3].map((i) => (
              <button key={i} className={`inspiracion ${p.inspiracion > i ? 'activa' : ''}`} aria-label={`${i + 1}`}
                onClick={() => upd((x) => { x.inspiracion = x.inspiracion === i + 1 ? i : i + 1; })}>✦</button>
            ))}
          </div>
          <p className="nota centro">{p.inspiracion ? L(`${p.inspiracion} de 4`, `${p.inspiracion} из 4`) : L('Sin inspiración', 'Нет вдохновения')}</p>
        </Seccion>
        <Seccion titulo="DG">
          <div className="dg">
            {grupos.map((g) => (
              <span key={g.dado || 'D'} className="grupo-dg">
                <button className="btn dado-pequeno" disabled={!g.dado || !g.quedan} title={L('Gastar un dado de golpe y tirarlo', 'Потратить кость хитов и бросить её')}
                  onClick={() => {
                    if (!g.dado || !g.quedan) return;
                    if (descCorto?.pausa) { alert(L('El descanso corto está en pausa: espera a que el DM lo reanude.', 'Короткий отдых на паузе: подожди, пока мастер его продолжит.')); return; }
                    const t = tirar(L(`Dado de golpe (${g.dado})`, `Кость хитов (${g.dado})`), `1${g.dado}${extraDg ? `+${extraDg}` : ''}`);
                    upd((x) => { fijarUsados(x, grupos, g.dado, g.usados + 1); if (descCorto && t) dadoEnDescanso(x, descCorto.id, t.total, descCorto.comida?.[x.id]); });
                  }}>{g.dado ? `1${g.dado}` : 'D'}</button>
                {bloqueado ? <span>{g.quedan} / {g.total}</span>
                  : <span className="dg-editable"><Numero valor={g.quedan} min={0} max={g.total} set={(n) => upd((x) => { fijarUsados(x, grupos, g.dado, g.total - n); })} /> / {g.total}</span>}
              </span>
            ))}
          </div>
          <div className="fila-botones pequena">
            <button className="btn" disabled={!cortosQuedan || sinDescansos} title={sinDescansos ? tituloSin : cortosQuedan ? '' : L('Ya no quedan descansos cortos: haz un descanso largo.', 'Короткие отдыхи закончились: нужен долгий отдых.')}
              onClick={() => setCorto(true)}>☀️ {L('Descanso corto', 'Короткий отдых')} ({cortosQuedan}/{MAX_DESCANSOS_CORTOS})</button>
            <button className="btn" disabled={sinDescansos} title={sinDescansos ? tituloSin : undefined} onClick={() => {
              const notas = (p.recursosExtra ?? []).filter((r) => recuperaExtra(r) !== 'corto').map((r) => `\n• ${L(r.es, r.ru)}${r.notas ? `: ${r.notas}` : ''}`).join('');
              if (confirm(L(`¿Descanso largo? Recuperas todos los PG y el maná, ${dgRecuperados(p.nivel)} DG, todos los recursos de clase y quitas 1 nivel de agotamiento.`, `Долгий отдых? Восстановятся все хиты и мана, ${dgRecuperados(p.nivel)} КХ, все ресурсы класса, и снимется 1 уровень истощения.`) + (notas ? L('\n\nTus recursos (recupéralos a mano con +):', '\n\nТвои ресурсы (восстанавливай вручную кнопкой +):') + notas : ''))) upd(descansoLargo);
            }}>🌙 {L('Descanso largo', 'Долгий отдых')}</button>
          </div>
          {sinDescansos && <p className="nota pequena">{L('Los descansos los lleva el DM.', 'Отдыхами управляет мастер.')}</p>}
          {descCorto && <p className="nota pequena">{descCorto.pausa ? L('⏸ Descanso corto en pausa.', '⏸ Короткий отдых на паузе.') : L('☀️ Descanso corto en marcha: los DG suman PG previstos.', '☀️ Идёт короткий отдых: КХ дают ожидаемые хиты.')}</p>}
        </Seccion>
      </div>
      {corto && (() => {
        const ru = idioma() === 'ru';
        const auto = resumenCorto(p, clase, ru);
        const extra = recordatoriosCorto(p, razas, todosConjuros, ru, recursosPersonaje(p, clase).filter((r) => !r.extra).map((r) => r.id));
        const notas = (p.recursosExtra ?? []).filter((r) => recuperaExtra(r) !== 'largo');
        return (
          <Modal titulo={L('Descanso corto', 'Короткий отдых')} onClose={() => setCorto(false)}
            pie={<button className="btn primario" onClick={() => { upd((x) => { descansoCorto(x, clase); }); setCorto(false); }}>☀️ {L('Descansar', 'Отдохнуть')}</button>}>
            <p className="nota">{L(`Te quedan ${cortosQuedan} de ${MAX_DESCANSOS_CORTOS} descansos cortos hasta el próximo descanso largo.`, `Осталось ${cortosQuedan} из ${MAX_DESCANSOS_CORTOS} коротких отдыхов до следующего долгого.`)}</p>
            <h4>{L('Se recupera automáticamente', 'Восстановится автоматически')}</h4>
            {auto.length ? <ul>{auto.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="nota">{L('Nada de tu clase o raza.', 'Ничего от класса или расы.')}</p>}
            <p className="nota">{L('Para curarte, toca el dado de golpe (DG).', 'Чтобы лечиться, нажимай на кость хитов (КХ).')}</p>
            {notas.length > 0 && <>
              <h4>{L('Tus recursos', 'Твои ресурсы')}</h4>
              <p className="nota">{L('No se recuperan solos: súbelos a mano con + si te toca.', 'Сами не восстанавливаются: прибавь кнопкой +, если положено.')}</p>
              <ul>{notas.map((r) => <li key={r.id}><b>{L(r.es, r.ru)}</b> ({Math.max(0, r.max - (p.recursosUsados?.[r.id] ?? 0))}/{r.max}){r.notas ? `: ${r.notas}` : ''}</li>)}</ul>
            </>}
            {extra.length > 0 && <>
              <h4>{L('También puedes recuperar', 'Также можно восстановить')}</h4>
              <ul>{extra.map((t) => <li key={t}>{t}</li>)}</ul>
            </>}
          </Modal>
        );
      })()}

      {(p.efectosCar?.length ?? 0) > 0 && (
        <Seccion titulo={L('Efectos del máster', 'Эффекты от мастера')} className="efectos-master">
          <ListaEfectosCar efectos={p.efectosCar} />
          <p className="nota pequena">{L('Ya están sumados en las tiradas. Solo el máster puede quitarlos.', 'Уже учтены в бросках. Снять их может только мастер.')}</p>
        </Seccion>
      )}
      <div className="rejilla-caracteristicas">
        {ATRIBUTOS.map((a) => {
          const ef = car(p, a);
          const perm = carPermanente(p, a);
          // Sin nada sumado ni restado: se edita el número base. Si algo cambia (aunque se compense, p. ej. +1 de raza y −1 temporal), se muestra el total.
          const temp = temporalesCar(p, a);
          const sinCambios = ef === p.caracteristicas[a] && perm === p.caracteristicas[a] && !temp.some((x) => x);
          const m = modificador(ef);
          return (
            <div key={a} className="caracteristica">
              <div className="car-nombre">{T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a])}</div>
              {sinCambios
                ? <Bloq><Numero valor={p.caracteristicas[a]} min={1} max={30} set={(n) => upd((x) => { x.caracteristicas[a] = n; })} className="car-valor" /></Bloq>
                : <button className={`campo car-valor car-cambiado ${ef < perm ? 'debuff' : ef > perm ? 'buff' : claseTemporal(temp) === 'con-mixto' ? 'mixto' : ''}`} onClick={() => setDesglose(a)} title={L(`Base ${p.caracteristicas[a]}: toca para ver de dónde sale`, `База ${p.caracteristicas[a]}: нажми, чтобы посмотреть, откуда`)}>{ef}</button>}
              <button className="car-desglose" onClick={() => setDesglose(a)} title={L('De dónde sale y bonus', 'Откуда и бонусы')}>{!sinCambios ? 'ⓘ' : '＋'}</button>
              <button className="car-mod" onClick={() => tirarD20(L(`Prueba de ${NOMBRE_ATRIBUTO[a]}`, `Проверка: ${T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[a])}`), valorPrueba(p, a), avisosTirada(p, 'prueba', a))} title={L('Tirar prueba', 'Бросить проверку')}>{conSigno(m)}{valorPrueba(p, a) !== m && <small className="extra-rasgo">{conSigno(valorPrueba(p, a) - m)}</small>}</button>
            </div>
          );
        })}
      </div>
      <p className="nota centro">{L('Toca el modificador para tirar 1d20.', 'Нажми на модификатор, чтобы бросить 1d20.')}</p>
      {CONJUNTO_ESTANDAR[p.clase] && (
        <p className="nota centro"><button className="btn enlace pequeno" disabled={bloqueado} onClick={() => { if (confirm(L(`¿Poner el conjunto estándar de ${p.clase} (${CONJUNTO_ESTANDAR[p.clase].join(', ')})?`, `Поставить стандартный набор для класса ${T(RU_CLASES, p.clase)} (${CONJUNTO_ESTANDAR[p.clase].join(', ')})?`))) upd((x) => { aplicarConjuntoEstandar(x, x.clase); }); }}>↺ {L(`Conjunto estándar de ${p.clase}`, `Стандартный набор: ${T(RU_CLASES, p.clase)}`)}</button></p>
      )}

      <div className="fila-3-tarjetas">
        <Seccion titulo="Competencia">
          <div className="bonif-comp">
            {[1, 5, 9, 13, 17].map((n, i) => <div key={n} className={bc === i + 2 ? 'activo' : ''}><small>{L('Nv', 'Ур')} {n}+</small><strong>+{i + 2}</strong></div>)}
          </div>
        </Seccion>
        <Seccion titulo="CA">
          <button className={`valor-grande tirable-no ${claseTemporal([...ca.lineas.filter((x) => x.id || (!ajeno && x.nota === L('estado', 'состояние'))).map((x) => x.valor), ...temporalesEn(p, 'CA')])}`} onClick={() => setDesglose('CA')} title={L('De dónde sale', 'Откуда')}>{ca.total}</button>
          {!ajeno && ca.lineas.filter((x) => x.nota === L('estado', 'состояние')).map((x) => <p key={x.texto} className={`motivo-cambio ${x.valor < 0 ? 'malus' : 'bonus'}`}>{conSigno(x.valor)} {x.texto}</p>)}
          <button className="btn enlace pequeno" onClick={() => setDesglose('CA')}>ⓘ {L('Ver y añadir bonus', 'Бонусы')}</button>
        </Seccion>
      </div>

      {desglose && <ModalDesglose donde={desglose} onClose={() => setDesglose(null)}
        titulo={desglose === 'CA' ? L('Clase de armadura', 'Класс доспеха') : T(RU_NOMBRE_ATRIBUTO, NOMBRE_ATRIBUTO[desglose])}
        calcular={(q) => desglose === 'CA' ? calcularCA(q) : { lineas: desgloseCar(q, desglose), total: car(q, desglose) }}
        base={desglose !== 'CA' && !bloqueado ? { valor: p.caracteristicas[desglose], min: 1, max: 30, aplicar: (q, n) => { q.caracteristicas = { ...q.caracteristicas, [desglose]: n }; } } : undefined}
        nota={desglose !== 'CA' ? L('Los efectos del máster solo los quita el máster.', 'Эффекты мастера снимает только мастер.') : undefined} />}

      <div className="fila-2-tarjetas">
        <Seccion titulo="Velocidad">
          <ul className="velocidades">
            <li><span>{L('Andando', 'Шагом')}</span><Numero valor={p.velocidad.andando} min={0} set={(n) => upd((x) => { x.velocidad.andando = n; })} ancho={64} />
              <span className="pies">{L('pies', 'фт')}{ajusteVel(p.velocidad.andando, 1)}{finalVel(L('andando', 'шагом'))}</span></li>
            <li><span>{L('Corriendo', 'Бегом')}</span><Numero valor={p.velocidad.corriendo} min={0} set={(n) => upd((x) => { x.velocidad.corriendo = n; })} ancho={64} />
              <span className="pies">{L('pies', 'фт')}{ajusteVel(p.velocidad.corriendo, 2, sumaEquipo(p, 'vel:corriendo'))}{finalVel(L('corriendo', 'бегом'))}</span></li>
            {([['trepando', 'trepar', L('Trepando', 'Лазая')], ['nadando', 'nadar', L('Nadando', 'Плавая')], ['volando', 'volar', L('Volando', 'Летая')]] as const).map(([campo, k, txt]) => {
              // Si un rasgo da esta velocidad (Trepadores, Anfibio, Alas…) y no has escrito otra, sale sola.
              const auto = velocidadRasgo(p, k);
              const eq = sumaEquipo(p, `vel:${campo}`);
              const base = parseInt(p.velocidad[campo], 10) || auto?.pies || 0;
              return <li key={campo}><span>{txt}</span><Texto numerico className="vel-num" valor={p.velocidad[campo]} placeholder={auto ? String(auto.pies) : ''} set={(s) => upd((x) => { x.velocidad[campo] = s; })} />
                <span className="pies">{L('pies', 'фт')}{auto && !parseInt(p.velocidad[campo], 10) ? <small> ({auto.origen})</small> : null}{eq !== 0 && <b className={eq < 0 ? 'penal' : 'extra'}> ({eq > 0 ? '+' : ''}{eq} 🎒) = {Math.max(0, base + eq)}</b>}{base > 0 && finalVel(txt.toLowerCase())}</span></li>;
            })}
          </ul>
          {cero ? <p className="aviso-carga aviso-estado-vel">⛔ {L(`Todas tus velocidades están a 0 porque estás ${velEf.cero.join(' y ')}. Vuelven a la normalidad al quitarse el estado.`, `Все скорости = 0: ${velEf.cero.join(', ')}. Вернутся, когда состояние снимут.`)}</p>
            : velEf.motivos.length > 0 && <p className="aviso-carga aviso-estado-vel">🦶 {L('Velocidad reducida', 'Скорость снижена')}: {velEf.lista.map((x) => `${x.nombre} ${x.base}→${x.final}`).join(', ')} ({velEf.motivos.join('; ')}).</p>}
          {(pen < 0 || carga.efecto) && <p className="aviso-carga">{L('Carga', 'Груз')}: {L(NIVELES_CARGA[carga.nivel].es, NIVELES_CARGA[carga.nivel].ru)} ({carga.usados}/{carga.capacidad} {L('huecos', 'ячеек')}). {carga.efecto}</p>}
        </Seccion>
        <div>
          <Seccion titulo="Percepción pasiva">
            <div className="formula-pasiva">10 {conSigno(percepcionPasiva(p) - 10)} = <strong>{percepcionPasiva(p)}</strong></div>
            <Etiqueta texto="Ajuste"><Numero valor={p.bonusPercepcionPasiva} set={(n) => upd((x) => { x.bonusPercepcionPasiva = n; })} /></Etiqueta>
          </Seccion>
          <Seccion titulo="Recursos">
            {recursos.length > 0 && (
              <ul className="recursos-clase">
                {recursos.map((r) => {
                  // Para los que acumulan (estrés) se muestra lo acumulado; para el resto, lo que queda.
                  const usados = p.recursosUsados?.[r.id] ?? 0;
                  const quedan = r.acumula ? usados : Math.max(0, r.max - usados);
                  const poner = (n: number) => upd((x) => { const v = Math.max(0, Math.min(r.max, n)); x.recursosUsados = { ...(x.recursosUsados ?? {}), [r.id]: r.acumula ? v : r.max - v }; });
                  return (
                    <li key={r.id}>
                      <span>{L(r.es, r.ru)}{r.extra && <button type="button" className="quitar-recurso" title={L('Modificar', 'Изменить')} onClick={() => setEditRec(p.recursosExtra?.find((e) => e.id === r.id) ?? null)}>✎</button>}{r.extra && <button type="button" className="quitar-recurso" title={L('Quitar', 'Убрать')} onClick={() => { if (confirm(L(`¿Quitar «${r.es}»?`, `Убрать «${r.ru}»?`))) upd((x) => { x.recursosExtra = (x.recursosExtra ?? []).filter((e) => e.id !== r.id); const u = { ...(x.recursosUsados ?? {}) }; delete u[r.id]; x.recursosUsados = u; }); }}>✕</button>}</span>
                      <span className="contador pequeno">
                        <button type="button" onClick={() => poner(quedan - 1)} disabled={!quedan}>−</button>
                        <span>{quedan}/{r.max}</span>
                        <button type="button" onClick={() => poner(quedan + 1)} disabled={quedan >= r.max}>+</button>
                      </span>
                      {r.notas && <small className="notas-recurso">{r.notas}</small>}
                    </li>
                  );
                })}
              </ul>
            )}
            <BotonAnadir onClick={() => setAnadirRec(true)}>{L('Añadir recurso', 'Добавить ресурс')}</BotonAnadir>
            {anadirRec && <ModalRecurso onClose={() => setAnadirRec(false)} />}
            {editRec && <ModalRecurso editar={editRec} onClose={() => setEditRec(null)} />}
            {/* El campo libre ya no se usa; solo se muestra si quedó texto de antes, para poder pasarlo a recursos. */}
            {!!p.recursos?.trim() && <Texto multilinea filas={4} valor={p.recursos} set={(s) => upd((x) => { x.recursos = s; })} placeholder={L('Otros recursos y notas…', 'Другие ресурсы и заметки…')} />}
          </Seccion>
        </div>
      </div>
    </div>
  );
}

const OPCIONES_RECUPERA = [
  ['corto', 'Descanso corto', 'Короткий отдых'],
  ['largo', 'Descanso largo', 'Долгий отдых'],
  ['ambos', 'Descanso corto y largo', 'Короткий и долгий отдых'],
] as const;

function ModalRecurso({ onClose, editar }: { onClose: () => void; editar?: RecursoExtra }) {
  const { p, upd, razas, clases } = useFicha();
  const cat = catalogoRecursos(p, razas, recursosPersonaje(p, buscarClase(clases, p.clase)).filter((r) => !r.extra).map((r) => r.id));
  const [form, setForm] = useState<RecursoExtra | null>(editar ? { ...editar, recupera: recuperaExtra(editar), corto: undefined } : null);
  const nuevo = (): RecursoExtra => ({ id: `propio-${Date.now()}`, es: '', ru: '', max: 1, recupera: 'largo', notas: '' });
  const guardar = () => {
    if (!form) return;
    const r: RecursoExtra = { ...form, es: form.es.trim(), ru: (form.ru || form.es).trim(), max: Math.max(1, form.max), notas: form.notas?.trim() || undefined };
    if (!editar && form.id.startsWith('propio-')) r.ru = r.es;
    upd((x) => {
      const l = x.recursosExtra ?? [];
      x.recursosExtra = l.some((e) => e.id === r.id) ? l.map((e) => (e.id === r.id ? r : e)) : [...l, r];
      if (x.recursosUsados?.[r.id] > r.max) x.recursosUsados = { ...x.recursosUsados, [r.id]: r.max };
    });
    onClose();
  };
  const fila = (r: (typeof cat)[number]) => (
    <li key={r.id}><button type="button" className="btn fila-recurso" onClick={() => setForm({ id: r.id, es: r.es, ru: r.ru, max: r.max, recupera: r.corto ? 'corto' : 'largo', notas: '' })}>
      <span>{L(r.es, r.ru)}</span><small>{r.max}</small></button></li>
  );
  if (form) {
    const propio = form.id.startsWith('propio-');
    return (
      <Modal titulo={editar ? L('Modificar recurso', 'Изменить ресурс') : L('Añadir recurso', 'Добавить ресурс')} onClose={onClose}
        pie={<>{!editar && <button type="button" className="btn" onClick={() => setForm(null)}>‹ {L('Lista', 'Список')}</button>}
          <button type="button" className="btn primario" disabled={!form.es.trim()} onClick={guardar}>{editar ? L('Guardar', 'Сохранить') : L('Añadir', 'Добавить')}</button></>}>
        <div className="form-recurso">
          <Etiqueta texto={L('Nombre', 'Название')}>
            <input className="campo" value={propio ? form.es : L(form.es, form.ru)} onChange={(e) => setForm({ ...form, es: e.target.value, ru: e.target.value })} placeholder={L('Nombre', 'Название')} />
          </Etiqueta>
          <Etiqueta texto={L('Usos', 'Использований')}><Numero valor={form.max} min={1} set={(n) => setForm({ ...form, max: n })} /></Etiqueta>
          <Etiqueta texto={L('Se recupera con (a mano)', 'Восстанавливается (вручную)')}>
            <select className="campo" value={form.recupera} onChange={(e) => setForm({ ...form, recupera: e.target.value as RecursoExtra['recupera'] })}>
              {OPCIONES_RECUPERA.map(([v, es, ru]) => <option key={v} value={v}>{L(es, ru)}</option>)}
            </select>
          </Etiqueta>
          <Etiqueta texto={L('Notas (se ven al descansar)', 'Заметки (видны при отдыхе)')}>
            <textarea className="campo" rows={3} value={form.notas ?? ''} onChange={(e) => setForm({ ...form, notas: e.target.value })} placeholder={L('Ej.: tira 1d8 por cada dado…', 'Напр.: бросай 1к8 за каждую кость…')} />
          </Etiqueta>
        </div>
      </Modal>
    );
  }
  const tuyos = cat.filter((r) => r.tuyo);
  return (
    <Modal titulo={L('Añadir recurso', 'Добавить ресурс')} onClose={onClose}>
      <BotonAnadir onClick={() => setForm(nuevo())}>{L('Recurso propio', 'Свой ресурс')}</BotonAnadir>
      {tuyos.length > 0 && <><h4>{L('De tu clase, raza y dotes', 'От твоего класса, расы и черт')}</h4><ul className="lista-recursos">{tuyos.map(fila)}</ul></>}
    </Modal>
  );
}

/** Iniciativa (Катя, 18-dic): va arriba del todo en la pestaña Combate, a todo el ancho. */
export function SeccionIniciativa() {
  const { p, upd, clases } = useFicha();
  const { tirarD20 } = useDados();
  const clase = buscarClase(clases, p.clase);
  const [recIni, setRecIni] = useState<string[]>([]);
  return (
    <Seccion titulo="Iniciativa" className="seccion-iniciativa">
          <button className="valor-grande tirable" onClick={() => tirarD20(L('Iniciativa', 'Инициатива'), conDados(iniciativa(p), dadosEquipo(p, 'iniciativa')), avisosIniciativa(p), (t) => { setRecIni(alTirarIniciativa(structuredClone(p), clase)); upd((x) => { x.iniciativaActual = t; alTirarIniciativa(x, clase); }); }, 'combate')}>{textoMod(conDados(iniciativa(p), dadosEquipo(p, 'iniciativa')))}</button>
          {recIni.length > 0 && p.iniciativaActual !== null && <p className="nota centro exito">✓ {L(`Recuperado al tirar iniciativa: ${recIni.join(', ')}.`, `Восстановлено при броске инициативы: ${recIni.join(', ')}.`)}</p>}
          <Etiqueta texto="Bonus extra"><Numero valor={p.bonusIniciativa} set={(n) => upd((x) => { x.bonusIniciativa = n; })} /></Etiqueta>
    </Seccion>
  );
}
