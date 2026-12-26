/** ¿Hay que tapar el contenido? Cuando la app no está al frente (vista de apps abiertas). */
export function shouldShield(state: string): boolean {
  return state === 'inactive' || state === 'background';
}
