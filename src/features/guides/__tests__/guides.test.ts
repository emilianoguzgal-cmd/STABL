import {
  GUIDES,
  GUIDE_IDS,
  GUIDE_INFO,
  advanceGuide,
  isLastStep,
  parseSeen,
  placeCard,
  serializeSeen,
  shouldShowGuide,
  stepLabel,
} from '../guides';
import { revealOffset } from '../spotlight';

describe('guías de la primera vez', () => {
  it('cada pantalla tiene de 2 a 4 pasos con textos cortos', () => {
    expect([...GUIDE_IDS].sort()).toEqual(
      [
        'agregar',
        'ajustes',
        'analisis',
        'anuales',
        'compartidos',
        'compartidosGrupo',
        'exportar',
        'gastos',
        'gastosPresupuestos',
        'gastosRecibos',
        'grupos',
        'historial',
        'inicio',
        'meAlcanza',
        'metas',
        'multimoneda',
        'prestamos',
        'reparto',
        'suscripciones',
        'tarjetas',
        'temas',
      ].sort(),
    );
    for (const id of GUIDE_IDS) {
      expect(GUIDES[id].length).toBeGreaterThanOrEqual(2);
      expect(GUIDES[id].length).toBeLessThanOrEqual(4);
      for (const s of GUIDES[id]) {
        expect(s.title.split(' ').length).toBeLessThanOrEqual(8);
        expect((s.body ?? '').length).toBeLessThanOrEqual(45);
      }
    }
  });

  it('los ejemplos del megaprompt están en Inicio', () => {
    expect(GUIDES.inicio.map((s) => s.title)).toEqual([
      'Esto es lo que puedes gastar',
      'Lo que tienes y lo que falta pagar',
      'Toca aquí para registrar',
    ]);
  });

  it('sale una sola vez', () => {
    expect(shouldShowGuide(new Set(), 'inicio', false)).toBe(true);
    expect(shouldShowGuide(new Set(['inicio']), 'inicio', false)).toBe(false);
    expect(shouldShowGuide(new Set(['inicio']), 'metas', false)).toBe(true);
  });

  it('las guías de funciones Pro solo salen con Pro activo', () => {
    const pro = GUIDE_IDS.filter((id) => GUIDE_INFO[id].pro).sort();
    expect(pro).toEqual(
      [
        'analisis',
        'anuales',
        'exportar',
        'meAlcanza',
        'multimoneda',
        'reparto',
        'tarjetas',
        'temas',
      ].sort(),
    );
    expect(shouldShowGuide(new Set(), 'tarjetas', false)).toBe(false);
    expect(shouldShowGuide(new Set(), 'tarjetas', true)).toBe(true);
    expect(shouldShowGuide(new Set(['tarjetas']), 'tarjetas', true)).toBe(false);
  });

  it('las presupuestos mencionan las alertas al 80% y 100%', () => {
    expect(GUIDES.gastosPresupuestos.some((s) => s.title.includes('80%'))).toBe(true);
  });

  it('cada guía tiene nombre para la tabla de Ajustes', () => {
    for (const id of GUIDE_IDS) expect(GUIDE_INFO[id].name.length).toBeGreaterThan(2);
  });

  it('Siguiente avanza y termina en el último; Saltar termina', () => {
    let p = advanceGuide({ id: 'inicio', index: 0 }, 'next');
    expect(p).toEqual({ id: 'inicio', index: 1 });
    expect(stepLabel(p!)).toBe('2 de 3');
    p = advanceGuide(p!, 'next');
    expect(isLastStep(p!)).toBe(true);
    expect(advanceGuide(p!, 'next')).toBeNull();
    expect(advanceGuide({ id: 'inicio', index: 0 }, 'skip')).toBeNull();
  });

  it('guarda y lee lo visto (tolera basura)', () => {
    expect(parseSeen(serializeSeen(new Set(['metas', 'inicio'])))).toEqual(
      new Set(['inicio', 'metas']),
    );
    expect(parseSeen(null).size).toBe(0);
    expect(parseSeen('{no json').size).toBe(0);
    expect(parseSeen('[1,"inicio"]')).toEqual(new Set(['inicio']));
  });

  it('la tarjeta va abajo, arriba o al centro', () => {
    expect(placeCard({ x: 0, y: 100, width: 300, height: 50 }, 800, 150)).toEqual({
      top: 162,
      where: 'abajo',
    });
    expect(placeCard({ x: 0, y: 700, width: 300, height: 60 }, 800, 150)).toEqual({
      top: 538,
      where: 'arriba',
    });
    expect(placeCard(null, 800, 150)).toEqual({ top: 325, where: 'centro' });
  });
});

describe('desplazar para ver el elemento de la guía', () => {
  const base = { view: { y: 100, height: 600 }, screenHeight: 800, cardHeight: 170, margin: 16 };
  it('si ya se ve con lugar para la tarjeta, no se mueve', () => {
    expect(
      revealOffset({ ...base, target: { x: 0, y: 200, width: 100, height: 80 }, offset: 0 }),
    ).toBeNull();
  });
  it('si está abajo, fuera de la pantalla, baja hasta dejarlo arriba', () => {
    expect(
      revealOffset({ ...base, target: { x: 0, y: 900, width: 100, height: 80 }, offset: 50 }),
    ).toBe(50 + 900 - 116);
  });
  it('si quedó arriba, tapado, sube (sin pasar de 0)', () => {
    expect(
      revealOffset({ ...base, target: { x: 0, y: 40, width: 100, height: 80 }, offset: 300 }),
    ).toBe(300 + 40 - 116);
    expect(
      revealOffset({ ...base, target: { x: 0, y: -500, width: 100, height: 80 }, offset: 100 }),
    ).toBe(0);
  });
  it('si se ve pero no cabe la tarjeta, se acomoda', () => {
    expect(
      revealOffset({ ...base, target: { x: 0, y: 180, width: 100, height: 460 }, offset: 0 }),
    ).toBe(180 - 116);
  });
});
