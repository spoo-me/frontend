import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
  className,
  classNames,
  components,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-3", className)}
      classNames={{
        months: "flex flex-col sm:flex-row gap-4",
        month: "flex flex-col gap-4",
        month_caption: "flex justify-center pt-1 relative items-center",
        caption_label: "text-sm font-medium text-foreground",
        nav: "z-10 flex items-center justify-between absolute inset-x-1 top-1",
        button_previous: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
        ),
        button_next: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
        ),
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "text-muted-foreground rounded-md w-10 font-normal text-[0.8rem]",
        week: "flex w-full mt-2",
        day: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 h-8 w-10",
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-8 w-10 p-0 font-normal aria-selected:opacity-100"
        ),
        range_start:
          "day-range-start rounded-md [&>button]:hover:bg-transparent [&>button]:hover:text-primary-foreground",
        range_end:
          "day-range-end rounded-md [&>button]:hover:bg-transparent [&>button]:hover:text-primary-foreground",
        selected:
          "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-md [&>button]:hover:bg-transparent [&>button]:hover:text-primary-foreground",
        today:
          "not-aria-selected:bg-accent not-aria-selected:text-accent-foreground rounded-md",
        outside: "day-outside not-aria-selected:text-muted-foreground/45",
        disabled: "text-muted-foreground opacity-50",
        range_middle:
          "aria-selected:bg-accent/50 aria-selected:text-accent-foreground [&>button]:hover:bg-accent [&>button]:hover:text-accent-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          ),
        ...components,
      }}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
