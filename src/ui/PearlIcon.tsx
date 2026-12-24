/** Iruka's in-app currency mark: a pink pearl. Sized like lucide icons so it can replace them in lists. */
export function PearlIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="iruka-pearl" cx="35%" cy="32%" r="70%">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".45" stopColor="#FBD9E6" />
          <stop offset="1" stopColor="#E9A3BE" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="9" fill="url(#iruka-pearl)" stroke="#C9839F" strokeWidth="1" />
      <ellipse cx="9" cy="8.5" rx="2.6" ry="1.6" fill="#FFFFFF" opacity=".85" />
    </svg>
  );
}
