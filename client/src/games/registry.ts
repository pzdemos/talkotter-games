import type { ComponentType } from 'react';
import type { GameProps } from './common';

const REG = new Map<string, ComponentType<GameProps>>();

export function registerGame(id: string, comp: ComponentType<GameProps>) {
  REG.set(id, comp);
}

export const GAME_COMPONENTS: Record<string, ComponentType<GameProps> | undefined> = new Proxy(
  {} as Record<string, ComponentType<GameProps> | undefined>,
  {
    get: (_t, id: string) => REG.get(id),
  },
);
