/** Iruka's in-app currency mark: a pink pearl. Sized like the icons so it can stand in for one in a list. */
export function PearlIcon({ size = 16 }: { size?: number; weight?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="iruka-pearl" cx="36%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".35" stopColor="#FFD3E3" />
          <stop offset=".75" stopColor="#FF8DB6" />
          <stop offset="1" stopColor="#F0447F" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill="url(#iruka-pearl)" />
      <path
        d="M6.2 15.4a7 7 0 0 0 10.6 2.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity=".65"
      />
      <ellipse cx="8.8" cy="8" rx="2.7" ry="1.9" fill="#FFFFFF" transform="rotate(-28 8.8 8)" />
    </svg>
  );
}
