"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { ListFilter } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import type { ClickRow } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import type { LiveColumn } from "@/components/dashboard/live/columns"

export function ClickTable({
  rows,
  columns,
  fresh,
  onFilter,
  loadingRows = 0,
}: {
  rows: ClickRow[]
  columns: LiveColumn[]
  /** Rows that arrived over the stream while the page was open. */
  fresh?: Set<string>
  /** Absent on the sample table, which has nothing to filter. */
  onFilter?: (row: ClickRow, column: LiveColumn) => void
  /** Placeholder rows after the real ones while a page loads. */
  loadingRows?: number
}) {
  const reduced = useReducedMotion()
  const width = columns.reduce((sum, c) => sum + c.width, 0)
  const tip = useTableTip()

  return (
    <div
      className="overflow-x-auto overscroll-x-contain"
      onPointerOver={tip.over}
      onPointerLeave={tip.hide}
      onScroll={tip.hide}
    >
      {tip.node}
      <table
        style={{ width }}
        className="min-w-full table-fixed border-separate border-spacing-0 text-sm"
      >
        <colgroup>
          {columns.map((c) => (
            <col key={c.id} style={{ width: c.width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={c.id}
                scope="col"
                className={cn(
                  "h-11 border-border/60 not-last:border-r border-b bg-muted px-4 text-left font-medium text-[13px] text-muted-foreground first:pl-5 last:pr-5 dark:bg-[color-mix(in_oklch,var(--muted)_40%,var(--card))]",
                  c.align === "right" && "text-right",
                  i === 0 && "md:sticky md:left-0 md:z-20"
                )}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {rows.map((row) => {
              const isFresh = fresh?.has(row.click_id) ?? false
              return (
                <motion.tr
                  key={row.click_id}
                  layout={reduced ? false : "position"}
                  initial={isFresh && !reduced ? { opacity: 0, y: -4 } : false}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
                  }}
                  className={cn(
                    "group/row",
                    isFresh &&
                      !reduced &&
                      "[&>td]:animate-[row-fresh_2.4s_ease-out]"
                  )}
                >
                  {columns.map((c, i) => (
                    <Cell
                      key={c.id}
                      row={row}
                      column={c}
                      sticky={i === 0}
                      onFilter={onFilter}
                    />
                  ))}
                </motion.tr>
              )
            })}
          </AnimatePresence>
          {Array.from({ length: loadingRows }, (_, i) => (
            <tr key={`loading-${i}`} aria-hidden>
              {columns.map((c, j) => (
                <td
                  key={c.id}
                  className={cn(TD, j === 0 && "md:sticky md:left-0 md:z-10")}
                >
                  <Skeleton
                    className="h-3.5"
                    style={{ width: `${45 + ((i * 17 + j * 29) % 40)}%` }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const TD =
  "group/cell relative h-13 border-border/40 not-last:border-r border-b bg-card px-4 transition-colors duration-150 first:pl-5 last:pr-5 group-last/row:border-b-0 group-hover/row:bg-[color-mix(in_oklch,var(--muted)_45%,var(--card))]"

type Tip = { text: string; top: number; left: number; mono: boolean }

const TIP_DELAY_MS = 350

/**
 * One tooltip for the whole table, opened from the hovered `data-tip`
 * element: a Radix root per cell would cost thousands of roots. Values only
 * get one when the cell cut them short.
 */
function useTableTip() {
  const [tip, setTip] = React.useState<Tip | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const current = React.useRef<HTMLElement | null>(null)

  const hide = React.useCallback(() => {
    clearTimeout(timer.current)
    current.current = null
    setTip(null)
  }, [])

  const over = React.useCallback(
    (e: React.PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]")
      if (el === current.current) return
      hide()
      if (!el) return
      if (
        el.dataset.tipTruncated !== undefined &&
        el.scrollWidth <= el.clientWidth
      )
        return
      current.current = el
      timer.current = setTimeout(() => {
        const rect = el.getBoundingClientRect()
        setTip({
          text: el.dataset.tip ?? "",
          top: rect.bottom + 8,
          left: Math.max(8, Math.min(rect.left - 13, window.innerWidth - 456)),
          mono: getComputedStyle(el).fontFamily.includes("Mono"),
        })
      }, TIP_DELAY_MS)
    },
    [hide]
  )

  React.useEffect(() => () => clearTimeout(timer.current), [])

  const node =
    tip &&
    createPortal(
      <div
        role="tooltip"
        style={{ top: tip.top, left: tip.left }}
        className={cn(
          "fade-in-0 slide-in-from-top-0.5 pointer-events-none fixed z-50 w-max max-w-md animate-in rounded-lg border border-border/60 bg-popover px-3 py-1.5 text-[13px] text-popover-foreground leading-relaxed shadow-[0_8px_24px_-8px_rgb(0_0_0/0.5)] [overflow-wrap:anywhere]",
          tip.mono && "font-mono tabular-nums"
        )}
      >
        {tip.text}
      </div>,
      document.body
    )

  return { over, hide, node }
}

function Cell({
  row,
  column,
  sticky,
  onFilter,
}: {
  row: ClickRow
  column: LiveColumn
  sticky: boolean
  onFilter?: (row: ClickRow, column: LiveColumn) => void
}) {
  const cell = column.cell(row)
  const filterable =
    onFilter !== undefined &&
    column.filter !== undefined &&
    column.filter.value(row) !== null
  const text = cell?.text ?? "none"

  return (
    <td className={cn(TD, sticky && "md:sticky md:left-0 md:z-10")}>
      {cell && (
        <span
          className={cn(
            "flex min-w-0 items-center gap-2.5 transition-[padding] duration-150",
            column.align === "right" && "justify-end",
            column.mono && "font-mono text-sm tabular-nums",
            filterable && "group-hover/cell:pr-8"
          )}
        >
          {cell.icon}
          <span className="truncate" data-tip={cell.text} data-tip-truncated="">
            {cell.text}
          </span>
        </span>
      )}
      {filterable && (
        <button
          type="button"
          onClick={() => onFilter(row, column)}
          aria-label={`Show only ${column.label}: ${text}`}
          data-tip={`Show only ${column.label.toLowerCase()} ${text}`}
          className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md border border-border/60 bg-card text-muted-foreground opacity-0 transition-opacity duration-150 hover:text-foreground focus-visible:opacity-100 group-hover/cell:opacity-100"
        >
          <ListFilter className="size-3.5" />
        </button>
      )}
    </td>
  )
}
