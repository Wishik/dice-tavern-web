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

import { avisosEstados } from '../estadosBase';
const L = (es: string) => es;
describe('recordatorios al tirar (fase 3)', () => {
  it('Agarrado: desventaja en ataques; Invisible: ventaja', () => {
    const a = avisosEstados(L, ['agarrado', 'invisible'], {}, 0, 'ataque', 'FUE');
    expect(a.some((x) => x.startsWith('Desventaja'))).toBe(true);
    expect(a.some((x) => x.startsWith('Ventaja'))).toBe(true);
  });
  it('Paralizado: fallo automático en TS de FUE y DES (por su Incapacitado no cuenta)', () => {
    expect(avisosEstados(L, ['paralizado'], {}, 0, 'salvacion', 'DES')[0]).toMatch(/^Fallo automático \(Paralizado\)/);
    expect(avisosEstados(L, ['paralizado'], {}, 0, 'salvacion', 'SAB')).toEqual([]);
  });
  it('Agotamiento: −2 por nivel', () => {
    expect(avisosEstados(L, [], {}, 2, 'prueba', 'SAB')).toEqual(['Agotamiento 2: −4 a la tirada.']);
  });
});
