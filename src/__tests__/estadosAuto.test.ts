import { describe, expect, it } from 'vitest';
import { dependientes, estadosEfectivos, pasarRonda, pasarTurno, quitarDependiente, reduccionRalentizado } from '../estados';

describe('estados automáticos (fase 1)', () => {
  it('Paralizado pone Incapacitado y se quita con él', () => {
    expect(dependientes(['paralizado'])).toEqual({ incapacitado: ['paralizado'] });
    expect(estadosEfectivos([])).toEqual([]);
  });
  it('Moribundo → Inconsciente → Derribado e Incapacitado', () => {
    expect(Object.keys(dependientes(['moribundo'])).sort()).toEqual(['derribado', 'incapacitado', 'inconsciente']);
  });
  it('un dependiente puesto aparte no sale como dependiente', () => {
    expect(dependientes(['paralizado', 'incapacitado'])).toEqual({});
  });
  it('el DM puede quitar un dependiente a la fuerza', () => {
    const det = quitarDependiente('incapacitado', ['aturdido'], {});
    expect(det.aturdido.sinDep).toEqual(['incapacitado']);
    expect(dependientes(['aturdido'], det)).toEqual({});
  });
  it('Turnos baja solo al acabar su turno; Asaltos solo en ronda nueva', () => {
    const det = { asustado: { modo: 'turnos' as const, dur: 1 }, cegado: { modo: 'asaltos' as const, dur: 2 } };
    const t = pasarTurno(['asustado', 'cegado'], det)!;
    expect(t.estados).toEqual(['cegado']);
    expect(t.fin).toEqual(['asustado']);
    expect(t.detalles.cegado.dur).toBe(2);
    const r = pasarRonda(t.estados, t.detalles)!;
    expect(r.detalles.cegado.dur).toBe(1);
  });
  it('datos antiguos con dur y sin modo cuentan en asaltos', () => {
    expect(pasarRonda(['cegado'], { cegado: { dur: 1 } })!.estados).toEqual([]);
    expect(pasarTurno(['cegado'], { cegado: { dur: 1 } })).toBeNull();
  });
  it('Ralentizado: solo cuenta la reducción mayor', () => {
    expect(reduccionRalentizado(30, { ralent: [{ pies: 10 }, { mitad: true }] })).toBe(15);
    expect(reduccionRalentizado(30, { ralent: [{ pies: 20 }, { mitad: true }] })).toBe(20);
    expect(reduccionRalentizado(10, { ralent: [{ pies: 20 }] })).toBe(10);
  });
});

import { finTurno, inicioTurno, tsMuerte } from '../estados';
describe('estados automáticos (fase 2)', () => {
  it('Ardiendo avisa al DM con su daño', () => {
    const r = inicioTurno('Thorin', ['ardiendo'], {});
    expect(r.avisos[0].acciones).toEqual(['dano']);
    expect(r.avisos[0].dano).toBe('1d4');
  });
  it('Asfixia: 1 + mod CON minutos (mín. 5 asaltos) y luego agotamiento', () => {
    let r = inicioTurno('T', ['asfixiandose'], {}, 0, -2);
    expect(r.detalles.asfixiandose.aire).toBe(4);
    r = inicioTurno('T', ['asfixiandose'], { asfixiandose: { aire: 0 } }, 1);
    expect(r.agotamiento).toBe(2);
    expect(r.detalles.asfixiandose.agot).toBe(1);
  });
  it('TS repetida al final del turno', () => {
    expect(finTurno('Goblin', ['paralizado'], { paralizado: { ts: { atr: 'CON', cd: 16 } } })).toHaveLength(1);
  });
  it('TS contra la muerte', () => {
    expect(tsMuerte('1', ['moribundo'], { moribundo: { fallos: 1 } }).estados).toEqual(['muerto']);
    expect(tsMuerte('exito', ['moribundo'], { moribundo: { exitos: 2 } }).estados).toEqual(['inconsciente']);
    expect(tsMuerte('20', ['moribundo'], {}).pg1).toBe(true);
    expect(tsMuerte('fallo', ['moribundo'], {}).detalles.moribundo.fallos).toBe(1);
  });
});

import { avisosEstados, velocidadesEfectivas } from '../estadosBase';
const L = (es: string) => es;
describe('recordatorios al tirar (fase 3)', () => {
  it('Agarrado: desventaja en ataques; Invisible: ventaja', () => {
    const a = avisosEstados(L, ['agarrado', 'invisible'], {}, 'ataque', 'FUE');
    expect(a.some((x) => x.startsWith('Desventaja'))).toBe(true);
    expect(a.some((x) => x.startsWith('Ventaja'))).toBe(true);
  });
  it('Paralizado: fallo automático en TS de FUE y DES (por su Incapacitado no cuenta)', () => {
    expect(avisosEstados(L, ['paralizado'], {}, 'salvacion', 'DES')[0]).toMatch(/^Fallo automático \(Paralizado\)/);
    expect(avisosEstados(L, ['paralizado'], {}, 'salvacion', 'SAB')).toEqual([]);
  });
  it('Cegado no va en pruebas, sí en ataques', () => {
    expect(avisosEstados(L, ['cegado'], {}, 'habilidad', 'SAB', false, 'percepcion')).toEqual([]);
    expect(avisosEstados(L, ['cegado'], {}, 'ataque', 'FUE')).toHaveLength(1);
  });
  it('velocidades: todas, cada una por su lado', () => {
    const v = velocidadesEfectivas({ andando: 30, nadando: 10 }, ['ralentizado'], { ralentizado: { ralent: [{ pies: 10 }] } }, 1, L);
    expect(v.lista.map((x) => x.final)).toEqual([15, 0]);
    expect(velocidadesEfectivas({ andando: 30 }, ['paralizado'], {}, 0, L).lista[0].final).toBe(0);
  });
});

import { avisosCambio, estadosPorVida, limpiarEstados } from '../estados';
describe('fase 5', () => {
  it('Maltrecho solo por debajo de la mitad', () => {
    expect(estadosPorVida([], 4, true, 10)).toEqual(['maltrecho']);
    expect(estadosPorVida(['maltrecho'], 6, true, 10)).toEqual([]);
    expect(estadosPorVida(['cegado'], 0, true, 10)).toEqual(['muerto']);
  });
  it('Incapacitado quita Concentrado', () => {
    expect(limpiarEstados(['concentrado', 'aturdido'])).toEqual(['aturdido']);
  });
  it('Concentrado avisa al recibir daño con su CD', () => {
    const a = avisosCambio('T', { estados: ['concentrado'], det: {}, vida: 30 }, { estados: ['concentrado'], det: {}, vida: 6 });
    expect(a[0].texto).toContain('CD 12');
  });
});

import { aplicarVeneno } from '../estadosBase';
describe('fase 6: venenos', () => {
  it('Malicia va dentro de Envenenado y pone Cegado (por Malicia)', () => {
    const r = aplicarVeneno('Malicia', [], {});
    expect(r.estados).toEqual(['envenenado']);
    expect(dependientes(r.estados, r.det)).toEqual({ cegado: ['Malicia'] });
  });
  it('Hiel de basilisco también va dentro de Envenenado y pone Paralizado (por Hiel), sin la desventaja de Envenenado', () => {
    const r = aplicarVeneno('Hiel de basilisco', [], {});
    expect(r.estados).toEqual(['envenenado']);
    expect(dependientes(r.estados, r.det).paralizado).toEqual(['Hiel de basilisco']);
    expect(avisosEstados(L, r.estados, r.det, 'ataque', 'FUE').some((x) => x.includes('Envenenado'))).toBe(false);
  });
  it('varios venenos se acumulan y acaban por separado; sin ninguno se quita Envenenado', () => {
    let r = aplicarVeneno('Fuego verde', [], {});
    r = aplicarVeneno('Malicia', r.estados, r.det);
    r.det.envenenado.venenos![0].dur = 1;
    const p = pasarRonda(r.estados, r.det)!;
    expect(p.fin).toEqual(['Fuego verde']);
    expect(p.detalles.envenenado.venenos!.map((v) => v.nombre)).toEqual(['Malicia']);
    p.detalles.envenenado.venenos![0].dur = 1;
    expect(pasarRonda(p.estados, p.detalles)!.estados).toEqual([]);
  });
  it('el mismo veneno dos veces se queda con la duración más larga', () => {
    let r = aplicarVeneno('Malicia', [], {});
    r.det.envenenado.venenos![0].dur = 3;
    r = aplicarVeneno('Malicia', r.estados, r.det);
    expect(r.det.envenenado.venenos).toHaveLength(1);
    expect(r.det.envenenado.venenos![0].dur).toBe(10);
  });
});

import { calcularCA } from '../rules';
import { nuevoPersonaje } from '../personaje';
describe('Deslumbrado en la CA', () => {
  it('resta 2 y nunca baja de 0', () => {
    const p = nuevoPersonaje();
    const base = calcularCA(p).total;
    p.estados = ['deslumbrado'];
    expect(calcularCA(p).total).toBe(Math.max(0, base - 2));
  });
});
