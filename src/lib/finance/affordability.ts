import { sumCents, type Cents } from '../money';
import {
  cardRoom,
  dueDateFor,
  installmentAmounts,
  statementCutFor,
  type CreditCard,
  type Statement,
} from './cards';
import { clampedDate, formatShortDate, parseISODate } from './dates';
import { periodOf, planPeriod, planReserve, upcomingPeriods, type PeriodPlanInput } from './plan';
import { computePeriodSummary } from './summary';
import type { ISODate, SummaryInput } from './types';

/**
 * "¿Me alcanza?": cómo quedaría el Saldo libre con una compra, sin guardar nada.
 * - Efectivo/débito: sale de la cuenta hoy.
 * - Tarjeta: primero, que quepa en el crédito disponible (límite − lo que se debe).
 *   Luego, que el pago te alcance: si vence en este periodo resta del Saldo libre; si vence en
 *   uno de los que vienen, entra al plan de periodos y puede subir lo que hay que apartar hoy.
 * - MSI: igual, mensualidad por mensualidad; además dice cuánto sube el pago mensual.
 */
export type AffordMode = 'efectivo' | 'tarjeta' | 'msi';

export interface AffordGoals {
  /** Lo que falta apartar este periodo según los planes de las metas con fecha */
  planRemaining: Cents;
  /** Total ahorrado en metas */
  saved: Cents;
}

export type GoalsImpact =
  | { kind: 'no'; amount: 0 }
  /** Te deja `amount` por debajo de lo que toca apartar este periodo */
  | { kind: 'plan'; amount: Cents }
  /** Tendrías que tomar `amount` de lo ahorrado en tus metas */
  | { kind: 'ahorro'; amount: Cents };

/**
 * Por qué no alcanza:
 * - 'limite': no cabe en el crédito disponible de la tarjeta.
 * - 'saldo': el Saldo libre de hoy quedaría en negativo.
 * - 'pago': cabe en la tarjeta, pero el día del pago faltaría dinero.
 * - 'despues': hoy sí, pero un periodo que viene quedaría sin cubrir.
 */
export type AffordReason = 'limite' | 'saldo' | 'pago' | 'despues';

export interface AffordCard {
  cutDate: ISODate;
  dueDate: ISODate;
  /** Estado de cuenta de ese corte con esta compra */
  statementAfter: Cents;
  dueThisPeriod: boolean;
  /** Sin límite registrado: no se puede revisar si cabe */
  limitUnknown: boolean;
  /** Crédito disponible antes de la compra (null sin límite) */
  available: Cents | null;
  /** Lo que falta el día del pago (0 si alcanza) */
  payShortfall: Cents;
}

export interface AffordResult {
  valid: boolean;
  saldoBefore: Cents;
  saldoAfter: Cents;
  fits: boolean;
  reason: AffordReason | null;
  /** Cuánto falta (según la razón) */
  shortfall: Cents;
  /** Lo que habría que apartar para los periodos que vienen, con esta compra */
  reserveAfter: Cents;
  goals: GoalsImpact;
  card?: AffordCard;
  msi?: { monthly: Cents; months: number; before: Cents; after: Cents; firstCut: ISODate };
}

/** Plan de periodos para "¿Me alcanza?" (sin él, solo se revisa el periodo actual). */
export type AffordPlan = PeriodPlanInput;

/** Corte `i` meses después del primero (como las mensualidades MSI). */
function cutAfter(cutDay: number, firstCut: ISODate, i: number): ISODate {
  const { year, month } = parseISODate(firstCut);
  return clampedDate(year, month + i, cutDay);
}

export function canIAfford(args: {
  input: SummaryInput;
  amount: Cents;
  mode: AffordMode;
  months?: number;
  card?: { card: CreditCard; statements: readonly Statement[] };
  goals?: AffordGoals;
  /** Lo que ya pagas al mes en MSI (todas las tarjetas) */
  msiMonthlyNow?: Cents;
  plan?: AffordPlan;
}): AffordResult {
  const { input, amount, mode, plan } = args;
  const before = computePeriodSummary(input).saldoLibre;
  const noGoals: GoalsImpact = { kind: 'no', amount: 0 };
  if (!(amount > 0)) {
    return {
      valid: false,
      saldoBefore: before,
      saldoAfter: before,
      fits: before >= 0,
      reason: null,
      shortfall: 0,
      reserveAfter: input.reserve ?? 0,
      goals: noGoals,
    };
  }

  // Cargos nuevos a tarjeta: [fecha límite, monto] por mensualidad
  const newDues: { dueDate: ISODate; amount: Cents }[] = [];
  let card: AffordCard | undefined;
  let msi: AffordResult['msi'];
  let extraThisPeriod = 0;
  let extraTx = false;

  if (mode === 'efectivo' || !args.card) {
    extraTx = true;
  } else {
    const c = args.card.card;
    const cutDate = statementCutFor(c.cutDay, input.today);
    const dueDate = dueDateFor(cutDate, c.dueDay);
    const months = mode === 'msi' ? Math.max(2, args.months ?? 2) : 1;
    const parts = installmentAmounts(amount, months);
    parts.forEach((part, i) => {
      const cut = cutAfter(c.cutDay, cutDate, i);
      const due = dueDateFor(cut, c.dueDay);
      newDues.push({ dueDate: due, amount: part });
      if (due <= input.period.end) extraThisPeriod += part;
    });
    const charge = parts[0] ?? amount;
    const open = args.card.statements.find((s) => s.cutDate === cutDate);
    const room = cardRoom(c, args.card.statements);
    card = {
      cutDate,
      dueDate,
      statementAfter: (open?.total ?? 0) + charge,
      dueThisPeriod: dueDate <= input.period.end,
      limitUnknown: room.available === null,
      available: room.available,
      payShortfall: 0,
    };
    if (mode === 'msi') {
      const now = args.msiMonthlyNow ?? 0;
      msi = { monthly: charge, months, before: now, after: now + charge, firstCut: cutDate };
    }
  }

  const withPurchase: SummaryInput = {
    ...input,
    cardDues: (input.cardDues ?? 0) + extraThisPeriod,
    transactions: extraTx
      ? [
          ...input.transactions,
          { id: '__alcanza__', type: 'gasto', amount, status: 'pagado', date: input.today },
        ]
      : input.transactions,
  };

  let after: Cents;
  let gap: Cents; // negativo = falta dinero hoy o en un periodo que viene
  let reserveAfter = input.reserve ?? 0;
  if (plan) {
    const base = computePeriodSummary({ ...withPurchase, reserve: 0 }).saldoLibre;
    const planWith: PeriodPlanInput = {
      ...plan,
      cardDues: [
        ...(plan.cardDues ?? []),
        ...newDues
          .filter((d) => d.dueDate > input.period.end)
          .map((d) => ({ name: args.card?.card.name ?? 'Tarjeta', ...d })),
      ],
    };
    const periods = upcomingPeriods(plan.config, plan.current).map((r) => planPeriod(planWith, r));
    const r = planReserve(base, periods);
    reserveAfter = r.reserved;
    after = base - r.reserved;
    gap = base - r.needed;
    // Pagos que vencen más allá del plan: ¿alcanza la quincena de la fecha límite?
    if (card && !card.dueThisPeriod) {
      const last = periods[periods.length - 1]?.range.end ?? input.period.end;
      if (card.dueDate > last) {
        const p = planPeriod(planWith, periodOf(plan.config, card.dueDate));
        card.payShortfall = Math.max(0, -p.diff);
      } else if (gap < 0) {
        card.payShortfall = -gap;
      }
    }
  } else {
    after = computePeriodSummary(withPurchase).saldoLibre;
    gap = after;
  }

  let reason: AffordReason | null = null;
  let shortfall = 0;
  if (card && card.available !== null && amount > card.available) {
    reason = 'limite';
    shortfall = amount - Math.max(0, card.available);
  } else if (after < 0) {
    reason = 'saldo';
    shortfall = -after;
  } else if (card && card.payShortfall > 0) {
    reason = 'pago';
    shortfall = card.payShortfall;
  } else if (gap < 0) {
    reason = 'despues';
    shortfall = -gap;
  }

  let goals: GoalsImpact = noGoals;
  if (args.goals) {
    if (after < 0 && args.goals.saved > 0) {
      goals = { kind: 'ahorro', amount: Math.min(-after, args.goals.saved) };
    } else if (args.goals.planRemaining > 0 && after < args.goals.planRemaining) {
      goals = { kind: 'plan', amount: args.goals.planRemaining - Math.max(0, after) };
    }
  }

  return {
    valid: true,
    saldoBefore: before,
    saldoAfter: after,
    fits: reason === null,
    reason,
    shortfall,
    reserveAfter,
    goals,
    card,
    msi,
  };
}

/** Lo que falta apartar este periodo: Σ max(0, plan por periodo − lo ya apartado en el periodo). */
export function goalsPlanRemaining(
  goals: readonly { perPeriod: Cents | null; contributedThisPeriod: Cents }[],
): Cents {
  return sumCents(
    goals.map((g) => (g.perPeriod ? Math.max(0, g.perPeriod - g.contributedThisPeriod) : 0)),
  );
}

/**
 * Frase principal de "¿Me alcanza?". `money` da formato (pesos enteros).
 * `next` es "la próxima quincena" (o semana, catorcena, mes), en minúsculas.
 */
export function affordHeadline(
  r: Pick<AffordResult, 'fits' | 'reason' | 'shortfall' | 'card'>,
  cardName: string | null,
  next: string,
  money: (c: Cents) => string,
): string {
  if (r.fits) return r.card ? 'Te alcanza y cabe en tu tarjeta' : 'Te alcanza';
  switch (r.reason) {
    case 'limite':
      return `No te alcanza. En ${cardName ?? 'tu tarjeta'} te quedan ${money(
        Math.max(0, r.card?.available ?? 0),
      )}.`;
    case 'pago':
      return `Cabe en tu tarjeta, pero el ${formatShortDate(
        r.card?.dueDate ?? '',
      )} te faltarían ${money(r.shortfall)} para pagarla.`;
    case 'despues':
      return `Hoy sí, pero ${next} te faltarían ${money(r.shortfall)}.`;
    default:
      return `No te alcanza. Te faltarían ${money(r.shortfall)}.`;
  }
}
