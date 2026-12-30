import { describe, expect, it } from 'vitest';
import { cambiarContador, cierreBebida, efectoMedia, malEstado, maxDeshidratado, mediaDia } from '../estadosBase';
import { beber, cambiarAlcohol, comer, comerMalEstado, finDescanso, gastarVentaja, lineasSalvacion, pendientes, resolverAviso, diaDe, migrarComidaBebida } from '../comidaBebida';
import { nuevoPersonaje } from '../personaje';
import { descansoLargo } from '../recursos';

const pj = () => { const p = nuevoPersonaje('z'); p.estados = []; p.estadosDetalle = {}; p.agotamiento = 0; return p; };

describe('comida v1.5', () => {
  it('comer pone el estado, sustituye al anterior y cuenta para el día', () => {
    const p = pj();
    expect(comer(p, 'Manjares', 'realeza')).toBe('ha comido Manjares (1.ª comida del día)');
    expect(p.estadosDetalle!.comida.clase).toBe('realeza');
    expect(lineasSalvacion(p).map((l) => l.id)).toEqual(['agotamiento']);
    comer(p, 'Pan duro y gachas', 'pobre');
    expect(p.estadosDetalle!.comida.clase).toBe('pobre');
    expect(diaDe(p).comidas.map((c) => c.puntos)).toEqual([5, 1]);
  });
  it('media del día: faltan comidas = −1, hacia abajo; tabla del Amanecer', () => {
    expect(mediaDia([5])).toBe(1);
    expect(mediaDia([2, 2, 2])).toBe(2);
    expect(mediaDia([])).toBe(-1);
    expect(mediaDia([5, 5, 4, 1])).toBe(3);
    expect(efectoMedia(-1)).toEqual({ dg: -2, desnutrido: 1 });
    expect(efectoMedia(5)).toEqual({ dg: 2, desnutrido: -4 });
  });
  it('dura 2 descansos; la ventaja se gasta al tirar o al primer descanso', () => {
    const p = pj();
    comer(p, 'Provisiones selectas', 'noble');
    gastarVentaja(p, 'agotamiento');
    expect(lineasSalvacion(p)).toHaveLength(0);
    finDescanso(p, { intox: 0, alcohol: 'nada' });
    expect(p.estados).toContain('comida');
    finDescanso(p, { intox: 0, alcohol: 'nada' });
    expect(p.estados).not.toContain('comida');
  });
  it('mal estado: TS del DM; fallada = Intoxicado y −1; 6 días falla sola', () => {
    expect(malEstado(3)).toEqual({ cd: 14, puntos: 3 });
    const p = pj();
    comerMalEstado(p, 'Potaje y pan', 'Lyra', 2);
    const a = pendientes(p)[0];
    expect(a.texto).toBe('Lyra quiere comer Potaje y pan en mal estado (2 días): TS de CON CD 12');
    resolverAviso(p, a.id, false);
    expect(p.estadosDetalle!.intoxicado.puntos).toBe(2);
    expect(diaDe(p).comidas[0].puntos).toBe(-1);
    comerMalEstado(p, 'Manjares', 'Lyra', 7);
    expect(p.estadosDetalle!.intoxicado.puntos).toBe(8);
    expect(pendientes(p).some((x) => x.noTira === 'podrida')).toBe(true);
    // Seguidas: la tercera en mal estado sube +4; una comida normal lo reinicia.
    comerMalEstado(p, 'Pan', 'Lyra', 2);
    expect(pendientes(p).slice(-1)[0].cd).toBe(16);
    comer(p, 'Pan', 'comun');
    comerMalEstado(p, 'Pan', 'Lyra', 2);
    expect(pendientes(p).slice(-1)[0].cd).toBe(12);
    finDescanso(p, { intox: 2, alcohol: 'cero' });
    expect(p.estadosDetalle!.intoxicado.puntos).toBe(6);
  });
  it('contadores: Deshidratado máx. 1 + CON y agotamiento al descansar al máximo', () => {
    expect(maxDeshidratado(-2)).toBe(1); expect(maxDeshidratado(1)).toBe(2);
    const p = pj(); p.estados = ['deshidratado']; p.estadosDetalle = { deshidratado: { modo: 'inf', contador: 1 } };
    descansoLargo(p); // CON 10 → máx 1
    expect(p.agotamiento).toBe(1);
    expect(p.estados).toContain('deshidratado');
    const r = cambiarContador(p.estadosDetalle!.deshidratado, -1, 1);
    expect(r.det).toBeNull(); expect(r.agotMenos).toBe(1);
  });
  it('hidratación al Amanecer', () => {
    expect(cierreBebida(8, 8)).toEqual({ cambio: -2, sinLlegar: 0 });
    expect(cierreBebida(4, 8)).toEqual({ cambio: 0, sinLlegar: 1 });
    expect(cierreBebida(4, 8, 1)).toEqual({ cambio: 1, sinLlegar: 0 });
    expect(cierreBebida(3, 8)).toEqual({ cambio: 1, sinLlegar: 0 });
  });
});

describe('bebida v1.5', () => {
  it('efectos como estados, alcohol y TS del DM', () => {
    const p = pj();
    beber(p, 'Cerveza enana', 'Thorin', 1, 4);
    expect(p.estados).toEqual(expect.arrayContaining(['coraje', 'vigorizado', 'alcohol']));
    expect(p.pg.temp).toBe(4);
    expect(pendientes(p)).toHaveLength(0);
    beber(p, 'Whisky', 'Thorin');
    expect(p.estadosDetalle!.alcohol.contador).toBe(4);
    expect(pendientes(p).map((x) => x.cd)).toEqual([12]);
    resolverAviso(p, pendientes(p)[0].id, false);
    expect(p.estados).toContain('ebrio');
    beber(p, 'Licor enano de fuego', 'Thorin');
    expect(pendientes(p).map((x) => x.tipo)).toEqual(['inconsciente']);
    cambiarAlcohol(p, 2);
    expect(p.estados).not.toContain('ebrio');
  });
  it('sin alcohol cuenta para la hidratación; descansos: −3 / 0 y se acaban los efectos', () => {
    const p = pj();
    beber(p, 'Agua', 'Lyra', 2);
    expect(diaDe(p).bebido).toBe(2);
    beber(p, 'Hidromiel', 'Lyra', 1, 3); beber(p, 'Ron', 'Lyra');
    finDescanso(p, { intox: 1, alcohol: 'menos3' });
    expect(p.estados).not.toContain('coraje');
    expect(p.pg.temp).toBe(0);
    expect(p.estadosDetalle!.alcohol).toBeUndefined();
  });
  it('migra la comida y la bebida de la v1.3', () => {
    const p = pj();
    p.estados = ['comida', 'bebida'];
    p.estadosDetalle = { comida: { modo: 'inf', contador: 2, comida: 'nada' } as never, bebida: { modo: 'inf', bebidas: [{ grado: 2 }, { grado: 1 }], ebrio: true } as never };
    migrarComidaBebida(p);
    expect(p.estados.sort()).toEqual(['alcohol', 'desnutrido', 'ebrio']);
    expect(p.estadosDetalle!.alcohol.contador).toBe(3);
  });
});

import { claseReducida as cr } from '../estadosBase';
describe('medias raciones', () => {
  it('baja categorías', () => {
    expect(cr('noble', 1, 0.5)).toBe('comerciante');
    expect(cr('noble', 2, 0.5)).toBe('comun');
    expect(cr('comun', 0.5, 0.5)).toBe('comun');
    expect(cr('pobre', 1, 0.5)).toBeNull();
    expect(cr('realeza', 1, 1)).toBe('realeza');
  });
});
