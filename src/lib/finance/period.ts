import { addDays, clampedDate, dayOfWeek, diffDays, formatShortDate, parseISODate } from './dates';
import type { ISODate, PeriodConfig, PeriodRange } from './types';

type MonthlyConfig = Extract<PeriodConfig, { type: 'mensual' | 'quincenal' }>;

/** Semanal o catorcenal: días que dura cada periodo. null si va por días del mes. */
export function fixedLength(config: PeriodConfig): number | null {
  if (config.type === 'semanal') return 7;
  if (config.type === 'catorcenal') return 14;
  return null;
}

/** Días de inicio ordenados para la configuración. */
function startDays(config: MonthlyConfig): number[] {
  if (config.type === 'mensual') return [config.startDay];
  const a = Math.min(config.startDay1, config.startDay2);
  const b = Math.max(config.startDay1, config.startDay2);
  return a === b ? [a] : [a, b];
}

/** Inicios de periodo que caen en un mes dado (ya ajustados al último día). */
function startsInMonth(config: MonthlyConfig, year: number, month: number): ISODate[] {
  const set = new Set(startDays(config).map((d) => clampedDate(year, month, d)));
  return [...set].sort();
}

/** Último inicio de periodo ≤ fecha */
function startOnOrBefore(config: MonthlyConfig, date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  for (let back = 0; back <= 2; back++) {
    const starts = startsInMonth(config, year, month - back).filter((s) => s <= date);
    const last = starts[starts.length - 1];
    if (last) return last;
  }
  throw new Error('No se encontró inicio de periodo');
}

/** Primer inicio de periodo > fecha */
function startAfter(config: MonthlyConfig, date: ISODate): ISODate {
  const { year, month } = parseISODate(date);
  for (let fwd = 0; fwd <= 2; fwd++) {
    const first = startsInMonth(config, year, month + fwd).find((s) => s > date);
    if (first) return first;
  }
  throw new Error('No se encontró siguiente periodo');
}

export function getPeriodForDate(config: PeriodConfig, date: ISODate): PeriodRange {
  const len = fixedLength(config);
  if (len !== null && (config.type === 'semanal' || config.type === 'catorcenal')) {
    // Cuántos periodos completos hay entre la fecha de pago y la fecha (también hacia atrás)
    const k = Math.floor(diffDays(config.anchor, date) / len);
    const start = addDays(config.anchor, k * len);
    return { start, end: addDays(start, len - 1) };
  }
  const monthly = config as MonthlyConfig;
  const start = startOnOrBefore(monthly, date);
  const end = addDays(startAfter(monthly, start), -1);
  return { start, end };
}

export function getNextPeriod(config: PeriodConfig, period: PeriodRange): PeriodRange {
  return getPeriodForDate(config, addDays(period.end, 1));
}

export function getPreviousPeriod(config: PeriodConfig, period: PeriodRange): PeriodRange {
  return getPeriodForDate(config, addDays(period.start, -1));
}

/** Días que faltan del periodo, incluyendo hoy. */
export function daysRemaining(period: PeriodRange, today: ISODate): number {
  if (today > period.end) return 0;
  const from = today < period.start ? period.start : today;
  return diffDays(from, period.end) + 1;
}

export function periodLength(period: PeriodRange): number {
  return diffDays(period.start, period.end) + 1;
}

/**
 * Cuántos periodos hay desde el que contiene `today` hasta el que contiene `target`
 * (ambos incluidos). 0 si la fecha ya pasó.
 */
export function countPeriodsUntil(config: PeriodConfig, today: ISODate, target: ISODate): number {
  const current = getPeriodForDate(config, today);
  if (target < current.start) return 0;
  let count = 1;
  let p = current;
  while (target > p.end) {
    p = getNextPeriod(config, p);
    count++;
    if (count > 1000) break;
  }
  return count;
}

/**
 * Periodos que hay que crear desde el último guardado (exclusivo) hasta el actual.
 * Con tope para que un usuario que vuelve después de mucho no genere años de datos.
 */
export function periodsToCreate(
  config: PeriodConfig,
  lastStoredStart: ISODate | null,
  today: ISODate,
  max = 6,
): PeriodRange[] {
  const current = getPeriodForDate(config, today);
  if (!lastStoredStart) return [current];
  if (lastStoredStart >= current.start) return [];
  const out: PeriodRange[] = [];
  let p = getNextPeriod(config, getPeriodForDate(config, lastStoredStart));
  while (p.start <= current.start) {
    out.push(p);
    p = getNextPeriod(config, p);
  }
  return out.slice(-max);
}

export type PeriodNoun = 'semana' | 'catorcena' | 'quincena' | 'mes';

export function periodNoun(config: PeriodConfig): PeriodNoun {
  switch (config.type) {
    case 'semanal':
      return 'semana';
    case 'catorcenal':
      return 'catorcena';
    case 'quincenal':
      return 'quincena';
    default:
      return 'mes';
  }
}

export interface PeriodWords {
  noun: PeriodNoun;
  plural: string;
  /** "Esta quincena" / "Este mes" */
  this: string;
  /** "La próxima quincena" / "El próximo mes" */
  next: string;
  /** "la quincena" / "el mes" */
  the: string;
}

/** Palabras para hablar del periodo según la frecuencia del ingreso (género incluido). */
export function periodWords(noun: PeriodNoun): PeriodWords {
  if (noun === 'mes') {
    return { noun, plural: 'meses', this: 'Este mes', next: 'El próximo mes', the: 'el mes' };
  }
  return {
    noun,
    plural: `${noun}s`,
    this: `Esta ${noun}`,
    next: `La próxima ${noun}`,
    the: `la ${noun}`,
  };
}

/** Días que dura un periodo típico (para estimar cuántos caben en un mes). */
export function typicalLength(config: PeriodConfig): number {
  return fixedLength(config) ?? (config.type === 'quincenal' ? 15 : 30);
}

export const PERIOD_TYPE_LABELS: Record<PeriodConfig['type'], string> = {
  semanal: 'Semanal',
  catorcenal: 'Catorcenal',
  quincenal: 'Quincenal',
  mensual: 'Mensual',
};

/** Fechas para elegir el último día de pago: hoy y los 6 (semanal) o 13 (catorcenal) anteriores. */
export function paydayChoices(type: 'semanal' | 'catorcenal', today: ISODate): ISODate[] {
  const n = type === 'semanal' ? 7 : 14;
  return Array.from({ length: n }, (_, i) => addDays(today, -i));
}

/** Configuración por defecto al cambiar de frecuencia. */
export function defaultPeriodConfig(type: PeriodConfig['type'], today: ISODate): PeriodConfig {
  switch (type) {
    case 'mensual':
      return { type, startDay: 1 };
    case 'quincenal':
      return { type, startDay1: 1, startDay2: 16 };
    default:
      return { type, anchor: today };
  }
}

/** Qué falta para poder guardar la configuración (null si está bien). */
export function periodConfigProblem(config: PeriodConfig): string | null {
  if (config.type === 'quincenal' && config.startDay1 === config.startDay2) {
    return 'Elige dos días distintos.';
  }
  return null;
}

/** Periodos al año (para pasar presupuestos por periodo a "al mes"). */
export function periodsPerYear(config: PeriodConfig): number {
  switch (config.type) {
    case 'semanal':
      return 52;
    case 'catorcenal':
      return 26;
    case 'quincenal':
      return 24;
    default:
      return 12;
  }
}

/** "quincenal (días 1 y 16)", "semanal (los viernes)", "catorcenal (cobras el 4 dic)". */
export function periodSummaryLabel(config: PeriodConfig): string {
  switch (config.type) {
    case 'quincenal':
      return `quincenal (días ${config.startDay1} y ${config.startDay2})`;
    case 'mensual':
      return `mensual (día ${config.startDay})`;
    case 'semanal':
      return `semanal (los ${WEEKDAY_PLURAL[dayOfWeek(config.anchor)] ?? 'días de pago'})`;
    default:
      return `catorcenal (cada 14 días desde el ${formatShortDate(config.anchor)})`;
  }
}

const WEEKDAY_PLURAL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
