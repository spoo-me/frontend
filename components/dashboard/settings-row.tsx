import * as React from "react"

export function Row({
  label,
  description,
  children,
}: {
  label: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 font-medium text-foreground text-sm">
          {label}
        </div>
        {description && (
          <div className="mt-1 truncate text-[13px] text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </div>
  )
}
