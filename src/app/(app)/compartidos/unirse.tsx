import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { ProLocked } from '@/components/ProLocked';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { useProfile } from '@/features/data/queries';
import { useOfflineStatus } from '@/features/offline/OfflineProvider';
import { joinGroup, sharedKeys } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { normalizeInviteCode } from '@/lib/finance';
import { spacing } from '@/theme';

/** Entrar a un grupo con código o link (necesita internet). */
export default function Unirse() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useProfile();
  const shared = useShared();
  const offline = useOfflineStatus();
  const [code, setCode] = useState(params.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    const clean = normalizeInviteCode(code);
    if (!clean) return setError('El código tiene 10 letras y números.');
    setBusy(true);
    setError(null);
    try {
      const res = await joinGroup(clean, profile.data?.display_name ?? '');
      if (!res.ok) {
        setError(
          res.reason === 'limite'
            ? 'Demasiados intentos. Espera unos minutos.'
            : 'Ese código no sirve: ya se usó, venció o está mal escrito.',
        );
        setBusy(false);
        return;
      }
      await qc.invalidateQueries({ queryKey: sharedKeys.all });
      router.replace({ pathname: '/compartidos/[id]', params: { id: res.groupId } });
    } catch {
      setError('No pudimos entrar. Revisa tu conexión.');
      setBusy(false);
    }
  };

  if (!shared.loading && !shared.canAdd) {
    return (
      <Screen edges={[]}>
        <ProLocked
          feature="compartidasPro"
          body="Con el plan gratis tienes 1 grupo activo. Archiva uno o pásate a Pro."
        />
      </Screen>
    );
  }

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      {!offline.online ? (
        <Banner
          tone="neutral"
          icon="cloud-offline-outline"
          title="Necesitas internet para entrar"
        />
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Código"
        placeholder="ABCDE-2345K"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        autoFocus={!params.code}
      />
      <T variant="caption">
        Pídele una invitación a alguien del grupo. Cada código sirve una vez y vence en 7 días.
      </T>
      <Button title="Entrar" onPress={join} loading={busy} disabled={!offline.online} />
    </Screen>
  );
}
