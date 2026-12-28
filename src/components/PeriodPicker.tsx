import { ScrollView } from 'react-native';

import { DayPicker } from '@/components/DayPicker';
import { OptionPill, Row, T } from '@/components/ui';
import {
  defaultPeriodConfig,
  diffDays,
  formatWeekdayDay,
  formatShortDate,
  PERIOD_TYPE_LABELS,
  paydayChoices,
  type ISODate,
  type PeriodConfig,
} from '@/lib/finance';
import { spacing } from '@/theme';

const TYPES: PeriodConfig['type'][] = ['semanal', 'catorcenal', 'quincenal', 'mensual'];

/**
 * Cada cuánto cobras: semanal, catorcenal (cada 14 días), quincenal o mensual.
 * Semanal y catorcenal piden el último día de pago; desde ahí se cuentan los periodos.
 */
export function PeriodPicker({
  value,
  onChange,
  today,
}: {
  value: PeriodConfig;
  onChange: (config: PeriodConfig) => void;
  today: ISODate;
}) {
  return (
    <>
      <Row style={{ flexWrap: 'wrap' }}>
        {TYPES.map((t) => (
          <OptionPill
            key={t}
            label={PERIOD_TYPE_LABELS[t]}
            selected={value.type === t}
            onPress={() => {
              if (value.type !== t) onChange(defaultPeriodConfig(t, today));
            }}
          />
        ))}
      </Row>
      {value.type === 'mensual' ? (
        <DayPicker
          label="Día de inicio"
          value={value.startDay}
          onChange={(d) => onChange({ ...value, startDay: d })}
        />
      ) : value.type === 'quincenal' ? (
        <>
          <DayPicker
            label="Inicio de la primera quincena"
            value={value.startDay1}
            onChange={(d) => onChange({ ...value, startDay1: d })}
          />
          <DayPicker
            label="Inicio de la segunda quincena"
            value={value.startDay2}
            onChange={(d) => onChange({ ...value, startDay2: d })}
          />
        </>
      ) : (
        <>
          <T variant="label">¿Cuándo fue tu último pago?</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row style={{ gap: spacing.sm }}>
              {paydayChoices(value.type, today).map((d, i) => (
                <OptionPill
                  key={d}
                  label={
                    i === 0
                      ? 'Hoy'
                      : value.type === 'semanal'
                        ? formatWeekdayDay(d)
                        : formatShortDate(d)
                  }
                  selected={
                    // La fecha guardada puede ser de semanas atrás: se marca la que cae en la misma posición
                    sameCycleDay(value.anchor, d, value.type === 'semanal' ? 7 : 14)
                  }
                  onPress={() => onChange({ ...value, anchor: d })}
                />
              ))}
            </Row>
          </ScrollView>
          <T variant="caption">
            {value.type === 'semanal'
              ? 'Cada semana empieza el día que cobras.'
              : 'Cada catorcena dura 14 días desde el día que cobras.'}
          </T>
        </>
      )}
    </>
  );
}

function sameCycleDay(anchor: ISODate, date: ISODate, len: number): boolean {
  const days = diffDays(anchor, date);
  return ((days % len) + len) % len === 0;
}
