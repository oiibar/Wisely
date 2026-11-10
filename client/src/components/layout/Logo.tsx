/** Rising bars on a rounded tile. Decorative: the brand name is always next to it. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" rx="7" fill="#0b0f14" />
      <rect x="6" y="16" width="4.5" height="8" rx="1.5" fill="#5b8def" />
      <rect x="12.75" y="11" width="4.5" height="13" rx="1.5" fill="#56c4a0" />
      <rect x="19.5" y="6" width="4.5" height="18" rx="1.5" fill="#f5be55" />
    </svg>
  )
}
