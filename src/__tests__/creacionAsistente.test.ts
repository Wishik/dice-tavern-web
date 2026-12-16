import { describe, expect, it } from 'vitest';
import { huecosIdiomaRaza, COSTE_PUNTOS, PUNTOS_TOTAL } from '../rules';
import { opcionesEquipo } from '../elecciones';
import { estructurarTexto } from '../ui';

describe('creación con el asistente', () => {
  it('siempre 2 huecos de idioma; con más de 2 en la raza, vacíos y recomendados; con 1, el segundo libre', () => {
    expect(huecosIdiomaRaza('Común y Élfico').map((h) => h.def)).toEqual(['Común', 'Élfico']);
    const g = huecosIdiomaRaza('Común, Goblin, Orco y Enano');
    expect(g).toHaveLength(2); expect(g[0].def).toBe(''); expect(g[0].opciones).toHaveLength(4);
    expect(huecosIdiomaRaza('Común').map((h) => h.def)).toEqual(['Común', '']);
    expect(huecosIdiomaRaza('Común y Otro a tu elección').map((h) => [h.def, !!h.libre])).toEqual([['Común', false], ['', true]]);
  });
  it('coste por puntos: todo a 10 gasta 12; 15,15,15,8,8,8 gasta los 27', () => {
    expect(6 * COSTE_PUNTOS[10]).toBe(12);
    expect(3 * COSTE_PUNTOS[15] + 3 * COSTE_PUNTOS[8]).toBe(PUNTOS_TOTAL);
  });
  it('equipo inicial: Opción A, B, C… y Personalizado', () => {
    const o = opcionesEquipo('A: Espada y escudo. B: 50 po. C: Arco');
    expect(o.map((x) => x.es)).toEqual(['Opción A', 'Opción B', 'Opción C', 'Personalizado']);
    expect(opcionesEquipo('(Elige A + B, A + C o D) A: x. B: y. C: z. D: 100 po').map((x) => x.es)).toEqual(['Opción A', 'Opción B', 'Opción C', 'Personalizado']);
  });
  it('listas « - +1 …» se separan', () => {
    expect(estructurarTexto('Bonificadores: - +1 a la CA. - +2 a Sigilo.')?.length).toBe(3);
  });
});
