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
