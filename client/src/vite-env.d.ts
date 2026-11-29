/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Clerk publishable key. When set, Clerk handles login; otherwise sevAi's email codes do. */
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
