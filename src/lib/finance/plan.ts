import { sumCents, type Cents } from '../money';
import { billHistoryOf, dueAmount, isScheduledKind } from './bills';
import { clampedDate, formatShortDate, parseISODate } from './dates';
import { getNextPeriod, getPeriodForDate, periodWords, type PeriodNoun } from './period';
import { dueDatesInRange } from './schedule';
import type { ISODate, PeriodConfig, PeriodRange, Schedule, TemplateKind } from './types';

/**
 * Plan de periodos y "Apartar para después".
 *
 * Para cada periodo que viene (hasta completar un mes desde el inicio del actual):
 *   ingreso esperado − pagos (fijos, recibos estimados, tarjetas, presupuestos) = diferencia.
 * Si alguno queda negativo, lo que falta se aparta desde hoy: se resta del Saldo libre actual.
 * Un sobrante de un periodo intermedio sí ayuda a cubrir uno posterior (el dinero ya llegó);
 * uno posterior nunca cubre a uno anterior.
 */
export type PlanItemKind = 'fijo' | 'recibo' | 'tarjeta' | 'presupuesto';

export interface PlanItem {
  kind: PlanItemKind;
  name: string;
  amount: Cents;
  /** null en presupuestos (se gastan a lo largo del periodo) */
  date: ISODate | null;
}

export interface PlannedPeriod {
  range: PeriodRange;
  income: Cents;
  items: PlanItem[];
  payments: Cents;
  /** ingreso − pagos (negativo = faltante) */
  diff: Cents;
}

export interface PlanTemplate {
  id: string;
  name: string;
  kind: TemplateKind;
  amount: Cents;
  isActive?: boolean;
  schedule?: Schedule | null;
}

export interface PlanTx {
  id: string;
  type: string;
  status: string;
  date: ISODate;
  amount: Cents;
  templateId?: string | null;
}

export interface PlanCardDue {
  name: string;
  dueDate: ISODate;
  amount: Cents;
}

export interface PeriodPlanInput {
  config: PeriodConfig;
  current: PeriodRange;
  /** Ingreso esperado por periodo: el fijo, o el mínimo estimado si es variable */
  incomePerPeriod: Cents;
  templates: readonly PlanTemplate[];
  /** Movimientos (para el historial de recibos y no contar dos veces lo ya generado) */
  transactions: readonly PlanTx[];
  /** Estados de cuenta sin pagar de todas las tarjetas (Pro) */
  cardDues?: readonly PlanCardDue[];
}

/** Mismo día del mes siguiente (o el último, si no existe). */
function oneMonthAfter(date: ISODate): ISODate {
  const { year, month, day } = parseISODate(date);
  return clampedDate(year, month + 1, day);
}

/**
 * Periodos que siguen al actual hasta completar un mes desde su inicio (al menos uno):
 * quincenal → 1, catorcenal → 2, semanal → 4 o 5, mensual → 1.
 */
export function upcomingPeriods(config: PeriodConfig, current: PeriodRange): PeriodRange[] {
  const limit = oneMonthAfter(current.start);
  const out: PeriodRange[] = [];
  let p = getNextPeriod(config, current);
  while (out.length === 0 || (p.start < limit && out.length < 6)) {
    out.push(p);
    p = getNextPeriod(config, p);
  }
  return out;
}

/** Lo que hay que pagar en un periodo que todavía no empieza. */
export function planPeriod(input: PeriodPlanInput, range: PeriodRange): PlannedPeriod {
  const items: PlanItem[] = [];
  const existing = new Set(
    input.transactions.filter((t) => t.templateId).map((t) => `${t.templateId}|${t.date}`),
  );
  // Pendientes que ya existen con fecha en ese periodo
  for (const t of input.transactions) {
    if (t.type !== 'gasto' || t.status !== 'pendiente') continue;
    if (t.date < range.start || t.date > range.end) continue;
    const tpl = input.templates.find((x) => x.id === t.templateId);
    items.push({
      kind: tpl?.kind === 'recibo' ? 'recibo' : 'fijo',
      name: tpl?.name ?? 'Pago',
      amount: t.amount,
      date: t.date,
    });
  }
  for (const tpl of input.templates) {
    if (tpl.isActive === false) continue;
    if (tpl.kind === 'variable') {
      if (tpl.amount > 0) {
        items.push({ kind: 'presupuesto', name: tpl.name, amount: tpl.amount, date: null });
      }
      continue;
    }
    if (!isScheduledKind(tpl.kind) || !tpl.schedule) continue;
    const history = tpl.kind === 'recibo' ? billHistoryOf(tpl.id, input.transactions) : undefined;
    for (const d of dueDatesInRange(tpl.schedule, range.start, range.end)) {
      if (existing.has(`${tpl.id}|${d}`)) continue;
      items.push({
        kind: tpl.kind === 'recibo' ? 'recibo' : 'fijo',
        name: tpl.name,
        amount: dueAmount(tpl, d, history),
        date: d,
      });
    }
  }
  for (const c of input.cardDues ?? []) {
    if (c.amount > 0 && c.dueDate >= range.start && c.dueDate <= range.end) {
      items.push({ kind: 'tarjeta', name: c.name, amount: c.amount, date: c.dueDate });
    }
  }
  items.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  const payments = sumCents(items.map((i) => i.amount));
  return {
    range,
    income: input.incomePerPeriod,
    items,
    payments,
    diff: input.incomePerPeriod - payments,
  };
}

export function buildPeriodPlan(input: PeriodPlanInput): PlannedPeriod[] {
  return upcomingPeriods(input.config, input.current).map((r) => planPeriod(input, r));
}

/** Lo que hay que apartar hoy para que ningún periodo que viene quede en negativo. */
export function reserveNeeded(periods: readonly Pick<PlannedPeriod, 'diff'>[]): Cents {
  let running = 0;
  let worst = 0;
  for (const p of periods) {
    running += p.diff;
    worst = Math.min(worst, running);
  }
  return worst < 0 ? -worst : 0;
}

export interface ReservePlan {
  /** Lo que haría falta apartar */
  needed: Cents;
  /** Lo que sí se aparta (no más que el Saldo libre que hay) */
  reserved: Cents;
  /** Lo que falta aun apartando todo */
  uncovered: Cents;
  /** Primer periodo que queda en negativo */
  firstShort: { range: PeriodRange; index: number; shortfall: Cents } | null;
}

/** Cuánto apartar del Saldo libre actual (sin contar lo apartado). */
export function planReserve(saldoLibre: Cents, periods: readonly PlannedPeriod[]): ReservePlan {
  const needed = reserveNeeded(periods);
  const reserved = Math.min(needed, Math.max(0, saldoLibre));
  const index = periods.findIndex((p) => p.diff < 0);
  const first = index >= 0 ? periods[index] : undefined;
  return {
    needed,
    reserved,
    uncovered: needed - reserved,
    firstShort: first ? { range: first.range, index, shortfall: -first.diff } : null,
  };
}

/** "La próxima quincena" o "La quincena del 15 ene". */
export function periodLabel(noun: PeriodNoun, range: PeriodRange, index: number): string {
  const w = periodWords(noun);
  if (index === 0) return w.next;
  const the = w.the.charAt(0).toUpperCase() + w.the.slice(1);
  return `${the} del ${formatShortDate(range.start)}`;
}

/**
 * Aviso del Home (solo cuando aplica). `money` da formato a los montos (pesos enteros).
 * - "La próxima quincena te faltan $2,000. Aparta $2,000 de esta."
 * - "La próxima quincena te faltan $5,000. Aunque apartes todo, te faltarían $1,000."
 */
export function reserveNotice(
  plan: ReservePlan,
  noun: PeriodNoun,
  money: (c: Cents) => string,
): string | null {
  if (!plan.firstShort || plan.needed <= 0) return null;
  const who = periodLabel(noun, plan.firstShort.range, plan.firstShort.index);
  const lack = `${who} te faltan ${money(plan.needed)}.`;
  const thisOne = noun === 'mes' ? 'este' : 'esta';
  if (plan.uncovered <= 0) return `${lack} Aparta ${money(plan.reserved)} de ${thisOne}.`;
  if (plan.reserved <= 0) return `${lack} Hoy no tienes de dónde apartar.`;
  return `${lack} Aunque apartes ${money(plan.reserved)}, te faltarían ${money(plan.uncovered)}.`;
}

/** Periodo de una fecha que puede estar varios periodos adelante. */
export function periodOf(config: PeriodConfig, date: ISODate): PeriodRange {
  return getPeriodForDate(config, date);
}
