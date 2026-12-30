declare const __APP_VERSION__: string | undefined;

/**
 * Version attached to uploaded online matches and used by the stats filter.
 * Vite injects package.json version at build time; Node check scripts fall back.
 */
export const GAME_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.length > 0
    ? __APP_VERSION__
    : '0.1.0';
