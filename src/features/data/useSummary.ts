import { useMemo } from 'react';

import { useAnnualState } from '@/features/annual/data';
import { duesFor, useCardsState } from '@/features/cards/data';
import { loansForSummary, useLoans } from '@/features/loans/hooks';
import { sharedForSummary } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  allCardDues,
  buildPeriodPlan,
  computePeriodSummary,
  currentCardDebts,
  periodNoun,
  planReserve,
  todayIn,
  type CardDue,
  type PeriodNoun,
  type PeriodPlanInput,
  type PeriodSummary,
  type PlannedPeriod,
  type ReservePlan,
  type SummaryInput,
} from '@/lib/finance';
import { sumCents } from '@/lib/money';
import { useHasFeature } from '@/lib/plan';

import {
  periodConfigOf,
  toFinanceTemplate,
  toFinanceTx,
  type PeriodRow,
  type Profile,
  type TransactionRow,
} from './mappers';
import { buildSummaryInput } from './summaryInput';
import {
  useCategories,
  useCurrentPeriodRow,
  useGoalMovements,
  usePeriodTransactions,
  useProfile,
  useRecentTransactions,
  useTemplates,
} from './queries';

export { buildSummaryInput };

export interface CurrentSummary {
  loading: boolean;
  profile?: Profile;
  period?: PeriodRow;
  transactions: TransactionRow[];
  input?: SummaryInput;
  summary?: PeriodSummary;
  today: string;
  /** Pagos de tarjeta que van en "por pagar" este periodo */
  cardDues: CardDue[];
  /** Lo que debes hoy en tarjetas (estado por estado, con su fecha límite) */
  cardDebts: CardDue[];
  /** Plan de los periodos que vienen y lo apartado para cubrirlos */
  plan?: CurrentPlan;
}

export interface CurrentPlan {
  noun: PeriodNoun;
  periods: PlannedPeriod[];
  reserve: ReservePlan;
  /** Entrada del plan (para "¿Me alcanza?") */
  input: PeriodPlanInput;
}

/** Resumen del periodo actual (Tengo, Comprometido, Saldo libre, por día). */
export function useCurrentSummary(): CurrentSummary {
  const profile = useProfile();
  const { period, loading: periodLoading } = useCurrentPeriodRow();
  const txs = usePeriodTransactions(period?.id);
  const templates = useTemplates();
  const movements = useGoalMovements();
  const today = todayIn(profile.data?.timezone);
  const cards = useCardsState(today);
  const annualPro = useHasFeature('gastosAnuales');
  const annual = useAnnualState(profile.data, period, today);
  const loans = useLoans();
  const shared = useShared();
  const categories = useCategories();
  const recent = useRecentTransactions();
  const cardsPro = useHasFeature('tarjetas');
  const { userId } = useAuth();

  return useMemo(() => {
    const loading =
      profile.isLoading ||
      periodLoading ||
      txs.isLoading ||
      templates.isLoading ||
      movements.isLoading ||
      cards.loading ||
      annual.loading ||
      loans.loading ||
      shared.loading;
    if (!profile.data || !period || !txs.data || !templates.data || !movements.data) {
      return { loading, transactions: [], today, cardDues: [], cardDebts: [] };
    }
    // Las tarjetas que ya existen siguen contando aunque Pro esté apagado: es dinero que se debe.
    const cardDues = duesFor(cards, { start: period.start_date, end: period.end_date });
    const input = buildSummaryInput({
      profile: profile.data,
      period,
      transactions: txs.data,
      templates: templates.data,
      movements: movements.data,
      today,
      cardDues: sumCents(cardDues.map((d) => d.amount)),
      // Lo ya apartado siempre cuenta (es dinero separado); lo que falta apartar, solo con Pro
      annualNet: annual.netThisPeriod,
      annualDue: annualPro ? annual.due : 0,
      ...loansForSummary(loans, period.id, { start: period.start_date, end: period.end_date }),
      // Solo tu parte cuenta en presupuestos; lo que pagaste por otros sale de la cuenta
      ...sharedForSummary({
        expenses: shared.expenses,
        settlements: shared.settlements,
        me: userId ?? '',
        range: { start: period.start_date, end: period.end_date },
        categories: categories.data ?? [],
        templates: templates.data,
      }),
    });
    // Plan de los periodos que vienen: si alguno queda en negativo, se aparta desde hoy.
    // Fijos, recibos y presupuestos en todos los planes; tarjetas y MSI solo con Pro.
    const config = periodConfigOf(profile.data);
    const current = { start: period.start_date, end: period.end_date };
    const history = [...txs.data, ...(recent.data ?? []).filter((t) => t.period_id !== period.id)];
    const planInput: PeriodPlanInput = {
      config,
      current,
      incomePerPeriod: profile.data.income_amount,
      templates: templates.data.filter((t) => t.is_active).map(toFinanceTemplate),
      transactions: history.map(toFinanceTx),
      cardDues: cardsPro
        ? allCardDues(cards.cards).map((d) => ({
            name: d.cardName,
            dueDate: d.dueDate,
            amount: d.amount,
          }))
        : [],
    };
    const periods = buildPeriodPlan(planInput);
    const reserve = planReserve(computePeriodSummary(input).saldoLibre, periods);
    const withReserve: SummaryInput = { ...input, reserve: reserve.reserved };
    return {
      loading,
      profile: profile.data,
      period,
      transactions: txs.data,
      input: withReserve,
      summary: computePeriodSummary(withReserve),
      today,
      cardDues,
      cardDebts: currentCardDebts(cards.cards, today),
      plan: { noun: periodNoun(config), periods, reserve, input: planInput },
    };
  }, [
    profile.isLoading,
    profile.data,
    periodLoading,
    period,
    txs.isLoading,
    txs.data,
    templates.isLoading,
    templates.data,
    movements.isLoading,
    movements.data,
    cards,
    annual,
    annualPro,
    loans,
    shared,
    categories.data,
    recent.data,
    cardsPro,
    userId,
    today,
  ]);
}
