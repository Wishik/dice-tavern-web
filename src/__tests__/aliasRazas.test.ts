import { describe, expect, it } from 'vitest';
import { normalizar } from '../personaje';

describe('nombres del manual (razas y rasgos)', () => {
  it('pasa los personajes antiguos a los nombres nuevos', () => {
    const p = normalizar({ raza: 'Humano', rasgosRaza: ['Pies Ligeros', 'Veterano de Batalla'], eliminados: ['raza:Hábil'] });
    expect(p.raza).toBe('Humanos');
    expect(p.rasgosRaza).toEqual(['Piernas veloces', 'Veterano de combate']);
  });
  it('los legados tiefling pasan a «Magia tiefling» con el ancestro elegido', () => {
    const p = normalizar({ raza: 'Tiefling', rasgosRaza: ['Legado de Zariel', 'Visión en la Oscuridad'] });
    expect(p.rasgosRaza).toEqual(['Magia tiefling', 'Visión demoníaca']);
    expect(p.elecciones?.['raza:legado']).toEqual(['Legado de Zariel']);
  });
  it('cada raza conserva sus nombres (Mediano: «Pies ligeros» propio)', () => {
    const p = normalizar({ raza: 'Medianos', rasgosRaza: ['Pies Ligeros'] });
    expect(p.rasgosRaza).toEqual(['Pies ligeros']);
  });
});

import { defensasPersonaje } from '../defensas';
describe('resistencias y vulnerabilidades', () => {
  it('salen de los rasgos y del linaje', () => {
    const p = normalizar({ raza: 'Dracónido', elecciones: { 'raza:linaje': ['Azul'] } });
    expect(defensasPersonaje(p)).toEqual([{ tipo: 'resistencia', que: 'Relámpago', origen: 'Resistencia dracónida' }]);
    const s = normalizar({ raza: 'Sylvari' });
    expect(defensasPersonaje(s).map((d) => `${d.tipo}:${d.que}`)).toEqual(['resistencia:Daño físico', 'vulnerabilidad:Fuego']);
  });
});
