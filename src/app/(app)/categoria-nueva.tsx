import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ColorRow, IconGrid } from '@/components/CategoryPickers';
import {
  Banner,
  Button,
  CategoryIcon,
  Field,
  Row,
  Screen,
  T,
  type IconName,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { createCategory } from '@/features/data/mutations';
import { spacing } from '@/theme';
import { categoryColors } from '@/theme/colors';

/** Nueva categoría desde Registrar gasto: nombre, ícono y color. Queda guardada para después. */
export default function CategoriaNueva() {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(categoryColors[0]);
  const [icon, setIcon] = useState<IconName>('pricetag');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (name.trim() === '') {
      setError('Escribe el nombre.');
      return;
    }
    setBusy(true);
    try {
      await createCategory({ userId, name, color, icon });
      await qc.invalidateQueries({ queryKey: ['categories'] });
      router.back();
    } catch {
      setError('No pudimos crear la categoría.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Row gap={spacing.md}>
        <CategoryIcon icon={icon} color={color} size={48} />
        <T variant="subtitle" style={{ flex: 1 }} numberOfLines={1}>
          {name.trim() || 'Nueva categoría'}
        </T>
      </Row>
      <Field
        label="Nombre"
        placeholder="Mascotas, regalos…"
        value={name}
        onChangeText={setName}
        maxLength={20}
        autoFocus
      />
      <T variant="label">Ícono</T>
      <IconGrid value={icon} color={color} onChange={setIcon} />
      <T variant="label">Color</T>
      <ColorRow value={color} onChange={setColor} />
      <Button title="Crear" icon="add" onPress={save} loading={busy} />
    </Screen>
  );
}
