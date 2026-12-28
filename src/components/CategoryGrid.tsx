import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import type { Category } from '@/features/data/mappers';
import { fontSize, radius, spacing, useTheme } from '@/theme';

import { CategoryIcon } from './ui';

/** Cuadrícula de categorías (tocar = elegir). Oculta las categorías ocultas. */
export function CategoryGrid({
  categories,
  selectedId,
  onSelect,
  includeSystem = true,
  disabled,
  muted,
  onAdd,
}: {
  categories: readonly Category[];
  selectedId?: string | null;
  onSelect: (c: Category) => void;
  includeSystem?: boolean;
  /** Se ve apagada (ej. mientras falta el monto) */
  disabled?: boolean;
  /** Un poco más suave (ej. mientras falta el monto), pero se puede tocar */
  muted?: boolean;
  /** Si viene, al final aparece "Nueva" para crear una categoría */
  onAdd?: () => void;
}) {
  const { colors } = useTheme();
  const visible = categories.filter((c) => !c.is_hidden && (includeSystem || !c.is_system));
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: 4,
        rowGap: spacing.sm,
        opacity: disabled ? 0.4 : muted ? 0.85 : 1,
      }}
    >
      {visible.map((c) => {
        const selected = c.id === selectedId;
        return (
          <Pressable
            key={c.id}
            onPress={() => onSelect(c)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={c.name}
            accessibilityState={{ selected, disabled: !!disabled }}
            style={({ pressed }) => ({
              width: '23.5%',
              alignItems: 'center',
              gap: 4,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: selected
                ? colors.primarySoft
                : pressed
                  ? colors.cardAlt
                  : 'transparent',
              borderWidth: selected ? 1 : 0,
              borderColor: colors.link,
            })}
          >
            <CategoryIcon icon={c.icon} color={c.color} size={44} />
            <CellLabel name={c.name} />
          </Pressable>
        );
      })}
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Nueva categoría"
          style={({ pressed }) => ({
            width: '23.5%',
            alignItems: 'center',
            gap: 4,
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: pressed ? colors.cardAlt : 'transparent',
          })}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: colors.textMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="add" size={22} color={colors.textMuted} />
          </View>
          <CellLabel name="Nueva" />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Nombre bajo el ícono. Una sola palabra va en una línea y se achica si no cabe (nunca se parte
 * a media palabra); varias palabras pueden usar dos líneas.
 */
function CellLabel({ name }: { name: string }) {
  const { colors } = useTheme();
  const oneWord = !name.trim().includes(' ');
  return (
    <Text
      numberOfLines={oneWord ? 1 : 2}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      style={{
        color: colors.text,
        fontSize: fontSize.xs,
        letterSpacing: -0.2,
        textAlign: 'center',
      }}
    >
      {name}
    </Text>
  );
}
