import { describe, it, expect } from 'vitest';
import { aplicarComida, cambiarContador, comidaDescansoLargo, nombreComida } from '../estadosBase';
import { nuevoPersonaje } from '../personaje';
import { descansoLargo } from '../recursos';

describe('estado de comida (v1.3)', () => {
  it('solo cuenta la mejor; Nada pone Desnutrido', () => {
    let r = aplicarComida(undefined, 'raciones');
    expect(nombreComida(r.det!)).toBe('Alimentado');
    r = aplicarComida(r.det!, 'pan');
    expect(nombreComida(r.det!)).toBe('Alimentado');
    r = aplicarComida(r.det!, 'manjares');
    expect(nombreComida(r.det!)).toBe('Alimentado +++');
    expect(nombreComida(aplicarComida(undefined, 'nada').det!)).toBe('Desnutrido');
  });
  it('Desnutrido: contador, máximo y agotamiento dependiente', () => {
    let d = aplicarComida(undefined, 'nada', 0).det!; // 1/3
    d = aplicarComida(d, 'nada', 0).det!; d = aplicarComida(d, 'nada', 0).det!; d = aplicarComida(d, 'nada', 0).det!;
    expect(d.contador).toBe(3);
    const ds = comidaDescansoLargo(d, 0);
    expect(ds.agotMas).toBe(1); expect(ds.det?.agot).toBe(1);
    const r = aplicarComida(ds.det!, 'raciones', 0);
    expect(r.det?.contador).toBe(2); expect(r.agotMenos).toBe(1);
    expect(cambiarContador(r.det!, 0, 3).det).toBeNull();
    expect(aplicarComida(r.det!, 'manjares', 0).det).toBeNull();
  });
  it('descanso largo: dados de golpe y se quita', () => {
    const p = nuevoPersonaje('x'); p.nivel = 6; p.dgUsados = 6;
    p.estados = ['comida']; p.estadosDetalle = { comida: { modo: 'inf', comida: 'manjares' } };
    descansoLargo(p);
    expect(p.estados).not.toContain('comida');
    expect(p.dgUsados).toBe(6 - 3 - 2);
    const q = nuevoPersonaje('y'); q.agotamiento = 2; q.estados = ['comida']; q.estadosDetalle = { comida: { modo: 'inf', comida: 'nada', contador: 3, agot: 1 } };
    descansoLargo(q);
    expect(q.agotamiento).toBe(2); // −1 normal, +1 por Desnutrido al máximo
    expect(q.estadosDetalle!.comida.agot).toBe(2);
  });
});
import { maxDeshidratado } from '../estadosBase';
describe('Deshidratado (v1.4)', () => {
  it('máximo 1 + CON y agotamiento al descansar al máximo', () => {
    expect(maxDeshidratado(-2)).toBe(1); expect(maxDeshidratado(1)).toBe(2);
    const p = nuevoPersonaje('z'); p.agotamiento = 0; p.estados = ['deshidratado']; p.estadosDetalle = { deshidratado: { modo: 'inf', contador: 1 } };
    descansoLargo(p); // CON 10 → máx 1
    expect(p.agotamiento).toBe(1);
    expect(p.estados).toContain('deshidratado');
    const r = cambiarContador(p.estadosDetalle!.deshidratado, -1, 1);
    expect(r.det).toBeNull(); expect(r.agotMenos).toBe(1);
  });
});
