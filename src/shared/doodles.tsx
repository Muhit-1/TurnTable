/**
 * Cartoon drawings in the notebook's pen style (graphite outline, flat colour), used instead of emoji so they
 * look the same on every device: the three Rock Paper Scissors hands and the Memory card pictures.
 */
const INK = '#2a2d36';
const SKIN = '#f7d2b0';
const SKIN_SHADE = '#e8b48f';
const line = {
  stroke: INK,
  strokeWidth: 2.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export type HandSign = 'rock' | 'paper' | 'scissors';

/** A hand making a sign, drawn with the fingers pointing up. */
export function Hand({ sign, className = '' }: { sign: HandSign; className?: string }) {
  return (
    <svg viewBox="0 0 64 72" className={`doodle hand ${className}`} role="img" aria-label={sign}>
      <ellipse cx="32" cy="68" rx="18" ry="3" fill="rgb(42 45 54 / 0.15)" />
      {sign === 'rock' && (
        <g>
          {/* a fist: four curled fingers on top, the thumb across the front */}
          <path
            d="M15 34c0-6 4-10 9-10h20c6 0 9 4 9 10v12c0 10-7 17-17 17h-4c-10 0-17-7-17-17z"
            fill={SKIN}
            {...line}
          />
          <path
            d="M15 34c0-5 3-8 7-8s7 3 7 8M29 33c0-5 3-8 7-8s7 3 7 8M43 33c0-5 3-7 6-7"
            fill={SKIN}
            {...line}
          />
          <path d="M18 40c5-2 12-2 17 1 4 2 4 7 0 8-5 1-10-1-14-1" fill={SKIN_SHADE} {...line} />
          <path d="M27 58h10" {...line} strokeWidth={2} />
        </g>
      )}
      {sign === 'paper' && (
        <g>
          {/* an open hand, fingers spread */}
          <rect
            x="13"
            y="12"
            width="9"
            height="30"
            rx="4.5"
            fill={SKIN}
            {...line}
            transform="rotate(-10 17 30)"
          />
          <rect x="23" y="6" width="9" height="34" rx="4.5" fill={SKIN} {...line} />
          <rect x="33" y="7" width="9" height="33" rx="4.5" fill={SKIN} {...line} />
          <rect
            x="43"
            y="13"
            width="8.5"
            height="28"
            rx="4.25"
            fill={SKIN}
            {...line}
            transform="rotate(9 47 28)"
          />
          <path
            d="M14 38c0-3 2-4 4-4h28c4 0 6 2 6 5v8c0 10-8 18-18 18h-2c-10 0-18-8-18-18z"
            fill={SKIN}
            {...line}
          />
          <path d="M14 42c-4-2-8-6-9-11-1-3 2-5 5-3 3 2 5 6 8 7" fill={SKIN} {...line} />
          <path d="M26 54c4 2 9 2 13 0" {...line} strokeWidth={2} />
        </g>
      )}
      {sign === 'scissors' && (
        <g>
          {/* two fingers in a V, the rest curled */}
          <rect
            x="17"
            y="6"
            width="9"
            height="34"
            rx="4.5"
            fill={SKIN}
            {...line}
            transform="rotate(-16 21 34)"
          />
          <rect
            x="34"
            y="6"
            width="9"
            height="34"
            rx="4.5"
            fill={SKIN}
            {...line}
            transform="rotate(14 38 34)"
          />
          <path
            d="M15 38c0-5 4-8 9-8h20c5 0 9 4 9 9v8c0 10-7 17-17 17h-4c-10 0-17-7-17-17z"
            fill={SKIN}
            {...line}
          />
          <path d="M37 38c0-4 3-6 6-6s6 2 6 6" fill={SKIN} {...line} />
          <path d="M17 44c5-2 11-2 15 1 3 2 3 6 0 7-4 1-8-1-12-1" fill={SKIN_SHADE} {...line} />
        </g>
      )}
    </svg>
  );
}

/** The twelve Memory pictures, in pairs on the table. */
export const PICTURES = [
  'apple',
  'sun',
  'moon',
  'star',
  'heart',
  'fish',
  'leaf',
  'house',
  'umbrella',
  'boat',
  'flower',
  'mushroom',
] as const;

export function Picture({ id, className = '' }: { id: number; className?: string }) {
  const name = PICTURES[id % PICTURES.length];
  return (
    <svg viewBox="0 0 64 64" className={`doodle picture ${className}`} role="img" aria-label={name}>
      {name === 'apple' && (
        <g>
          <path
            d="M32 22c-6-5-20-3-20 12 0 12 8 22 14 22 3 0 4-2 6-2s3 2 6 2c6 0 14-10 14-22 0-15-14-17-20-12z"
            fill="#e2463e"
            {...line}
          />
          <path d="M32 22c0-5 1-9 4-12" {...line} />
          <path d="M35 15c4-5 10-5 12-3-2 5-7 6-12 3z" fill="#57a85a" {...line} />
          <path d="M20 32c0-4 2-6 5-7" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        </g>
      )}
      {name === 'sun' && (
        <g>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M32 6v8" {...line} transform={`rotate(${a} 32 32)`} />
          ))}
          <circle cx="32" cy="32" r="13" fill="#f5c22a" {...line} />
          <path d="M27 30v1M37 30v1M27 36c3 3 7 3 10 0" {...line} />
        </g>
      )}
      {name === 'moon' && (
        <g>
          <path
            d="M40 10c-12 1-22 11-22 23s10 21 22 22c-9-4-15-12-15-22s6-19 15-23z"
            fill="#f2df7a"
            {...line}
          />
          <circle cx="48" cy="20" r="2" fill={INK} />
          <circle cx="50" cy="40" r="1.6" fill={INK} />
        </g>
      )}
      {name === 'star' && (
        <path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#f5b82a" {...line} />
      )}
      {name === 'heart' && (
        <g>
          <path
            d="M32 54C14 42 8 32 10 23c2-9 14-12 22-3 8-9 20-6 22 3 2 9-4 19-22 31z"
            fill="#e2463e"
            {...line}
          />
          <path d="M19 24c1-3 3-5 6-5" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        </g>
      )}
      {name === 'fish' && (
        <g>
          <path d="M8 32c8-12 26-14 38-4l8-7v22l-8-7c-12 10-30 8-38-4z" fill="#3c8fd0" {...line} />
          <circle cx="20" cy="30" r="2.2" fill={INK} />
          <path d="M30 24c2 5 2 11 0 16" {...line} strokeWidth={2} />
        </g>
      )}
      {name === 'leaf' && (
        <g>
          <path d="M12 52C12 26 30 10 54 10c0 24-16 42-42 42z" fill="#57a85a" {...line} />
          <path d="M12 52L44 20M26 38h10M34 30V20" {...line} strokeWidth={2} />
        </g>
      )}
      {name === 'house' && (
        <g>
          <path d="M14 30v24h36V30" fill="#f0d9a6" {...line} />
          <path d="M8 32L32 10l24 22" fill="#d5574a" {...line} />
          <path d="M8 32L32 10l24 22z" fill="#d5574a" {...line} />
          <rect x="27" y="40" width="10" height="14" fill="#7a5230" {...line} />
          <rect x="17" y="36" width="7" height="7" fill="#9fd3f5" {...line} />
        </g>
      )}
      {name === 'umbrella' && (
        <g>
          <path
            d="M8 32C8 18 19 10 32 10s24 8 24 22c-3-3-7-3-8 0-2-3-6-3-8 0-2-3-6-3-8 0-2-3-6-3-8 0-2-3-6-3-8 0-1-3-5-3-8 0z"
            fill="#8b5bc9"
            {...line}
          />
          <path d="M32 32v18c0 5 8 5 8 0" fill="none" {...line} />
        </g>
      )}
      {name === 'boat' && (
        <g>
          <path d="M6 44h52l-8 12H14z" fill="#c0703c" {...line} />
          <path d="M32 8v36" {...line} />
          <path d="M34 10l18 28H34z" fill="#fffef8" {...line} />
          <path d="M30 14L14 38h16z" fill="#e2463e" {...line} />
          <path
            d="M4 60c5-3 9 3 14 0s9 3 14 0 9 3 14 0 9 3 14 0"
            stroke="#3c8fd0"
            strokeWidth={2.4}
            fill="none"
            strokeLinecap="round"
          />
        </g>
      )}
      {name === 'flower' && (
        <g>
          <path d="M32 40v18M32 50c-6-1-9-5-9-9 5 0 9 4 9 9z" fill="#57a85a" {...line} />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx="32"
              cy="16"
              rx="7"
              ry="10"
              fill="#f28fb3"
              {...line}
              transform={`rotate(${a} 32 26)`}
            />
          ))}
          <circle cx="32" cy="26" r="6" fill="#f5c22a" {...line} />
        </g>
      )}
      {name === 'mushroom' && (
        <g>
          <path d="M24 34h16v16c0 4-4 6-8 6s-8-2-8-6z" fill="#fff4dc" {...line} />
          <path d="M8 34C8 20 19 10 32 10s24 10 24 24z" fill="#e2463e" {...line} />
          <circle cx="22" cy="24" r="3.5" fill="#fff" {...line} strokeWidth={1.6} />
          <circle cx="38" cy="18" r="3" fill="#fff" {...line} strokeWidth={1.6} />
          <circle cx="44" cy="28" r="2.6" fill="#fff" {...line} strokeWidth={1.6} />
        </g>
      )}
    </svg>
  );
}
