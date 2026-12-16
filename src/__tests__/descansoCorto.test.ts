import { describe, expect, it } from 'vitest';
import { nuevoPersonaje } from '../personaje';
import { descansoCorto, descansoLargo } from '../recursos';
import { recordatoriosCorto } from '../descansoCorto';

describe('descanso corto', () => {
  it('cuenta los descansos cortos y el largo los reinicia', () => {
    const p = nuevoPersonaje();
    descansoCorto(p, null); descansoCorto(p, null);
    expect(p.descansosCortos).toBe(2);
    descansoLargo(p);
    expect(p.descansosCortos).toBe(0);
  });
  it('recordatorios por clase, subclase, nivel y dote', () => {
    const p = nuevoPersonaje();
    p.clase = 'Guerrero'; p.nivel = 3; p.subclase = 'Maestro del combate';
    p.dotes = [{ nombre: 'Chef' } as never];
    const r = recordatoriosCorto(p, null, null, false);
    expect(r.some((t) => t.startsWith('Acción súbita'))).toBe(true);
    expect(r.some((t) => t.startsWith('Dados de supremacía'))).toBe(true);
    expect(r.some((t) => t.startsWith('Chef'))).toBe(true);
    p.nivel = 1;
    expect(recordatoriosCorto(p, null, null, false).some((t) => t.startsWith('Acción súbita'))).toBe(false);
  });
});

import { catalogoRecursos } from '../descansoCorto';
import { recursosPersonaje } from '../recursos';
import { limitesHabilidades, sobrantes } from '../limitesHabilidades';

describe('recursos añadidos a mano', () => {
  it('el catálogo pone primero los del personaje y los añadidos se recuperan en el descanso', () => {
    const p = nuevoPersonaje(); p.clase = 'Guerrero'; p.nivel = 3; p.subclase = 'Maestro del combate';
    const cat = catalogoRecursos(p, null);
    expect(cat[0].tuyo).toBe(true);
    const sup = cat.find((r) => r.id === 'dadosSupremacia')!;
    expect(sup.max).toBe(4);
    // Ahora sale solo (sin añadirlo a mano), se recupera en el descanso corto y no se repite si estaba añadido.
    p.recursosExtra = [{ id: sup.id, es: sup.es, ru: sup.ru, max: sup.max, corto: sup.corto }];
    expect(recursosPersonaje(p, null).filter((r) => r.id === 'dadosSupremacia').map((r) => !!r.extra)).toEqual([false]);
    p.recursosUsados = { dadosSupremacia: 3 };
    descansoCorto(p, null);
    expect(p.recursosUsados.dadosSupremacia).toBe(0);
    expect(recordatoriosCorto(p, null, null, false, ['dadosSupremacia']).some((t) => t.startsWith('Dados de supremacía'))).toBe(false);
    expect(catalogoRecursos(p, null, ['dadosSupremacia']).some((r) => r.id === 'dadosSupremacia')).toBe(false);
  });
});

describe('límites de habilidades', () => {
  it('suma rasgos y dotes y marca de más las últimas', () => {
    const p = nuevoPersonaje(); p.raza = 'Semiorcos'; p.clase = 'Pícaro'; p.nivel = 1;
    p.dotes = [{ nombre: 'Experto en habilidades' } as never];
    const clase = { atributos: { habilidadesN: 4 }, tabla: [] } as never;
    const l = limitesHabilidades(p, clase, null);
    expect(l.comp).toBe(4 + 2 + 1);
    expect(l.pericia).toBe(2 + 1);
    expect([...sobrantes(['a', 'b', 'c'], 2, ['c', 'a', 'b'], [])]).toEqual(['b']);
  });
});

describe('recursos propios', () => {
  it('no se recuperan solos con ningún descanso', () => {
    const p = nuevoPersonaje();
    p.recursosExtra = [{ id: 'a', es: 'A', ru: 'A', max: 2, recupera: 'corto' }, { id: 'b', es: 'B', ru: 'B', max: 2, recupera: 'largo' }];
    p.recursosUsados = { a: 2, b: 2 };
    descansoCorto(p, null);
    expect(p.recursosUsados).toEqual({ a: 2, b: 2 });
    descansoLargo(p);
    expect(p.recursosUsados).toEqual({ a: 2, b: 2 });
  });
});

import { car, valorPrueba } from '../rules';
describe('efectos del máster en características', () => {
  it('cambian el valor y las tiradas', () => {
    const p = nuevoPersonaje(); p.caracteristicas.FUE = 14;
    p.efectosCar = [{ id: '1', atributo: 'FUE', valor: -4, nota: 'descanso largo' }];
    expect(car(p, 'FUE')).toBe(10);
    expect(valorPrueba(p, 'FUE')).toBe(0);
    expect(p.caracteristicas.FUE).toBe(14);
  });
});
