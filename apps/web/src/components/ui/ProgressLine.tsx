export function ProgressLine({ active, label }: { active: boolean; label: string }) {
  return (
    <div className="relative z-10 h-px shrink-0 bg-edge">
      {active && (
        <div
          role="progressbar"
          aria-label={label}
          className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden"
        >
          <div className="animate-indeterminate h-full w-1/3 bg-accent" />
        </div>
      )}
    </div>
  )
}
