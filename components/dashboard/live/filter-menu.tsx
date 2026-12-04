"use client"

import * as React from "react"
import {
  AppWindow,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  CornerDownRight,
  Flag,
  Globe,
  Hash,
  ListFilter,
  MapPin,
  Megaphone,
  MonitorSmartphone,
  QrCode,
  Split,
} from "lucide-react"

import type { ClickRow } from "@/lib/api"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { COLUMNS, type LiveColumn } from "@/components/dashboard/live/columns"

const FILTERABLE = COLUMNS.filter((c) => c.filter)

const FIELD_ICON: Partial<Record<LiveColumn["id"], typeof Globe>> = {
  domain: Globe,
  short_code: Hash,
  country: Flag,
  city: MapPin,
  browser: Compass,
  os: AppWindow,
  device: MonitorSmartphone,
  referrer: CornerDownRight,
  bot: Bot,
  utm_source: Megaphone,
  utm_medium: Megaphone,
  utm_campaign: Megaphone,
  variant: Split,
  trigger: QrCode,
}

type Facet = { value: string; count: number; row: ClickRow }

/** Distinct values of one column across the clicks on screen, most frequent first. */
function facets(rows: ClickRow[], column: LiveColumn): Facet[] {
  const seen = new Map<string, Facet>()
  for (const row of rows) {
    const value = column.filter?.value(row)
    if (value === null || value === undefined) continue
    const f = seen.get(value)
    if (f) f.count += 1
    else seen.set(value, { value, count: 1, row })
  }
  return [...seen.values()].sort((a, b) => b.count - a.count)
}

export function FilterMenu({
  rows,
  onFilter,
}: {
  rows: ClickRow[]
  onFilter: (row: ClickRow, column: LiveColumn) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [field, setField] = React.useState<LiveColumn | null>(null)
  const [search, setSearch] = React.useState("")

  const values = field ? facets(rows, field) : []
  const needle = search.trim().toLowerCase()
  const shown = field
    ? values.filter((f) =>
        (field.cell(f.row)?.text ?? "").toLowerCase().includes(needle)
      )
    : FILTERABLE.filter((c) => c.label.toLowerCase().includes(needle))

  const pickField = (c: LiveColumn) => {
    setField(c)
    setSearch("")
  }
  const back = () => {
    setField(null)
    setSearch("")
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) back()
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline">
          <ListFilter data-icon="inline-start" />
          Filter
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 overflow-hidden p-0">
        <Command shouldFilter={false}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder={
              field ? `Search ${field.label.toLowerCase()}` : "Filter by"
            }
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !search && field) back()
            }}
          />
          <CommandList>
            {!field && <CommandEmpty>No such column</CommandEmpty>}
            {field && (
              <CommandItem
                value="__back"
                onSelect={back}
                className="text-muted-foreground"
              >
                <ChevronLeft className="size-4" />
                {field.label}
              </CommandItem>
            )}
            {field && shown.length === 0 && (
              <div className="py-6 text-center text-muted-foreground text-sm">
                No matching values on screen
              </div>
            )}
            {field
              ? (shown as Facet[]).map((f) => {
                  const cell = field.cell(f.row)
                  return (
                    <CommandItem
                      key={f.value}
                      value={f.value || "__empty"}
                      onSelect={() => {
                        onFilter(f.row, field)
                        setOpen(false)
                        back()
                      }}
                      className="gap-2.5"
                    >
                      {cell?.icon}
                      <span
                        className={
                          field.mono
                            ? "min-w-0 flex-1 truncate font-mono"
                            : "min-w-0 flex-1 truncate"
                        }
                      >
                        {cell?.text ?? "none"}
                      </span>
                      <span className="font-mono text-muted-foreground text-xs tabular-nums">
                        {f.count}
                      </span>
                    </CommandItem>
                  )
                })
              : (shown as LiveColumn[]).map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    onSelect={() => pickField(c)}
                    className="gap-2.5"
                  >
                    <FieldIcon column={c} />
                    <span className="flex-1">{c.label}</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </CommandItem>
                ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function FieldIcon({ column }: { column: LiveColumn }) {
  const Icon = FIELD_ICON[column.id] ?? ListFilter
  return <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
}
