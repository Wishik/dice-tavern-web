import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { fijarTextoMejorado, quitarCopia, resolverMejorados, textoMejorado } from '../conjurosMejorados';

describe('conjuros mejorados (Bola de fuego +)', () => {
  it('todas las copias pasan a «+», comparten el texto, y quitar vuelve atrás', () => {
    const p = nuevoPersonaje('x');
    p.conjuros = [{ nombre: 'Bola de fuego', nivel: 3 }, { nombre: 'Bola de fuego', nivel: 3, clase: 'Brujo' }, { nombre: 'Escudo', nivel: 1 }];
    let r = resolverMejorados(p);
    expect([...r.ocultos]).toEqual([]); expect(r.plus.get(0)).toBe(1); expect(r.plus.get(1)).toBe(1); expect(r.plus.has(2)).toBe(false);
    fijarTextoMejorado(p, 'Bola de fuego', 1, 'mejorada');
    expect(textoMejorado(p, 'Bola de fuego', 1, 'base')).toBe('mejorada');
    p.conjuros.push({ nombre: 'Bola de fuego', nivel: 3, adicional: true });
    r = resolverMejorados(p);
    expect([0, 1, 3].map((i) => r.plus.get(i))).toEqual([2, 2, 2]); expect(textoMejorado(p, 'Bola de fuego', 2, 'base')).toBe('base');
    quitarCopia(p, 'Bola de fuego');
    expect(p.conjuros.length).toBe(3); expect(resolverMejorados(p).plus.get(1)).toBe(1);
    quitarCopia(p, 'Bola de fuego');
    expect(resolverMejorados(p).plus.size).toBe(0); expect(p.mejorasConjuro?.['bola de fuego']).toBeUndefined();
  });
});
