import { useId } from 'react';

/**
 * The sevAi mark: a diya (oil lamp) whose bowl is a speech bubble.
 * "Sevā" means service; the lamp is help that lights the way, the dots are a reply on its way.
 */
export function LogoMark({ size = 32, thinking = false }: { size?: number; thinking?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden className={thinking ? 'is-thinking' : undefined}>
      <defs>
        <linearGradient id={`bowl${id}`} x1="6" y1="24" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14A394" />
          <stop offset="1" stopColor="#0B5F63" />
        </linearGradient>
        <linearGradient id={`flame${id}`} x1="24" y1="3" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFB38A" />
          <stop offset="1" stopColor="#FF4F5E" />
        </linearGradient>
      </defs>
      <g className="logo-flame">
        <path d="M24 3c4.4 6.3 7.6 9.6 7.6 14.4 0 4.3-3.4 7-7.6 7s-7.6-2.7-7.6-7C16.4 12.6 19.6 9.3 24 3Z" fill={`url(#flame${id})`} />
        <path d="M24 12.5c1.9 2.7 3.1 4.2 3.1 6.2 0 1.8-1.4 3-3.1 3s-3.1-1.2-3.1-3c0-2 1.2-3.5 3.1-6.2Z" fill="#FFF3E8" />
      </g>
      <path d="M5 26.5h38c0 8.6-7.6 15-17 15H13.8L8 45.5l1.4-6C6.6 36.5 5 32 5 26.5Z" fill={`url(#bowl${id})`} />
      <g className="logo-dots">
        <circle cx="17" cy="33" r="2.1" fill="#FBF8F3" />
        <circle cx="24" cy="33" r="2.1" fill="#FBF8F3" />
        <circle cx="31" cy="33" r="2.1" fill="#FBF8F3" />
      </g>
    </svg>
  );
}

export function Logo({ size = 32, thinking = false, wordmark = true }: { size?: number; thinking?: boolean; wordmark?: boolean }) {
  return (
    <span className={`logo${thinking ? ' is-thinking' : ''}`}>
      <LogoMark size={size} thinking={thinking} />
      {wordmark && (
        <span>
          sev<span className="ai">Ai</span>
        </span>
      )}
    </span>
  );
}
