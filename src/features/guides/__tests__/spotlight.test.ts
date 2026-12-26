import {
  arrowOffset,
  holeFor,
  innerOf,
  lerpHole,
  placeCardForHole,
  spotlightPath,
} from '../spotlight';

describe('spotlight de las guías', () => {
  it('el hueco sigue la forma del elemento con margen parejo', () => {
    // Tarjeta con radio 20: el hueco crece 4 por lado y su radio también (concéntrico)
    expect(holeFor({ x: 16, y: 100, width: 358, height: 200 }, 20)).toEqual({
      x: 12,
      y: 96,
      width: 366,
      height: 208,
      r: 24,
    });
    // Botón redondo (pill): el radio es la mitad del alto
    const pill = holeFor({ x: 160, y: 700, width: 64, height: 64 }, 'pill');
    expect(pill.r).toBe(36);
    expect(pill.width).toBe(72);
    // Nunca un radio más grande que la mitad del lado corto
    expect(holeFor({ x: 0, y: 0, width: 300, height: 40 }, 999).r).toBe(24);
  });

  it('el oscuro es la pantalla menos el hueco (evenodd), con esquinas redondas', () => {
    const d = spotlightPath(390, 844, { x: 10, y: 94, width: 370, height: 212, r: 26 });
    expect(d.startsWith('M0 0H390V844H0Z')).toBe(true);
    // El hueco empieza después de la esquina redonda y usa arcos
    expect(d).toContain('M36 94');
    expect(d.match(/A26 26/g)?.length).toBe(4);
  });

  it('sin hueco, solo se oscurece la pantalla', () => {
    expect(spotlightPath(390, 844, null)).toBe('M0 0H390V844H0Z');
  });

  it('la flecha apunta al centro del elemento sin salirse de la tarjeta', () => {
    // Tarjeta de x=16 a x=374; elemento centrado en 195
    expect(arrowOffset(195, 16, 358, 16)).toBe(171);
    // Elemento pegado a la orilla: la flecha se queda dentro de las esquinas
    expect(arrowOffset(5, 16, 358, 16)).toBe(24);
    expect(arrowOffset(389, 16, 358, 16)).toBe(318);
  });

  it('la tarjeta no tapa el hueco ni su anillo', () => {
    const hole = { x: 10, y: 94, width: 370, height: 212, r: 26 };
    const below = placeCardForHole(hole, 844, 160);
    expect(below.where).toBe('abajo');
    expect(below.top).toBeGreaterThanOrEqual(hole.y + hole.height + 12);
    const low = { x: 160, y: 760, width: 76, height: 76, r: 38 };
    const above = placeCardForHole(low, 844, 160);
    expect(above.where).toBe('arriba');
    expect(above.top + 160).toBeLessThanOrEqual(low.y - 12);
    expect(placeCardForHole(null, 844, 160).where).toBe('centro');
  });

  it('la transición entre pasos interpola el hueco', () => {
    const a = { x: 0, y: 0, width: 100, height: 100, r: 10 };
    const b = { x: 100, y: 200, width: 50, height: 50, r: 30 };
    expect(lerpHole(a, b, 0)).toEqual(a);
    expect(lerpHole(a, b, 1)).toEqual(b);
    expect(lerpHole(a, b, 0.5)).toEqual({ x: 50, y: 100, width: 75, height: 75, r: 20 });
  });

  it('el margen se oscurece a medias: solo el elemento queda iluminado (sin marco blanco)', () => {
    const hole = holeFor({ x: 16, y: 100, width: 358, height: 200 }, 20);
    expect(innerOf(hole)).toEqual({ x: 16, y: 100, width: 358, height: 200, r: 20 });
    const pill = holeFor({ x: 160, y: 700, width: 64, height: 64 }, 'pill');
    expect(innerOf(pill).r).toBe(32);
  });
});
