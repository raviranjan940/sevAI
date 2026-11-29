/** Clerk handles login when its publishable key is set at build time; otherwise sevAi's own email codes do. */
export const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || '';
export const CLERK = Boolean(CLERK_KEY);
