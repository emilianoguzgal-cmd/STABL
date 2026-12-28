import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Animated,
  Modal,
  Pressable,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useScrollHost, type ScrollHost } from '@/components/scrollHost';
import { Button, Row, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useIsPro } from '@/lib/plan';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { radius, spacing, useTheme } from '@/theme';

import {
  GUIDES,
  advanceGuide,
  isLastStep,
  parseSeen,
  serializeSeen,
  shouldShowGuide,
  stepLabel,
  type GuideId,
  type GuideProgress,
} from './guides';
import {
  arrowOffset,
  easeOutCubic,
  holeFor,
  inflate,
  lerpHole,
  placeCardForHole,
  revealOffset,
  roundRectPath,
  spotlightPath,
  type Hole,
  type TargetShape,
} from './spotlight';

const KEY = 'stabl.guides.v1';

type ViewNode = ComponentRef<typeof View>;

interface Registered {
  node: ViewNode;
  shape: TargetShape;
  scroll: ScrollHost | null;
}

type WindowRect = { x: number; y: number; width: number; height: number };

const measure = (node: {
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
}) =>
  new Promise<WindowRect>((resolve) =>
    node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height })),
  );

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Anillo de luz: trazos cada vez más anchos y tenues alrededor del hueco (sin borde duro). */
const RINGS = [
  { by: 1, width: 2, opacity: 0.35 },
  { by: 4, width: 5, opacity: 0.16 },
  { by: 9, width: 8, opacity: 0.07 },
] as const;

const ARROW = 16;
const MOVE_MS = 280;

interface Ctx {
  register: (
    id: string,
    node: ViewNode | null,
    shape: TargetShape,
    scroll: ScrollHost | null,
  ) => void;
  start: (id: GuideId) => void;
  reset: () => Promise<void>;
  /** Para otras guías (Pro): no encimar */
  busy: boolean;
}

const GuideContext = createContext<Ctx | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const isPro = useIsPro();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const nodes = useRef(new Map<string, Registered>());
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [progress, setProgress] = useState<GuideProgress | null>(null);
  /** Hueco final del paso actual (null: la tarjeta va al centro) */
  const [hole, setHole] = useState<Hole | null>(null);
  /** Hueco que se dibuja (se mueve suave de un paso al otro) */
  const [shown, setShown] = useState<Hole | null>(null);
  const shownRef = useRef<Hole | null>(null);
  const [cardHeight, setCardHeight] = useState(170);
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setSeen(parseSeen(raw)))
      .catch(() => setSeen(new Set()));
  }, []);

  const markSeen = useCallback((id: GuideId) => {
    setSeen((prev) => {
      const next = new Set(prev ?? []);
      next.add(id);
      AsyncStorage.setItem(KEY, serializeSeen(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const start = useCallback(
    (id: GuideId) => {
      if (!seen || progress || !shouldShowGuide(seen, id, isPro)) return;
      setProgress({ id, index: 0 });
    },
    [seen, progress, isPro],
  );

  // Mide el elemento del paso actual. Si no se ve completo (o no cabe la tarjeta), primero
  // desplaza la pantalla hasta él y después lo mide otra vez, ya quieto.
  const cardHeightRef = useRef(cardHeight);
  useEffect(() => {
    cardHeightRef.current = cardHeight;
  }, [cardHeight]);
  useEffect(() => {
    let cancelled = false;
    const target = progress ? GUIDES[progress.id][progress.index]?.target : undefined;
    const run = async () => {
      // Un cuadro para que la pantalla se acomode; si el elemento aún no existe, se reintenta
      let reg: Registered | undefined;
      for (let i = 0; i < 6 && !cancelled; i++) {
        await wait(i === 0 ? 16 : 120);
        reg = target ? nodes.current.get(target) : undefined;
        if (reg || !target) break;
      }
      if (cancelled) return;
      if (!reg) {
        setHole(null);
        return;
      }
      let rect = await measure(reg.node);
      const host = reg.scroll;
      if (host?.ref.current && rect.height > 0) {
        const view = await measure(host.ref.current as unknown as ViewNode);
        const next = revealOffset({
          target: rect,
          view,
          offset: host.offset.current ?? 0,
          screenHeight: screenH,
          cardHeight: cardHeightRef.current,
          margin: Math.max(spacing.lg, insets.top),
        });
        if (next !== null && !cancelled) {
          host.ref.current.scrollTo({ y: next, animated: !reduced });
          host.offset.current = next;
          await wait(reduced ? 32 : 380);
          if (cancelled) return;
          rect = await measure(reg.node);
        }
      }
      if (cancelled) return;
      const visible =
        rect.height > 0 && rect.width > 0 && rect.y + rect.height > 0 && rect.y < screenH;
      setHole(visible ? holeFor(rect, reg.shape) : null);
    };
    run().catch(() => setHole(null));
    return () => {
      cancelled = true;
    };
  }, [progress, screenH, insets.top, reduced]);

  // El hueco viaja suave al siguiente elemento ("Reducir movimiento": salta directo)
  useEffect(() => {
    const from = shownRef.current;
    const apply = (h: Hole | null) => {
      shownRef.current = h;
      setShown(h);
    };
    // Sin hueco anterior (o con "Reducir movimiento") aparece directo, en un solo cuadro
    const duration = !hole || !from || reduced ? 0 : MOVE_MS;
    let frame = 0;
    const t0 = Date.now();
    const tick = () => {
      if (!hole || !from || duration === 0) {
        apply(hole);
        return;
      }
      const t = Math.min(1, (Date.now() - t0) / duration);
      apply(lerpHole(from, hole, easeOutCubic(t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [hole, reduced]);

  // La tarjeta aparece con un fundido corto en cada paso
  useEffect(() => {
    if (!progress) return;
    if (reduced) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [progress, reduced, fade]);

  const act = (action: 'next' | 'skip') => {
    if (!progress) return;
    const next = advanceGuide(progress, action);
    if (!next) {
      markSeen(progress.id);
      if (action === 'next') track('guide_completed', { guide: progress.id });
      shownRef.current = null;
      setShown(null);
    }
    setProgress(next);
  };

  const reset = useCallback(async () => {
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    setSeen(new Set());
  }, []);

  const register = useCallback(
    (id: string, node: ViewNode | null, shape: TargetShape, scroll: ScrollHost | null) => {
      if (node) nodes.current.set(id, { node, shape, scroll });
      else nodes.current.delete(id);
    },
    [],
  );

  const value = useMemo(
    () => ({ register, start, reset, busy: progress !== null }),
    [register, start, reset, progress],
  );

  const step = progress ? GUIDES[progress.id][progress.index] : undefined;
  const margin = Math.max(spacing.lg, insets.top, insets.bottom);
  const place = placeCardForHole(hole, screenH, cardHeight, margin);
  const cardLeft = spacing.lg;
  const cardWidth = screenW - spacing.lg * 2;
  const shade = isDark ? 'rgba(0,0,0,0.78)' : 'rgba(8,20,32,0.66)';
  const arrowLeft = hole ? arrowOffset(hole.x + hole.width / 2, cardLeft, cardWidth, ARROW) : 0;

  return (
    <GuideContext.Provider value={value}>
      {children}
      <Modal
        transparent
        visible={!!step}
        animationType={reduced ? 'none' : 'fade'}
        onRequestClose={() => act('skip')}
        statusBarTranslucent
      >
        {step && progress ? (
          <View style={{ flex: 1 }} accessibilityViewIsModal>
            {/* Pantalla oscura con un hueco de la misma forma que el elemento y un anillo de luz */}
            <View
              style={absoluteFill}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Svg width={screenW} height={screenH}>
                <Path d={spotlightPath(screenW, screenH, shown)} fill={shade} fillRule="evenodd" />
                {shown
                  ? RINGS.map((ring) => (
                      <Path
                        key={ring.by}
                        d={roundRectPath(inflate(shown, ring.by))}
                        fill="none"
                        stroke={colors.primary}
                        strokeOpacity={ring.opacity}
                        strokeWidth={ring.width}
                      />
                    ))
                  : null}
              </Svg>
            </View>
            <Animated.View
              onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
              style={{
                position: 'absolute',
                left: cardLeft,
                width: cardWidth,
                top: place.top,
                opacity: fade,
                transform: [
                  {
                    translateY: fade.interpolate({
                      inputRange: [0, 1],
                      outputRange: [place.where === 'arriba' ? -6 : 6, 0],
                    }),
                  },
                ],
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                padding: spacing.lg,
                gap: spacing.sm,
                shadowColor: '#000',
                shadowOpacity: 0.25,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 6 },
                elevation: 8,
              }}
            >
              {/* Flecha que apunta al elemento (sin taparlo) */}
              {hole && place.where !== 'centro' ? (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: arrowLeft,
                    [place.where === 'abajo' ? 'top' : 'bottom']: -ARROW / 2 + 1,
                    width: ARROW,
                    height: ARROW,
                    backgroundColor: colors.card,
                    borderRadius: 3,
                    transform: [{ rotate: '45deg' }],
                  }}
                />
              ) : null}
              <T variant="caption">{stepLabel(progress)}</T>
              <T variant="subtitle" accessibilityRole="header">
                {step.title}
              </T>
              {step.body ? <T color={colors.textMuted}>{step.body}</T> : null}
              <Row style={{ justifyContent: 'space-between', marginTop: spacing.sm }}>
                <Pressable
                  onPress={() => act('skip')}
                  accessibilityRole="button"
                  accessibilityLabel="Saltar guía"
                  hitSlop={8}
                  style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
                >
                  <T color={colors.link} style={{ fontWeight: '700' }}>
                    Saltar
                  </T>
                </Pressable>
                <Button
                  title={isLastStep(progress) ? 'Listo' : 'Siguiente'}
                  small
                  onPress={() => act('next')}
                />
              </Row>
            </Animated.View>
          </View>
        ) : null}
      </Modal>
    </GuideContext.Provider>
  );
}

const absoluteFill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/**
 * Marca un elemento que una guía puede señalar. `shape` es el radio de sus esquinas
 * (o 'pill' si es redondo) para que el hueco tenga su misma forma.
 */
export function GuideTarget({
  id,
  children,
  style,
  shape = radius.lg,
}: {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  shape?: TargetShape;
}) {
  const ctx = useContext(GuideContext);
  const scroll = useScrollHost();
  const register = ctx?.register;
  const ref = useCallback(
    (node: ViewNode | null) => register?.(id, node, shape, scroll),
    [register, id, shape, scroll],
  );
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/** Muestra la guía de esta pantalla la primera vez, cuando ya cargó (ready). */
export function useGuide(id: GuideId, ready: boolean) {
  const ctx = useContext(GuideContext);
  const start = ctx?.start;
  useEffect(() => {
    if (!ready || !start) return;
    // Un momento para que la pantalla termine de acomodarse antes de medir
    const t = setTimeout(() => start(id), 700);
    return () => clearTimeout(t);
  }, [id, ready, start]);
}

export function useGuides() {
  const ctx = useContext(GuideContext);
  return {
    reset: ctx?.reset ?? (async () => undefined),
    busy: ctx?.busy ?? false,
  };
}
