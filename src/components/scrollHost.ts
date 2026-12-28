import { createContext, useContext, type RefObject, ComponentRef } from 'react';
import type { ScrollView } from 'react-native';

/**
 * La lista con scroll de la pantalla y cuánto va desplazada. Lo usan las guías para llevar
 * el elemento a la vista antes de iluminarlo.
 */
export interface ScrollHost {
  ref: RefObject<ComponentRef<typeof ScrollView> | null>;
  offset: RefObject<number>;
}

export const ScrollHostContext = createContext<ScrollHost | null>(null);

export const useScrollHost = () => useContext(ScrollHostContext);
