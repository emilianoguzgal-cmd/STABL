import { useNavigation } from 'expo-router';
import { useLayoutEffect } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { Banner, Divider, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useCurrentSummary } from '@/features/data/useSummary';
import { useMoneyText } from '@/features/privacy';
import {
  formatRange,
  formatShortDate,
  periodLabel,
  periodWords,
  reserveNotice,
  type PlanItem,
} from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

const KIND_LABEL: Record<PlanItem['kind'], string> = {
  fijo: 'Fijo',
  recibo: 'Recibo estimado',
  tarjeta: 'Tarjeta',
  presupuesto: 'Presupuesto',
};

/**
 * Plan de periodos: lo que entra y lo que hay que pagar en los que vienen, hasta completar el
 * mes. Si alguno no alcanza, cuánto se aparta desde hoy.
 */
export default function Plan() {
  const { colors } = useTheme();
  const money = useMoneyText();
  const navigation = useNavigation();
  const cs = useCurrentSummary();
  const noun = cs.plan?.noun ?? 'quincena';
  const words = periodWords(noun);

  useLayoutEffect(() => {
    navigation.setOptions({ title: `Tus ${words.plural}` });
  }, [navigation, words.plural]);

  if (!cs.summary || !cs.period || !cs.plan) return <LoadState />;
  const { summary, plan, period } = cs;
  const notice = reserveNotice(plan.reserve, noun, money);

  return (
    <Screen contentStyle={{ gap: spacing.xl }}>
      {notice ? (
        <Banner tone="owed" icon="alert-circle" title={notice} />
      ) : (
        <T color={colors.textMuted}>Te alcanza para todo lo que viene.</T>
      )}

      <View style={{ gap: spacing.sm }}>
        <SectionTitle>{words.this}</SectionTitle>
        <T variant="caption">{formatRange(period.start_date, period.end_date)}</T>
        <Line
          label="Saldo libre antes de apartar"
          cents={summary.saldoLibre + summary.committedReserve}
        />
        {summary.committedReserve > 0 ? (
          <Line
            label={`Apartado para ${words.next.toLowerCase()}`}
            cents={-summary.committedReserve}
            owed
          />
        ) : null}
        <Divider />
        <Line label="Saldo libre" cents={summary.saldoLibre} strong />
      </View>

      {plan.periods.map((p, i) => (
        <View key={p.range.start} style={{ gap: spacing.sm }}>
          <SectionTitle>{periodLabel(noun, p.range, i)}</SectionTitle>
          <T variant="caption">{formatRange(p.range.start, p.range.end)}</T>
          <Line label="Ingreso esperado" cents={p.income} />
          {p.items.map((it, k) => (
            <Line
              key={`${it.kind}-${it.name}-${k}`}
              label={it.name}
              detail={
                it.date
                  ? `${KIND_LABEL[it.kind]} · ${formatShortDate(it.date)}`
                  : KIND_LABEL[it.kind]
              }
              cents={-it.amount}
            />
          ))}
          <Divider />
          <Line
            label={p.diff < 0 ? 'Te faltan' : 'Te sobran'}
            cents={p.diff}
            strong
            owed={p.diff < 0}
          />
        </View>
      ))}
      <T variant="caption">
        Los recibos son estimados. Tus gastos del día a día salen de lo que sobra.
      </T>
    </Screen>
  );
}

function Line({
  label,
  detail,
  cents,
  strong,
  owed,
}: {
  label: string;
  detail?: string;
  cents: number;
  strong?: boolean;
  owed?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={spacing.md}>
      <View style={{ flex: 1 }}>
        <T style={strong ? { fontWeight: '700' } : undefined}>{label}</T>
        {detail ? <T variant="caption">{detail}</T> : null}
      </View>
      <Money
        cents={cents}
        weight={strong ? '700' : undefined}
        style={owed ? { color: colors.owed } : undefined}
      />
    </Row>
  );
}
