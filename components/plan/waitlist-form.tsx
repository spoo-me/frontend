"use client"

import * as React from "react"

import { trackWaitlistJoined } from "@/lib/analytics"
import { cn } from "@/lib/utils"
import { useAuth } from "@/components/auth/auth-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

/**
 * The Business interest form: one button that opens a small dialog, so the
 * card it sits in keeps the same shape as its neighbours. No backend exists
 * for this yet; the `waitlist_joined` event is the list.
 */
export function WaitlistForm({
  buttonClassName,
  size,
}: {
  buttonClassName?: string
  size?: React.ComponentProps<typeof Button>["size"]
}) {
  const { user } = useAuth()
  const [open, setOpen] = React.useState(false)
  const [email, setEmail] = React.useState("")
  const [note, setNote] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [joined, setJoined] = React.useState(false)

  if (joined)
    return (
      <Button
        variant="outline"
        size={size}
        disabled
        className={cn("w-full", buttonClassName)}
      >
        On the waitlist
      </Button>
    )

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next && !email && user?.email) setEmail(user.email)
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size={size}
          className={cn("w-full", buttonClassName)}
        >
          Join the waitlist
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Business waitlist</DialogTitle>
          <DialogDescription>
            Team seats, SSO, audit logs and Slack support on top of Pro. We
            email you the day it opens.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!/\S+@\S+\.\S+/.test(email)) {
              setInvalid(true)
              return
            }
            trackWaitlistJoined({ plan: "business", email, note: note.trim() })
            setJoined(true)
            setOpen(false)
          }}
        >
          <Input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@company.com"
            aria-label="Email for the Business waitlist"
            aria-invalid={invalid || undefined}
            value={email}
            onChange={(e) => {
              setInvalid(false)
              setEmail(e.target.value)
            }}
          />
          <Input
            name="note"
            placeholder="What would you use it for (optional)"
            aria-label="What would you use Business for"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" className="w-full">
            Join the waitlist
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
