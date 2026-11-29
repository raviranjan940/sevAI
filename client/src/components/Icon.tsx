/** A small hand-drawn icon set: rounded 1.8px strokes to match the sevAi mark. */
const paths: Record<string, string> = {
  chat: 'M4 12a8 7 0 1 1 3.2 5.6L4 19l.9-3.2A6.8 6.8 0 0 1 4 12Z',
  apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6',
  key: 'M14.5 9.5a4.5 4.5 0 1 1-1.3-3.2 4.5 4.5 0 0 1 1.3 3.2ZM13.2 12.8 20 19.6M17.5 17l2-2',
  memory: 'M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3ZM9.5 20.5h5',
  check: 'M5 12.5 10 17 19 7.5',
  shield: 'M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3ZM9 12l2.2 2.2L15.5 10',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 12l2-1.2-1.5-3-2.3.4-1.4-1.4.4-2.3-3-1.5L12 5 10.8 3l-3 1.5.4 2.3-1.4 1.4-2.3-.4-1.5 3L5 12l-2 1.2 1.5 3 2.3-.4 1.4 1.4-.4 2.3 3 1.5L12 19l1.2 2 3-1.5-.4-2.3 1.4-1.4 2.3.4 1.5-3L19 12Z',
  plus: 'M12 5v14M5 12h14',
  send: 'M4.5 12 20 4.5 15 20l-3.2-6.3L4.5 12ZM11.8 13.7 20 4.5',
  menu: 'M4 7h16M4 12h16M4 17h10',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M5 7h14M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4.5h5V7',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  clip: 'M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7',
  mail: 'M3.5 6.5h17v11h-17zM3.5 7l8.5 6.5L20.5 7',
  calendar: 'M4 6h16v14H4zM4 10h16M8.5 3.5v4M15.5 3.5v4',
  drive: 'M8.5 4h7l5.5 9.5-3.5 6h-11L3 13.5 8.5 4ZM3 13.5h18M8.5 4l3.5 6',
  docs: 'M6 3h8.5L19 7.5V21H6zM14 3v5h5M9 12.5h7M9 16h5',
  tasks: 'M4.5 6.5 6 8l2.5-2.5M11 7h8.5M4.5 12.5 6 14l2.5-2.5M11 13h8.5M11 19h8.5M5 19h2.5',
  team: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 10.5a2.5 2.5 0 1 0 0-5M17 14.5c2 .4 3.5 2 3.5 4.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  spark: 'M12 3.5c.6 4.4 2.5 6.4 7 7-4.5.6-6.4 2.6-7 7-.6-4.4-2.5-6.4-7-7 4.5-.6 6.4-2.6 7-7Z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  logout: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  tool: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6',
  sidebar: 'M4 5h16v14H4zM9.5 5v14M6.5 9h1M6.5 12h1',
  edit:'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={paths[name]} />
    </svg>
  );
}

export const appIcon: Record<string, IconName> = { mail: 'mail', calendar: 'calendar', drive: 'drive', docs: 'docs', tasks: 'tasks', chat: 'team' };
