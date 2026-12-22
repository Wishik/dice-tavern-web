import { describe, it, expect } from 'vitest';
import { anadirBebida, avisosEstados, contadorAlcohol, dependientes, gastarVentajaBebida, pasarBebida } from '../estadosBase';
import { defensasEstados } from '../defensas';

const L = (es: string) => es;
describe('estado de bebida (v1.3)', () => {
  it('contador, avisos de TS, Ebrio dependiente y fin por tiempo', () => {
    let r = anadirBebida(undefined, 'Whisky');
    expect(r.avisos).toHaveLength(0);
    r = anadirBebida(r.det, 'Licor enano de fuego');
    expect(contadorAlcohol(r.det)).toBe(5);
    expect(r.avisos[0]).toMatch(/CD 13/);
    const det = { ...r.det, ebrio: true };
    expect(dependientes(['bebida'], { bebida: det }).envenenado).toEqual(['Alcohol']);
    expect(defensasEstados(['bebida'], { bebida: det })[0].que).toBe('Frío');
    const p = pasarBebida(det, 600);
    expect(p.det).toBeNull();
    expect(p.fin).toEqual(['Whisky', 'Licor enano de fuego']);
  });
  it('Lucidez élfica: aviso en TS de SAB y se gasta al tirar', () => {
    const d = anadirBebida(undefined, 'Vino élfico').det;
    expect(avisosEstados(L, ['bebida'], { bebida: d }, 'salvacion', 'SAB')).toContain('Tienes ventaja por Vino élfico.');
    expect(avisosEstados(L, ['bebida'], { bebida: gastarVentajaBebida(d, 'SAB') }, 'salvacion', 'SAB')).toHaveLength(0);
  });
  it('Ebrio se quita bajo 3', () => {
    let d = anadirBebida(undefined, 'Ron').det; d = anadirBebida(d, 'Cerveza común').det; d = { ...d, ebrio: true };
    d.bebidas![0].asaltos = 10;
    expect(pasarBebida(d, 10).det?.ebrio).toBeUndefined();
  });
});
describe('recordatorios de bebida en cualquier TS', () => {
  it('Coraje sale en una TS de DES', () => {
    const d = anadirBebida(undefined, 'Ron').det;
    expect(avisosEstados(L, ['bebida'], { bebida: d }, 'salvacion', 'DES')[0]).toMatch(/contra Asustado, tienes ventaja/);
  });
});
import { nombreBebida } from '../estadosBase';
describe('nombre del estado Bebida', () => {
  it('cambia con efectos y alcohol', () => {
    expect(nombreBebida(anadirBebida(undefined, 'Agua').det)).toBe('Bebida');
    expect(nombreBebida(anadirBebida(undefined, 'Cerveza común').det)).toBe('Bebida (alcohol 1)');
    expect(nombreBebida(anadirBebida(undefined, 'Infusión de hierbas').det)).toBe('Protegido');
    let d = anadirBebida(undefined, 'Cerveza enana').det; d = anadirBebida(d, 'Licor enano de fuego').det;
    expect(nombreBebida(d)).toBe('Vigorizado · Coraje +1 (alcohol 5)');
    d = anadirBebida(d, 'Vino élfico').det;
    expect(nombreBebida(d)).toBe('Vigorizado · Coraje +2 (alcohol 6)');
  });
});
