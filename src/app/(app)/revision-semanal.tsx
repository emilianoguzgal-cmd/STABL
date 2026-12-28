import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  Divider,
  Icon,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { toFinanceTemplate, toFinanceTx, toGoalMovement } from '@/features/data/mappers';
import {
  useGoalMovements,
  useGoals,
  useProfile,
  useRecentTransactions,
  useTemplates,
} from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { track } from '@/lib/analytics';
import {
  addDays,
  formatRange,
  formatShortDate,
  goalBalance,
  projectDues,
  todayIn,
  weeklyReview,
  weekRange,
} from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

/** Revisión semanal: 1 minuto con la semana. */
export default function RevisionSemanal() {
  const router = useRouter();
  const { colors } = useTheme();
  const { source } = useLocalSearchParams<{ source?: string }>();
  const profile = useProfile();
  const txs = useRecentTransactions();
  const templates = useTemplates();
  const goals = useGoals();
  const movements = useGoalMovements();
  const cs = useCurrentSummary();
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    track('weekly_review_opened', {
      source: source === 'notificacion' ? 'notificacion' : 'inicio',
    });
  }, [source]);

  const review = useMemo(() => {
    if (!profile.data || !txs.data || !templates.data || !goals.data || !movements.data)
      return null;
    const today = todayIn(profile.data.timezone);
    const week = weekRange(today);
    const fx = txs.data.map(toFinanceTx);
    const upcoming = projectDues({
      from: addDays(week.end, 1),
      to: addDays(week.end, 7),
      templates: templates.data.map(toFinanceTemplate),
      transactions: fx,
    }).map((d) => ({
      date: d.date,
      amount: d.amount,
      name:
        templates.data.find((t) => t.id === d.templateId)?.name ??
        txs.data.find((t) => t.id === d.txId)?.note ??
        'Pago',
    }));
    const movs = movements.data.map(toGoalMovement);
    return weeklyReview({
      today,
      transactions: fx,
      upcoming,
      // Lo que debes en tarjetas, en su fecha límite
      cards: cs.cardDebts.map((d) => ({
        date: d.dueDate,
        name: `Tarjeta ${d.cardName}`,
        amount: d.amount,
      })),
      goals: goals.data
        .filter((g) => !g.is_archived)
        .map((g) => ({ name: g.name, balance: goalBalance(movs, g.id), target: g.target_amount })),
    });
  }, [profile.data, txs.data, templates.data, goals.data, movements.data, cs.cardDebts]);

  if (!review) return <LoadState />;

  return (
    <Screen edges={[]}>
      <T variant="caption">Semana {formatRange(review.range.start, review.range.end)}</T>
      <Row style={{ gap: spacing.md }}>
        <Card style={{ flex: 1, gap: 4 }}>
          <T variant="label">Gastaste</T>
          <Money cents={review.spent} size={24} weight="800" />
        </Card>
        <Card style={{ flex: 1, gap: 4 }}>
          <T variant="label">Pagos hechos</T>
          <T style={{ fontSize: fontSize.xxl, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
            {review.paymentsMade}
          </T>
        </Card>
      </Row>

      <SectionTitle>La próxima semana</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        {review.nextWeek.length === 0 ? (
          <T style={{ paddingVertical: spacing.lg }}>
            {review.cardsLater.length > 0 ? 'Nada vence esa semana.' : 'Nada programado.'}
          </T>
        ) : (
          <>
            {review.nextWeek.map((u, i) => (
              <View key={`${u.name}-${u.date}-${i}`}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={u.name}
                  subtitle={formatShortDate(u.date)}
                  left={<Icon name="calendar-outline" />}
                  right={<Money cents={u.amount} />}
                />
              </View>
            ))}
            <Divider />
            <Row style={{ justifyContent: 'space-between', paddingVertical: spacing.md }}>
              <T style={{ fontWeight: '700' }}>Total</T>
              <Money cents={review.nextWeekTotal} />
            </Row>
          </>
        )}
      </Card>

      {review.cardsLater.length > 0 ? (
        <>
          <SectionTitle>Pagos que vienen</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {review.cardsLater.map((u, i) => (
              <View key={`${u.name}-${u.date}`}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={u.name}
                  subtitle={`Vence ${formatShortDate(u.date)}`}
                  left={<Icon name="card-outline" />}
                  right={<Money cents={u.amount} />}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {review.goals.length > 0 ? (
        <>
          <SectionTitle>Tus metas</SectionTitle>
          <Card style={{ gap: spacing.md }}>
            {review.goals.map((g) => (
              <View key={g.name} style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T>{g.name}</T>
                  <T style={{ fontWeight: '700' }}>{g.percent}%</T>
                </Row>
                <ProgressBar
                  percent={g.percent}
                  color={g.percent >= 100 ? colors.positive : colors.primary}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Button title="Listo" icon="checkmark" onPress={() => router.back()} />
    </Screen>
  );
}
