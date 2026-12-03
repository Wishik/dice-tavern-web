import { describe, expect, it } from 'vitest';
import { normalizar } from '../personaje';
import { bonoMagicoArma } from '../rules';
import type { Personaje } from '../types';

describe('bonificador mágico → mejoras', () => {
  it('un arma +1 pasa a «Bonificador del arma» sin sumarse dos veces', () => {
    const p = normalizar({ mochila: [{ id: 'a', nombre: 'Hacha de mano +1', descripcion: '', precio: '', cantidad: 1, tipo: 'arma', magico: 1 }] } as unknown as Personaje);
    const it = p.mochila.find((x) => x.id === 'a')!;
    expect(it.bonos).toEqual([{ donde: 'arma:bono', valor: 1 }]);
    expect(bonoMagicoArma(it)).toBe(0);
  });
});
