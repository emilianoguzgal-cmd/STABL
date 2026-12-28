import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { PeriodPicker } from '@/components/PeriodPicker';
import { Banner, Button, Card, OptionPill, Row, Screen, T } from '@/components/ui';
import { periodConfigOf, type Profile } from '@/features/data/mappers';
import { updateIncomeAndPeriod } from '@/features/data/profileMutations';
import { useProfile } from '@/features/data/queries';
import { periodConfigProblem, periodNoun, todayIn, type PeriodConfig } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

export default function IngresoScreen() {
  const profile = useProfile();
  if (!profile.data) return <LoadState />;
  return <Form key={profile.data.updated_at} profile={profile.data} />;
}

function Form({ profile }: { profile: Profile }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [incomeType, setIncomeType] = useState(profile.income_type);
  const [amount, setAmount] = useState<Cents | null>(profile.income_amount);
  const [period, setPeriod] = useState<PeriodConfig>(periodConfigOf(profile));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noun = periodNoun(period);
  const today = todayIn(profile.timezone);

  const save = async () => {
    if (amount === null || (incomeType === 'fijo' && amount <= 0)) {
      setError('Escribe el monto de tu ingreso.');
      return;
    }
    const problem = periodConfigProblem(period);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await updateIncomeAndPeriod({
        profile,
        incomeType,
        incomeAmount: amount,
        period,
      });
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.md }}>
        <T variant="label">Tipo de ingreso</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <OptionPill
            label="Fijo"
            selected={incomeType === 'fijo'}
            onPress={() => setIncomeType('fijo')}
          />
          <OptionPill
            label="Variable"
            selected={incomeType === 'variable'}
            onPress={() => setIncomeType('variable')}
          />
        </Row>
        <MoneyInput
          label={
            incomeType === 'fijo'
              ? `Cuánto recibes cada ${noun}`
              : `Ingreso mínimo estimado por ${noun}`
          }
          value={amount}
          onChange={setAmount}
        />
        <T variant="caption">
          {incomeType === 'fijo'
            ? 'Se suma al inicio de cada periodo.'
            : 'Si recibes más, usamos lo real.'}
        </T>
      </Card>
      <Card style={{ gap: spacing.md }}>
        <T variant="label">Cada cuánto cobras</T>
        <PeriodPicker value={period} onChange={setPeriod} today={today} />
        {period.type === 'mensual' || period.type === 'quincenal' ? (
          <T variant="caption">Si el día no existe en el mes, usamos el último día.</T>
        ) : null}
      </Card>
      <Card style={{ gap: 4 }}>
        <T variant="label">Moneda</T>
        <T>MXN · Peso mexicano</T>
        <T variant="caption">Por ahora STABL funciona solo en pesos.</T>
      </Card>
      <Button title="Guardar" onPress={save} loading={busy} />
    </Screen>
  );
}
