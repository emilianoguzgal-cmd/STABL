import {
  countPeriodsUntil,
  daysRemaining,
  getNextPeriod,
  getPeriodForDate,
  getPreviousPeriod,
  periodsToCreate,
  defaultPeriodConfig,
  paydayChoices,
  periodConfigProblem,
  periodLength,
  periodNoun,
  periodWords,
} from '../period';
import type { PeriodConfig } from '../types';

const mensual = (startDay: number): PeriodConfig => ({ type: 'mensual', startDay });
const quincenal = (startDay1: number, startDay2: number): PeriodConfig => ({
  type: 'quincenal',
  startDay1,
  startDay2,
});

describe('periodo mensual', () => {
  it('por defecto del 1 al último día', () => {
    expect(getPeriodForDate(mensual(1), '2026-11-28')).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
    });
    expect(getPeriodForDate(mensual(1), '2026-02-10')).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
  });

  it('inicio día 15 → del 15 al 14 del mes siguiente', () => {
    expect(getPeriodForDate(mensual(15), '2026-11-28')).toEqual({
      start: '2026-11-15',
      end: '2026-12-14',
    });
    expect(getPeriodForDate(mensual(15), '2026-11-10')).toEqual({
      start: '2026-10-15',
      end: '2026-11-14',
    });
    expect(getPeriodForDate(mensual(15), '2026-11-15').start).toBe('2026-11-15');
    expect(getPeriodForDate(mensual(15), '2026-11-14').end).toBe('2026-11-14');
  });

  it('día 31: en meses cortos usa el último día', () => {
    expect(getPeriodForDate(mensual(31), '2026-02-15')).toEqual({
      start: '2026-01-31',
      end: '2026-02-27',
    });
    expect(getPeriodForDate(mensual(31), '2026-02-28')).toEqual({
      start: '2026-02-28',
      end: '2026-03-30',
    });
    expect(getPeriodForDate(mensual(31), '2026-04-15')).toEqual({
      start: '2026-03-31',
      end: '2026-04-29',
    });
  });

  it('febrero bisiesto', () => {
    expect(getPeriodForDate(mensual(30), '2028-02-29')).toEqual({
      start: '2028-02-29',
      end: '2028-03-29',
    });
    expect(getPeriodForDate(mensual(30), '2028-02-28')).toEqual({
      start: '2028-01-30',
      end: '2028-02-28',
    });
    expect(getPeriodForDate(mensual(1), '2028-02-10').end).toBe('2028-02-29');
  });

  it('cruza el año', () => {
    expect(getPeriodForDate(mensual(20), '2027-01-05')).toEqual({
      start: '2026-12-20',
      end: '2027-01-19',
    });
  });
});

describe('periodo quincenal', () => {
  it('por defecto 1 y 16', () => {
    expect(getPeriodForDate(quincenal(1, 16), '2026-11-28')).toEqual({
      start: '2026-11-16',
      end: '2026-11-30',
    });
    expect(getPeriodForDate(quincenal(1, 16), '2026-11-03')).toEqual({
      start: '2026-11-01',
      end: '2026-11-15',
    });
    expect(getPeriodForDate(quincenal(1, 16), '2026-12-31')).toEqual({
      start: '2026-12-16',
      end: '2026-12-31',
    });
  });

  it('15 y 30 con febrero', () => {
    expect(getPeriodForDate(quincenal(15, 30), '2026-02-20')).toEqual({
      start: '2026-02-15',
      end: '2026-02-27',
    });
    expect(getPeriodForDate(quincenal(15, 30), '2026-02-28')).toEqual({
      start: '2026-02-28',
      end: '2026-03-14',
    });
    expect(getPeriodForDate(quincenal(15, 30), '2026-03-05')).toEqual({
      start: '2026-02-28',
      end: '2026-03-14',
    });
    expect(getPeriodForDate(quincenal(15, 30), '2026-01-10')).toEqual({
      start: '2025-12-30',
      end: '2026-01-14',
    });
    expect(getPeriodForDate(quincenal(15, 30), '2028-02-29')).toEqual({
      start: '2028-02-29',
      end: '2028-03-14',
    });
  });

  it('acepta los días en cualquier orden', () => {
    expect(getPeriodForDate(quincenal(16, 1), '2026-11-28')).toEqual(
      getPeriodForDate(quincenal(1, 16), '2026-11-28'),
    );
  });

  it('días personalizados 10 y 25', () => {
    expect(getPeriodForDate(quincenal(10, 25), '2026-11-05')).toEqual({
      start: '2026-10-25',
      end: '2026-11-09',
    });
  });
});

describe('navegación entre periodos', () => {
  it('siguiente y anterior', () => {
    const cfg = quincenal(1, 16);
    const p = getPeriodForDate(cfg, '2026-11-28');
    expect(getNextPeriod(cfg, p)).toEqual({ start: '2026-12-01', end: '2026-12-15' });
    expect(getPreviousPeriod(cfg, p)).toEqual({ start: '2026-11-01', end: '2026-11-15' });
  });

  it('días que faltan incluyen hoy', () => {
    const p = { start: '2026-11-16', end: '2026-11-30' };
    expect(daysRemaining(p, '2026-11-28')).toBe(3);
    expect(daysRemaining(p, '2026-11-30')).toBe(1);
    expect(daysRemaining(p, '2026-11-16')).toBe(15);
    expect(daysRemaining(p, '2026-12-01')).toBe(0);
  });

  it('cuenta periodos hasta una fecha (incluye el actual y el de la fecha)', () => {
    const cfg = quincenal(1, 16);
    expect(countPeriodsUntil(cfg, '2026-11-28', '2027-02-10')).toBe(6);
    expect(countPeriodsUntil(cfg, '2026-11-28', '2026-11-29')).toBe(1);
    expect(countPeriodsUntil(cfg, '2026-11-28', '2026-10-01')).toBe(0);
    expect(countPeriodsUntil(mensual(1), '2026-11-28', '2027-11-28')).toBe(13);
  });

  it('periodos por crear: desde el último guardado hasta hoy, sin duplicar', () => {
    const cfg = quincenal(1, 16);
    expect(periodsToCreate(cfg, null, '2026-11-28')).toEqual([
      { start: '2026-11-16', end: '2026-11-30' },
    ]);
    expect(periodsToCreate(cfg, '2026-11-16', '2026-11-28')).toEqual([]);
    expect(periodsToCreate(cfg, '2026-10-16', '2026-11-28')).toEqual([
      { start: '2026-11-01', end: '2026-11-15' },
      { start: '2026-11-16', end: '2026-11-30' },
    ]);
  });

  it('periodos por crear tiene tope para no rellenar años', () => {
    const cfg = quincenal(1, 16);
    const res = periodsToCreate(cfg, '2024-01-01', '2026-11-28', 4);
    expect(res).toHaveLength(4);
    expect(res[3]).toEqual({ start: '2026-11-16', end: '2026-11-30' });
  });
});

describe('ingreso semanal y catorcenal', () => {
  const semanal = { type: 'semanal', anchor: '2026-12-04' } as const; // viernes
  const catorcenal = { type: 'catorcenal', anchor: '2026-12-04' } as const;

  it('semana de pago a pago (7 días), también antes de la fecha de pago', () => {
    expect(getPeriodForDate(semanal, '2026-12-28')).toEqual({
      start: '2026-12-25',
      end: '2026-12-31',
    });
    expect(getPeriodForDate(semanal, '2026-12-25')).toEqual({
      start: '2026-12-25',
      end: '2026-12-31',
    });
    expect(getPeriodForDate(semanal, '2026-12-01')).toEqual({
      start: '2026-11-27',
      end: '2026-12-03',
    });
    expect(getNextPeriod(semanal, { start: '2026-12-25', end: '2026-12-31' })).toEqual({
      start: '2027-01-01',
      end: '2027-01-07',
    });
  });

  it('catorcena de 14 días que cruza de mes y de año', () => {
    expect(getPeriodForDate(catorcenal, '2026-12-28')).toEqual({
      start: '2026-12-18',
      end: '2026-12-31',
    });
    expect(getPeriodForDate(catorcenal, '2027-01-01')).toEqual({
      start: '2027-01-01',
      end: '2027-01-14',
    });
    expect(getPreviousPeriod(catorcenal, { start: '2026-12-18', end: '2026-12-31' })).toEqual({
      start: '2026-12-04',
      end: '2026-12-17',
    });
    expect(periodLength(getPeriodForDate(catorcenal, '2027-02-20'))).toBe(14);
  });

  it('cuenta periodos hasta una fecha y crea los que faltan', () => {
    expect(countPeriodsUntil(semanal, '2026-12-28', '2027-01-20')).toBe(4);
    expect(countPeriodsUntil(catorcenal, '2026-12-28', '2027-01-20')).toBe(3);
    expect(periodsToCreate(semanal, '2026-12-11', '2026-12-28')).toEqual([
      { start: '2026-12-18', end: '2026-12-24' },
      { start: '2026-12-25', end: '2026-12-31' },
    ]);
  });

  it('nombres según la frecuencia', () => {
    expect(periodNoun(semanal)).toBe('semana');
    expect(periodNoun(catorcenal)).toBe('catorcena');
    expect(periodWords('semana').next).toBe('La próxima semana');
    expect(periodWords('catorcena').this).toBe('Esta catorcena');
    expect(periodWords('mes').next).toBe('El próximo mes');
    expect(periodWords('quincena').plural).toBe('quincenas');
  });
});

describe('elegir la frecuencia del ingreso', () => {
  it('días de pago para elegir y configuración por defecto', () => {
    expect(paydayChoices('semanal', '2026-12-28')).toHaveLength(7);
    expect(paydayChoices('catorcenal', '2026-12-28')[13]).toBe('2026-12-15');
    expect(defaultPeriodConfig('catorcenal', '2026-12-28')).toEqual({
      type: 'catorcenal',
      anchor: '2026-12-28',
    });
    expect(periodConfigProblem({ type: 'quincenal', startDay1: 5, startDay2: 5 })).toBe(
      'Elige dos días distintos.',
    );
    expect(periodConfigProblem({ type: 'semanal', anchor: '2026-12-28' })).toBeNull();
  });
});
