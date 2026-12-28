/**
 * Guías de la primera vez: qué dice cada paso y cuándo se muestra. Sin React.
 * Cada guía sale una sola vez; en Ajustes → "Ver guías otra vez" se reinician.
 */

export type GuideId =
  | 'inicio'
  | 'agregar'
  | 'historial'
  | 'metas'
  | 'gastos'
  | 'gastosRecibos'
  | 'gastosPresupuestos'
  | 'grupos'
  | 'suscripciones'
  | 'prestamos'
  | 'compartidos'
  | 'compartidosGrupo'
  | 'ajustes'
  // Pro: salen la primera vez que entra a la función con Pro activo
  | 'analisis'
  | 'tarjetas'
  | 'meAlcanza'
  | 'anuales'
  | 'reparto'
  | 'multimoneda'
  | 'exportar'
  | 'temas';

export interface GuideStep {
  /** Elemento que se señala (GuideTarget con este id); si no está en pantalla, la tarjeta va al centro */
  target: string;
  title: string;
  body?: string;
}

export const GUIDES: Record<GuideId, readonly GuideStep[]> = {
  inicio: [
    {
      target: 'inicio.saldo',
      title: 'Esto es lo que puedes gastar',
      body: 'Ya descuenta lo que falta pagar.',
    },
    {
      target: 'inicio.cuenta',
      title: 'Lo que tienes y lo que falta pagar',
      body: 'Toca para ver el detalle.',
    },
    { target: 'tab.agregar', title: 'Toca aquí para registrar', body: 'Un gasto en dos toques.' },
  ],
  agregar: [
    { target: 'agregar.monto', title: 'Escribe cuánto' },
    {
      target: 'agregar.categorias',
      title: 'Toca la categoría y listo',
      body: 'Se guarda al momento.',
    },
    { target: 'agregar.mas', title: 'Fecha, nota o tarjeta', body: 'Si lo necesitas, aquí.' },
  ],
  historial: [
    {
      target: 'historial.buscar',
      title: 'Busca cualquier movimiento',
      body: 'Por nombre, nota o monto.',
    },
    {
      target: 'historial.filtros',
      title: 'Filtra por categoría o fecha',
      body: 'Los filtros activos salen como chips.',
    },
    { target: 'historial.periodo', title: 'Cambia de quincena o mes' },
    {
      target: 'historial.analisis',
      title: 'Tus últimos 6 meses',
      body: 'Tendencias y qué cambió. Es Pro.',
    },
  ],
  metas: [
    { target: 'metas.nueva', title: 'Crea una meta', body: 'Ponle cuánto y para cuándo.' },
    {
      target: 'metas.lista',
      title: 'Aparta poco a poco',
      body: 'Lo apartado ya no cuenta en tu Saldo libre.',
    },
  ],
  gastos: [
    {
      target: 'gastos.tipos',
      title: 'Fijos, recibos y presupuestos',
      body: 'Fijos: siempre igual. Recibos: varían.',
    },
    { target: 'gastos.nuevo', title: 'Agrega uno nuevo', body: 'Con su monto y fecha de pago.' },
    {
      target: 'gastos.organizar',
      title: 'Más herramientas',
      body: 'Grupos, suscripciones, préstamos y más.',
    },
  ],
  gastosRecibos: [
    {
      target: 'gastos.lista',
      title: 'Recibos que cambian cada vez',
      body: 'Luz, agua o gas.',
    },
    {
      target: 'gastos.lista',
      title: 'Usamos tu último monto',
      body: 'Al pagar, anotas lo que llegó.',
    },
  ],
  gastosPresupuestos: [
    {
      target: 'gastos.lista',
      title: 'Un tope para cada periodo',
      body: 'Súper, gasolina o comida fuera.',
    },
    {
      target: 'gastos.lista',
      title: 'Te avisamos al 80% y al 100%',
      body: 'Lo apagas en Ajustes → Notificaciones.',
    },
  ],
  grupos: [
    { target: 'grupos.nuevo', title: 'Junta gastos en grupos', body: 'Por ejemplo: Casa o Coche.' },
    {
      target: 'grupos.lista',
      title: 'Toca un grupo para editarlo',
      body: 'Elige qué gastos entran.',
    },
  ],
  suscripciones: [
    {
      target: 'suscripciones.totales',
      title: 'Lo que pagas al mes y al año',
      body: 'Todas tus suscripciones juntas.',
    },
    {
      target: 'suscripciones.lista',
      title: '¿Ya no la usas?',
      body: 'Tócala para cambiarla o borrarla.',
    },
  ],
  prestamos: [
    {
      target: 'prestamos.nuevo',
      title: 'Anota lo que prestas o te prestan',
      body: 'Con fecha, para recordarte.',
    },
    {
      target: 'prestamos.lista',
      title: 'Toca uno para anotar un abono',
      body: 'Se ajusta solo lo que falta.',
    },
  ],
  compartidos: [
    {
      target: 'compartidos.nuevo',
      title: 'Crea un grupo',
      body: 'Para la casa, un viaje o la oficina.',
    },
    { target: 'compartidos.codigo', title: '¿Te invitaron? Usa el código' },
    {
      target: 'compartidos.lista',
      title: 'Ve quién le debe a quién',
      body: 'Toca un grupo para ver el detalle.',
    },
  ],
  compartidosGrupo: [
    {
      target: 'grupo.balances',
      title: 'Quién le debe a quién',
      body: 'Ya simplificado: menos pagos.',
    },
    { target: 'grupo.gasto', title: 'Agrega un gasto', body: 'Se divide entre todos.' },
    {
      target: 'grupo.invitar',
      title: 'Invita con un código',
      body: 'Sirve una vez y vence en 7 días.',
    },
  ],
  ajustes: [
    { target: 'ajustes.plan', title: 'Tu plan', body: 'Ve todo lo que incluye Pro.' },
    {
      target: 'ajustes.dinero',
      title: 'Tu ingreso y categorías',
      body: 'Cámbialos cuando quieras.',
    },
    {
      target: 'ajustes.app',
      title: 'Apariencia, avisos y seguridad',
      body: 'Modo oscuro, recordatorios y bloqueo.',
    },
  ],
  analisis: [
    {
      target: 'analisis.comparar',
      title: 'Este periodo contra el anterior',
      body: 'Para ver si vas mejor o peor.',
    },
    {
      target: 'analisis.cambios',
      title: 'Lo que más cambió',
      body: 'Con una idea de cuánto ahorrar.',
    },
    {
      target: 'analisis.meses',
      title: 'Tus últimos 6 meses',
      body: 'La línea punteada es tu promedio.',
    },
  ],
  tarjetas: [
    {
      target: 'tarjetas.nueva',
      title: 'Agrega tu tarjeta',
      body: 'Con su día de corte y de pago.',
    },
    {
      target: 'tarjetas.lista',
      title: 'Cuánto pagar y antes de cuándo',
      body: 'Ya entra en lo que falta pagar.',
    },
    {
      target: 'tarjetas.msi',
      title: 'Tus meses sin intereses',
      body: 'Cuánto falta y cuándo terminan.',
    },
  ],
  meAlcanza: [
    {
      target: 'meAlcanza.monto',
      title: 'Escribe cuánto cuesta',
      body: 'Antes de comprar.',
    },
    {
      target: 'meAlcanza.modo',
      title: 'De contado o a meses',
      body: 'Te decimos cómo queda tu Saldo libre.',
    },
  ],
  anuales: [
    {
      target: 'anuales.nuevo',
      title: 'Agrega un gasto de cada año',
      body: 'Predial, seguro o refrendo.',
    },
    {
      target: 'anuales.lista',
      title: 'Apartas un poco cada periodo',
      body: 'Así no te pega de golpe.',
    },
  ],
  reparto: [
    {
      target: 'reparto.propuesta',
      title: 'Te proponemos cómo repartirlo',
      body: 'Cambia los porcentajes si quieres.',
    },
    { target: 'reparto.apartar', title: 'Apártalo con un toque', body: 'Se va a tus metas.' },
  ],
  multimoneda: [
    {
      target: 'agregar.moneda',
      title: '¿Pagaste en dólares o euros?',
      body: 'Elige la moneda antes del monto.',
    },
    {
      target: 'agregar.monto',
      title: 'Lo pasamos a pesos',
      body: 'Con el tipo de cambio de Banxico.',
    },
  ],
  exportar: [
    {
      target: 'exportar.pdf',
      title: 'Resumen del mes en PDF',
      body: 'Para guardarlo o compartirlo.',
    },
    {
      target: 'exportar.excel',
      title: 'Tus movimientos en Excel',
      body: 'De un mes o todos.',
    },
  ],
  temas: [
    {
      target: 'categorias.iconos',
      title: 'Elige un ícono',
      body: 'También para las que ya tienes.',
    },
    { target: 'categorias.colores', title: 'Y un color' },
    {
      target: 'ajustes.color',
      title: 'Cambia el color de la app',
      body: 'En Ajustes → Apariencia.',
    },
  ],
};

/** Nombre de cada guía (tabla y Ajustes) y si es de una función Pro. */
export const GUIDE_INFO: Record<GuideId, { name: string; pro: boolean }> = {
  inicio: { name: 'Inicio', pro: false },
  agregar: { name: 'Registro rápido', pro: false },
  historial: { name: 'Historial', pro: false },
  metas: { name: 'Metas', pro: false },
  gastos: { name: 'Gastos', pro: false },
  gastosRecibos: { name: 'Recibos variables', pro: false },
  gastosPresupuestos: { name: 'Presupuestos y alertas', pro: false },
  grupos: { name: 'Grupos de gastos', pro: false },
  suscripciones: { name: 'Suscripciones', pro: false },
  prestamos: { name: 'Préstamos', pro: false },
  compartidos: { name: 'Compartidos', pro: false },
  compartidosGrupo: { name: 'Grupo compartido', pro: false },
  ajustes: { name: 'Ajustes', pro: false },
  analisis: { name: 'Análisis', pro: true },
  tarjetas: { name: 'Tarjetas y MSI', pro: true },
  meAlcanza: { name: '¿Me alcanza?', pro: true },
  anuales: { name: 'Gastos anuales', pro: true },
  reparto: { name: 'Aguinaldo y PTU', pro: true },
  multimoneda: { name: 'Dólares y euros', pro: true },
  exportar: { name: 'PDF y Excel', pro: true },
  temas: { name: 'Temas e íconos', pro: true },
};

export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[];

export function shouldShowGuide(seen: ReadonlySet<string>, id: GuideId, isPro: boolean): boolean {
  if (GUIDE_INFO[id].pro && !isPro) return false;
  return !seen.has(id) && GUIDES[id].length > 0;
}

export interface GuideProgress {
  id: GuideId;
  index: number;
}

export type GuideAction = 'next' | 'skip';

/** Avanza la guía. Devuelve null cuando termina (por "Saltar" o por el último "Siguiente"). */
export function advanceGuide(p: GuideProgress, action: GuideAction): GuideProgress | null {
  if (action === 'skip') return null;
  const next = p.index + 1;
  return next < GUIDES[p.id].length ? { ...p, index: next } : null;
}

export function isLastStep(p: GuideProgress): boolean {
  return p.index >= GUIDES[p.id].length - 1;
}

export function stepLabel(p: GuideProgress): string {
  return `${p.index + 1} de ${GUIDES[p.id].length}`;
}

export function parseSeen(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function serializeSeen(seen: ReadonlySet<string>): string {
  return JSON.stringify([...seen].sort());
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Dónde va la tarjeta: abajo del elemento si cabe, si no arriba; al centro si no hay elemento.
 * Devuelve la coordenada "top" de la tarjeta.
 */
export function placeCard(
  target: Rect | null,
  screenHeight: number,
  cardHeight: number,
  gap = 12,
  margin = 16,
): { top: number; where: 'abajo' | 'arriba' | 'centro' } {
  if (!target || target.height <= 0) {
    return { top: Math.max(margin, (screenHeight - cardHeight) / 2), where: 'centro' };
  }
  const below = target.y + target.height + gap;
  if (below + cardHeight <= screenHeight - margin) return { top: below, where: 'abajo' };
  const above = target.y - gap - cardHeight;
  if (above >= margin) return { top: above, where: 'arriba' };
  // No cabe completo en ningún lado (elemento muy alto): va del lado con más espacio,
  // pegada a la orilla de la pantalla, para tapar lo menos posible
  const spaceBelow = screenHeight - margin - (target.y + target.height);
  const spaceAbove = target.y - margin;
  return spaceBelow >= spaceAbove
    ? { top: Math.max(margin, screenHeight - margin - cardHeight), where: 'abajo' }
    : { top: margin, where: 'arriba' };
}
