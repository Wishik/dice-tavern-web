import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { amanecer, diasConserva } from '../amanecer';
import { comer, beber } from '../comidaBebida';
import type { Item } from '../types';

const pj = () => { const p = nuevoPersonaje('z'); p.estados = []; p.estadosDetalle = {}; p.agotamiento = 0; p.caracteristicas.CON = 10; return p; };
const comida = (nombre: string, conserva: string): Item => ({ id: nombre, nombre, categoria: 'Comida', tamano: 'pequeno', cantidad: 1, detalles: { Clase: 'Común', Puntos: '2', Conserva: conserva } } as unknown as Item);

describe('Amanecer (v1.5)', () => {
  it('días de Conserva', () => {
    expect(diasConserva('3 días')).toBe(3);
    expect(diasConserva('2 semanas')).toBe(14);
    expect(diasConserva('1 mes')).toBe(30);
  });
  it('sin comer ni beber: Desnutrido y Deshidratado; el día se reinicia', () => {
    const p = pj();
    const r = amanecer(p);
    expect(r.ajusteDg).toBe(-2);
    expect(p.estados).toContain('desnutrido');
    expect(p.estados).toContain('deshidratado');
    expect(p.estadosDetalle!._dia.dia).toEqual({ comidas: [], bebido: 0 });
  });
  it('bien comido y bebido: dados extra y baja Desnutrido', () => {
    const p = pj();
    amanecer(p);
    for (let i = 0; i < 3; i++) comer(p, 'Manjares', 'realeza');
    for (let i = 0; i < 8; i++) beber(p, 'Agua', 'Z');
    const r = amanecer(p);
    expect(r.ajusteDg).toBe(2);
    expect(p.estados).not.toContain('desnutrido');
    expect(p.estados).not.toContain('deshidratado');
  });
  it('la comida pasa su Conserva y queda en mal estado', () => {
    const p = pj();
    const it = comida('Potaje y pan', '3 días');
    p.mochila = [it];
    for (let i = 0; i < 3; i++) amanecer(p);
    expect(it.diasMal ?? 0).toBe(0);
    expect(amanecer(p).lineas.some((l) => l.includes('mal estado'))).toBe(true);
    expect(it.diasMal).toBe(1);
  });
});

import { amanecer as am2 } from '../amanecer';
import { nuevoPersonaje as np2 } from '../personaje';
describe('Desnutrido apagado', () => {
  it('no quita dados ni pone Desnutrido', () => {
    const p = np2('X');
    const r = am2(p, undefined, { comida: false });
    expect(r.ajusteDg).toBe(0);
    expect(p.estados.includes('desnutrido')).toBe(false);
  });
});
