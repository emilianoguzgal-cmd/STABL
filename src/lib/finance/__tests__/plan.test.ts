import { formatMoney, pesos } from '../../money';
import { affordHeadline, canIAfford } from '../affordability';
import { buildStatements, cardDebtSummary, currentCardDebts, type CreditCard } from '../cards';
import {
  buildPeriodPlan,
  planReserve,
  reserveNeeded,
  reserveNotice,
  upcomingPeriods,
  type PeriodPlanInput,
  type PlanTemplate,
} from '../plan';
import { computePeriodSummary } from '../summary';
import type { FinanceTransaction, PeriodConfig, SummaryInput } from '../types';
import { weeklyReview } from '../weekly';

const money = (c: number) => formatMoney(c, { whole: true });

// Quincenas de $10,000: se cobra el 15 y el 30
const config: PeriodConfig = { type: 'quincenal', startDay1: 15, startDay2: 30 };
const current = { start: '2026-12-15', end: '2026-12-29' };
const today = '2026-12-20';

const income: FinanceTransaction = {
  id: 'in',
  type: 'ingreso',
  amount: pesos(10000),
  status: 'pagado',
  date: '2026-12-15',
  incomeTag: 'fijo',
};
const renta: FinanceTransaction = {
  id: 'renta',
  type: 'gasto',
  amount: pesos(4000),
  status: 'pendiente',
  date: '2026-12-20',
  templateId: 't-renta',
};

const summaryInput = (extra: Partial<SummaryInput> = {}): SummaryInput => ({
  period: current,
  today,
  incomeType: 'fijo',
  incomeEstimate: 0,
  carryover: 0,
  transactions: [income, renta],
  variableTemplates: [],
  goalMovements: [],
  ...extra,
});

const monthly = (day: number) => ({
  frequency: 'mensual' as const,
  dueDay: day,
  anchorDate: `2026-12-${String(day).padStart(2, '0')}`,
});

// Segunda quincena (30 dic – 14 ene): tarjeta 7,500 + luz 1,500 + internet 500 + otros 2,500
const templates: PlanTemplate[] = [
  { id: 't-renta', name: 'Renta', kind: 'fijo', amount: pesos(4000), schedule: monthly(20) },
  {
    id: 't-luz',
    name: 'Luz',
    kind: 'recibo',
    amount: pesos(1500),
    schedule: { ...monthly(5), anchorDate: '2027-01-05' },
  },
  {
    id: 't-net',
    name: 'Internet',
    kind: 'fijo',
    amount: pesos(500),
    schedule: { ...monthly(10), anchorDate: '2027-01-10' },
  },
  {
    id: 't-otros',
    name: 'Otros',
    kind: 'fijo',
    amount: pesos(2500),
    schedule: { ...monthly(2), anchorDate: '2027-01-02' },
  },
];

const planInput = (extra: Partial<PeriodPlanInput> = {}): PeriodPlanInput => ({
  config,
  current,
  incomePerPeriod: pesos(10000),
  templates,
  transactions: [income, renta],
  cardDues: [{ name: 'Nu', dueDate: '2027-01-05', amount: pesos(7500) }],
  ...extra,
});

describe('plan de quincenas y "Apartar para después"', () => {
  it('quincenas de $10,000: la segunda queda en −$2,000 y se apartan $2,000 de la primera', () => {
    const periods = buildPeriodPlan(planInput());
    expect(periods).toHaveLength(1);
    expect(periods[0]?.range).toEqual({ start: '2026-12-30', end: '2027-01-14' });
    expect(periods[0]?.payments).toBe(pesos(12000));
    expect(periods[0]?.diff).toBe(pesos(-2000));

    const base = computePeriodSummary(summaryInput()).saldoLibre;
    expect(base).toBe(pesos(6000));
    const plan = planReserve(base, periods);
    expect(plan).toMatchObject({ needed: pesos(2000), reserved: pesos(2000), uncovered: 0 });

    const after = computePeriodSummary(summaryInput({ reserve: plan.reserved }));
    expect(after.saldoLibre).toBe(pesos(4000));
    expect(after.committedReserve).toBe(pesos(2000));
    expect(reserveNotice(plan, 'quincena', money)).toBe(
      'La próxima quincena te faltan $2,000. Aparta $2,000 de esta.',
    );
  });

  it('el "por día" usa el Saldo libre ya descontando lo apartado', () => {
    const before = computePeriodSummary(summaryInput());
    const after = computePeriodSummary(summaryInput({ reserve: pesos(2000) }));
    // 20 al 29 dic = 10 días
    expect(before.perDay).toBe(pesos(600));
    expect(after.perDay).toBe(pesos(400));
  });

  it('si alcanza, no hay aviso', () => {
    const periods = buildPeriodPlan(planInput({ cardDues: [] }));
    expect(periods[0]?.diff).toBe(pesos(5500));
    const plan = planReserve(pesos(6000), periods);
    expect(plan.needed).toBe(0);
    expect(reserveNotice(plan, 'quincena', money)).toBeNull();
  });

  it('si no alcanza ni apartando, lo dice claro', () => {
    const periods = buildPeriodPlan(
      planInput({ cardDues: [{ name: 'Nu', dueDate: '2027-01-05', amount: pesos(16000) }] }),
    );
    expect(periods[0]?.diff).toBe(pesos(-10500));
    const plan = planReserve(pesos(6000), periods);
    expect(plan).toMatchObject({
      needed: pesos(10500),
      reserved: pesos(6000),
      uncovered: pesos(4500),
    });
    expect(reserveNotice(plan, 'quincena', money)).toBe(
      'La próxima quincena te faltan $10,500. Aunque apartes $6,000, te faltarían $4,500.',
    );
    expect(reserveNotice(planReserve(pesos(-100), periods), 'quincena', money)).toBe(
      'La próxima quincena te faltan $10,500. Hoy no tienes de dónde apartar.',
    );
  });

  it('un sobrante intermedio cubre un faltante posterior, pero no al revés', () => {
    expect(reserveNeeded([{ diff: pesos(1000) }, { diff: pesos(-3000) }])).toBe(pesos(2000));
    expect(reserveNeeded([{ diff: pesos(-3000) }, { diff: pesos(5000) }])).toBe(pesos(3000));
    expect(reserveNeeded([{ diff: pesos(-1000) }, { diff: pesos(-1000) }])).toBe(pesos(2000));
    expect(reserveNeeded([{ diff: pesos(100) }])).toBe(0);
  });

  it('periodos hasta completar el mes según la frecuencia', () => {
    expect(upcomingPeriods(config, current)).toHaveLength(1);
    const semanal: PeriodConfig = { type: 'semanal', anchor: '2026-12-04' };
    expect(upcomingPeriods(semanal, { start: '2026-12-25', end: '2026-12-31' })).toHaveLength(4);
    const catorcenal: PeriodConfig = { type: 'catorcenal', anchor: '2026-12-04' };
    expect(upcomingPeriods(catorcenal, { start: '2026-12-18', end: '2026-12-31' })).toHaveLength(2);
    expect(
      upcomingPeriods({ type: 'mensual', startDay: 1 }, { start: '2026-12-01', end: '2026-12-31' }),
    ).toHaveLength(1);
  });

  it('semana con faltante: el aviso habla de semanas', () => {
    const semanal: PeriodConfig = { type: 'semanal', anchor: '2026-12-04' };
    const periods = buildPeriodPlan({
      config: semanal,
      current: { start: '2026-12-25', end: '2026-12-31' },
      incomePerPeriod: pesos(2500),
      templates: [
        {
          id: 'r',
          name: 'Renta',
          kind: 'fijo',
          amount: pesos(4000),
          schedule: { ...monthly(1), anchorDate: '2027-01-01' },
        },
      ],
      transactions: [],
    });
    const plan = planReserve(pesos(3000), periods);
    expect(plan.needed).toBe(pesos(1500));
    expect(reserveNotice(plan, 'semana', money)).toBe(
      'La próxima semana te faltan $1,500. Aparta $1,500 de esta.',
    );
  });
});

describe('¿Me alcanza? con tarjeta', () => {
  // Nu: límite $2,000, ya usado $1,700
  const nu: CreditCard = { id: 'nu', name: 'Nu', cutDay: 26, dueDay: 5, creditLimit: pesos(2000) };
  const used = [{ id: 'p1', cardId: 'nu', amount: pesos(1700), date: '2026-12-18' }];
  const statements = buildStatements(nu, used, [], today);

  it('$500 con Nu: no te alcanza, te quedan $300', () => {
    const r = canIAfford({
      input: summaryInput(),
      amount: pesos(500),
      mode: 'tarjeta',
      card: { card: nu, statements },
    });
    expect(r.fits).toBe(false);
    expect(r.reason).toBe('limite');
    expect(r.card?.available).toBe(pesos(300));
    expect(r.shortfall).toBe(pesos(200));
  });

  it('$200 con Nu: cabe en la tarjeta', () => {
    const r = canIAfford({
      input: summaryInput(),
      amount: pesos(200),
      mode: 'tarjeta',
      card: { card: nu, statements },
    });
    expect(r.fits).toBe(true);
    expect(r.card?.available).toBe(pesos(300));
    // Compra del 20 dic: corte 26 dic, se paga el 5 ene; el estado sube de $1,700 a $1,900
    expect(r.card).toMatchObject({
      cutDate: '2026-12-26',
      dueDate: '2027-01-05',
      statementAfter: pesos(1900),
    });
  });

  it('$20,000 con Nu ya no dice "Te alcanza"', () => {
    const r = canIAfford({
      input: summaryInput(),
      amount: pesos(20000),
      mode: 'tarjeta',
      card: { card: nu, statements },
    });
    expect(r.fits).toBe(false);
    expect(r.reason).toBe('limite');
  });

  it('el estado de cuenta suma solo las compras de esa tarjeta en su corte', () => {
    const klar = { id: 'p2', cardId: 'klar', amount: pesos(931), date: '2026-12-19' };
    const after26 = { id: 'p3', cardId: 'nu', amount: pesos(100), date: '2026-12-27' };
    const s = buildStatements(nu, [...used, klar, after26], [], '2026-12-28');
    expect(s.find((x) => x.cutDate === '2026-12-26')?.total).toBe(pesos(1700));
    expect(s.find((x) => x.cutDate === '2027-01-26')?.total).toBe(pesos(100));
  });

  it('sin límite registrado avisa que no puede revisarlo', () => {
    const sinLimite = { ...nu, creditLimit: null };
    const r = canIAfford({
      input: summaryInput(),
      amount: pesos(5000),
      mode: 'tarjeta',
      card: { card: sinLimite, statements: buildStatements(sinLimite, used, [], today) },
    });
    expect(r.card?.limitUnknown).toBe(true);
    expect(r.card?.available).toBeNull();
    expect(r.reason).not.toBe('limite');
  });

  it('cabe en la tarjeta, pero el día del pago faltaría dinero', () => {
    const grande: CreditCard = { ...nu, creditLimit: pesos(50000) };
    const r = canIAfford({
      input: summaryInput(),
      amount: pesos(9000),
      mode: 'tarjeta',
      card: { card: grande, statements: buildStatements(grande, used, [], today) },
      plan: planInput({ cardDues: [{ name: 'Nu', dueDate: '2027-01-05', amount: pesos(1700) }] }),
    });
    // 2ª quincena: 10,000 − (1,700 + 9,000 + 1,500 + 500 + 2,500) = −5,200; hoy hay 6,000
    expect(r.reserveAfter).toBe(pesos(5200));
    expect(r.saldoAfter).toBe(pesos(800));
    expect(r.fits).toBe(true);

    const r2 = canIAfford({
      input: summaryInput(),
      amount: pesos(12000),
      mode: 'tarjeta',
      card: { card: grande, statements: buildStatements(grande, used, [], today) },
      plan: planInput({ cardDues: [{ name: 'Nu', dueDate: '2027-01-05', amount: pesos(1700) }] }),
    });
    expect(r2.fits).toBe(false);
    expect(r2.reason).toBe('pago');
    expect(r2.card?.payShortfall).toBe(pesos(2200));
  });

  it('con efectivo sigue restando del Saldo libre', () => {
    const r = canIAfford({ input: summaryInput(), amount: pesos(1000), mode: 'efectivo' });
    expect(r.saldoAfter).toBe(pesos(5000));
  });
});

describe('compras con tarjeta como deuda', () => {
  const nu: CreditCard = { id: 'nu', name: 'Nu', cutDay: 26, dueDay: 5, creditLimit: pesos(2000) };

  it('una compra de hoy entra al estado que le toca y se ve en Home y en la revisión semanal', () => {
    const hoy = '2026-12-28';
    const purchases = [{ id: 'p', cardId: 'nu', amount: pesos(1700), date: hoy }];
    const statements = buildStatements(nu, purchases, [], hoy);
    const debts = currentCardDebts([{ card: nu, statements }], hoy);
    expect(debts).toEqual([
      {
        cardId: 'nu',
        cardName: 'Nu',
        cutDate: '2027-01-26',
        dueDate: '2027-02-05',
        amount: pesos(1700),
      },
    ]);
    expect(cardDebtSummary(debts)).toEqual({ total: pesos(1700), nextDue: '2027-02-05' });

    const cards = debts.map((d) => ({ date: d.dueDate, name: d.cardName, amount: d.amount }));
    const review = weeklyReview({ today: hoy, transactions: [], upcoming: [], goals: [], cards });
    expect(review.nextWeek).toEqual([]);
    expect(review.cardsLater).toEqual([{ date: '2027-02-05', name: 'Nu', amount: pesos(1700) }]);

    // Si vence la próxima semana, sale en "La próxima semana"
    const soon = weeklyReview({
      today: '2027-01-28',
      transactions: [],
      upcoming: [],
      goals: [],
      cards,
    });
    expect(soon.nextWeek).toEqual(cards);
    expect(soon.nextWeekTotal).toBe(pesos(1700));
  });

  it('las mensualidades MSI de meses que no cortan no se cuentan como deuda de hoy', () => {
    const hoy = '2026-12-28';
    const purchases = [{ id: 'tv', cardId: 'nu', amount: pesos(1200), date: hoy, msiMonths: 3 }];
    const debts = currentCardDebts(
      [{ card: nu, statements: buildStatements(nu, purchases, [], hoy) }],
      hoy,
    );
    expect(debts.map((d) => d.amount)).toEqual([pesos(400)]);
  });
});

describe('frase de ¿Me alcanza?', () => {
  const base = { fits: false, shortfall: pesos(200) };
  const card = {
    cutDate: '2027-01-26',
    dueDate: '2027-02-05',
    statementAfter: 0,
    dueThisPeriod: false,
    limitUnknown: false,
    available: pesos(300),
    payShortfall: 0,
  };
  it('dice por qué no alcanza, corto', () => {
    expect(
      affordHeadline({ ...base, reason: 'limite', card }, 'Nu', 'la próxima quincena', money),
    ).toBe('No te alcanza. En Nu te quedan $300.');
    expect(
      affordHeadline(
        { ...base, reason: 'pago', card, shortfall: pesos(1500) },
        'Nu',
        'la próxima quincena',
        money,
      ),
    ).toBe('Cabe en tu tarjeta, pero el 5 feb te faltarían $1,500 para pagarla.');
    expect(affordHeadline({ ...base, reason: 'saldo' }, null, 'la próxima quincena', money)).toBe(
      'No te alcanza. Te faltarían $200.',
    );
    expect(affordHeadline({ ...base, reason: 'despues' }, null, 'la próxima semana', money)).toBe(
      'Hoy sí, pero la próxima semana te faltarían $200.',
    );
    expect(affordHeadline({ fits: true, reason: null, shortfall: 0 }, null, '', money)).toBe(
      'Te alcanza',
    );
  });
});
