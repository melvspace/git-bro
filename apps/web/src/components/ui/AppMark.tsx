export function AppMark({ size = 19 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="15" fill="#ff775d" />
      <g stroke="#191a1d" strokeWidth="5.5" strokeLinecap="round" fill="none">
        <path d="M22 18v28m0-4c0-13 22-4 22-21" />
        <g fill="#ff775d">
          <circle cx="22" cy="17" r="5.5" />
          <circle cx="44" cy="19" r="5.5" />
          <circle cx="22" cy="47" r="5.5" />
        </g>
      </g>
    </svg>
  )
}
