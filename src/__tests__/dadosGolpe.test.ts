import { describe, expect, it } from 'vitest';
import { repartoUsados } from '../dadosGolpe';

const g = [{ dado: 'd8', total: 3 }, { dado: 'd6', total: 2 }];
describe('dados de golpe por clase', () => {
  it('respeta lo gastado por tipo', () => { expect(repartoUsados(g, 3, { d8: 1, d6: 2 })).toEqual({ d8: 1, d6: 2 }); });
  it('al recuperar vuelven primero los grandes', () => { expect(repartoUsados(g, 2, { d8: 2, d6: 2 })).toEqual({ d8: 0, d6: 2 }); });
  it('datos antiguos: se apunta en los pequeños', () => { expect(repartoUsados(g, 3)).toEqual({ d8: 1, d6: 2 }); });
  it('no pasa del total', () => { expect(repartoUsados(g, 9, { d8: 9 })).toEqual({ d8: 3, d6: 2 }); });
});
