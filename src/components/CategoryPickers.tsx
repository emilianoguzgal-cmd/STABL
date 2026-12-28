import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { CategoryIcon, Row, type IconName } from '@/components/ui';
import { FREE_CATEGORY_ICONS, ICON_NAMES, PRO_CATEGORY_ICONS } from '@/features/data/categoryIcons';
import { GuideTarget } from '@/features/guides/GuideProvider';
import { useHasFeature } from '@/lib/plan';
import { radius, spacing, useTheme } from '@/theme';
import { categoryColorNames, categoryColors } from '@/theme/colors';

/** Íconos para una categoría (12 gratis, todos con Pro) y fila de colores. */
export function IconGrid({
  value,
  color,
  onChange,
  guide = false,
}: {
  value: string;
  color: string;
  onChange: (icon: IconName) => void;
  /** Solo en "Nueva categoría": la guía de Temas señala los primeros íconos */
  guide?: boolean;
}) {
  const { colors } = useTheme();
  const isPro = useHasFeature('temas');
  const icons = isPro ? PRO_CATEGORY_ICONS : FREE_CATEGORY_ICONS;
  const item = (i: IconName) => (
    <Pressable
      key={i}
      onPress={() => onChange(i)}
      accessibilityRole="radio"
      accessibilityLabel={ICON_NAMES[i] ?? 'Ícono'}
      accessibilityState={{ selected: i === value }}
      style={{
        opacity: i === value ? 1 : 0.45,
        minWidth: 44,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        // El elegido también lleva borde (no solo se ve más fuerte)
        borderRadius: radius.pill,
        borderWidth: i === value ? 2 : 0,
        borderColor: colors.link,
      }}
    >
      <CategoryIcon icon={i} color={color} />
    </Pressable>
  );
  if (!guide) return <Row style={{ flexWrap: 'wrap' }}>{icons.map(item)}</Row>;
  // Con Pro la rejilla es muy alta: la guía señala solo los de siempre (los primeros)
  const first = icons.slice(0, FREE_CATEGORY_ICONS.length);
  const rest = icons.slice(FREE_CATEGORY_ICONS.length);
  return (
    <View style={{ gap: spacing.sm }}>
      <GuideTarget id="categorias.iconos" shape={radius.md}>
        <Row style={{ flexWrap: 'wrap' }}>{first.map(item)}</Row>
      </GuideTarget>
      {rest.length > 0 ? <Row style={{ flexWrap: 'wrap' }}>{rest.map(item)}</Row> : null}
    </View>
  );
}

export function ColorRow({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {categoryColors.map((c) => (
        <Pressable
          key={c}
          onPress={() => onChange(c)}
          accessibilityRole="radio"
          accessibilityLabel={categoryColorNames[c]}
          accessibilityState={{ selected: c === value }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.pill,
              backgroundColor: c,
              borderWidth: c === value ? 3 : 0,
              borderColor: colors.text,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* El color no es la única señal: el elegido lleva palomita */}
            {c === value ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
