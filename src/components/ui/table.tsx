import * as React from "react"
import { cn } from "cn"

function Table({
  className,
  density = "default",
  layout = "auto",
  width = "full",
  scroll = "x",
  ...props
}: React.ComponentProps<"table"> & {
  density?: "default" | "comfortable" | "compact"
  layout?: "auto" | "fixed"
  width?: "full" | "measured" | "columns"
  scroll?: "x" | "both"
}) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        "relative w-full",
        scroll === "x" ? "overflow-x-auto" : "h-full overflow-auto scroll-pb-(--table-footer-height)"
      )}
    >
      <table
        data-slot="table"
        className={cn(
          "w-full caption-bottom text-sm [&_th:not(:last-child)]:border-e [&_td:not(:last-child)]:border-e",
          width === "measured" && "min-w-(--table-width)",
          width === "columns" && "min-w-(--table-width)",
          density === "comfortable" &&
            "[&_td]:h-12 [&_td]:px-4 [&_td]:py-1.5 [&_th]:h-10 [&_th]:px-4",
          density === "compact" && "[&_td]:px-1.5 [&_th]:px-1.5",
          layout === "fixed" && "table-fixed [&_td]:truncate",
          scroll === "both" &&
            "border-separate border-spacing-0 [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-card [&_thead_tr]:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))] [&_thead_th]:shadow-[inset_0_-1px_0_var(--color-border)] [&_tbody_tr:not(:last-child)>*]:shadow-[inset_0_-1px_0_var(--color-border)] [&_tfoot_tr:first-child>*]:shadow-[0_-1px_0_var(--color-border)]",
          className
        )}
        {...props}
      />
    </div>
  )
}

function TableHeader({
  className,
  surface = "default",
  ...props
}: React.ComponentProps<"thead"> & { surface?: "default" | "muted" }) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "[&_tr]:border-b",
        surface === "muted" && "bg-muted/50 [&_tr]:hover:bg-transparent",
        className
      )}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, sticky = false, ...props }: React.ComponentProps<"tfoot"> & { sticky?: boolean }) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        sticky && "sticky bottom-0 z-10 bg-card",
        className
      )}
      {...props}
    />
  )
}

function TableRow({
  className,
  surface = "default",
  drag = false,
  pinned = false,
  tone,
  ...props
}: React.ComponentProps<"tr"> & { surface?: "default" | "muted" | "primary"; drag?: boolean | "overlay"; pinned?: boolean; tone?: "skipped" | "shortfall" }) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted data-[invalid]:bg-destructive/10",
        pinned && "bg-card hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))] has-aria-expanded:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]",
        pinned && "data-[invalid]:bg-[color-mix(in_srgb,var(--destructive)_10%,var(--card))] data-[invalid]:hover:bg-[color-mix(in_srgb,var(--destructive)_15%,var(--card))]",
        tone === "skipped" && "bg-muted text-foreground hover:bg-muted",
        tone === "shortfall" && "bg-[color-mix(in_srgb,var(--warning)_10%,var(--card))] hover:bg-[color-mix(in_srgb,var(--warning)_15%,var(--card))]",
        drag === true && "relative z-1 border-b-0 bg-card shadow-[inset_0_-1px_0_var(--color-border)] [transform:var(--row-transform)] [transition:var(--row-transition)] hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))] data-[dragging=true]:z-0 data-[dragging=true]:bg-muted data-[dragging=true]:hover:bg-muted [&[data-dragging=true]>td>*]:invisible",
        drag === "overlay" && "cursor-grabbing border-b-0 bg-[color-mix(in_srgb,var(--primary)_8%,var(--background))] shadow-lg hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--background))]",
        surface === "muted" && "bg-muted/30 font-medium has-aria-expanded:bg-muted/30",
        pinned && surface === "muted" && "bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))] hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]",
        surface === "primary" && "bg-primary text-primary-foreground font-medium hover:bg-primary has-aria-expanded:bg-primary data-[state=selected]:bg-primary",
        className
      )}
      {...props}
    />
  )
}

const stickyClasses = (sticky: boolean | "end") =>
  sticky &&
  cn(
    "sticky bg-inherit after:pointer-events-none after:absolute after:inset-y-0 after:w-px after:bg-border",
    sticky === "end" ? "border-s-0! after:-start-px" : "border-e-0! after:end-0"
  )

function TableHead({
  className,
  width = "default",
  sticky = false,
  stickyOffset = 0,
  style,
  ...props
}: React.ComponentProps<"th"> & { width?: "default" | "icon" | "fit" | "patient" | "wide"; sticky?: boolean | "end"; stickyOffset?: number | string }) {
  return (
    <th
      data-slot="table-head"
      data-sticky={sticky === "end" ? "end" : undefined}
      style={sticky ? { ...style, ...(sticky === "end" ? { insetInlineEnd: stickyOffset } : { insetInlineStart: stickyOffset }) } : style}
      className={cn(
        "h-10 px-2 text-start align-middle font-medium whitespace-nowrap text-foreground",
        width === "patient" && "w-52 max-w-52 whitespace-normal",
        width === "icon" && "w-16",
        width === "fit" && "w-px",
        width === "wide" && "min-w-64",
        stickyClasses(sticky),
        sticky && "z-2",
        className
      )}
      {...props}
    />
  )
}

function TableCell({
  className,
  tone = "default",
  rowHeader = false,
  sticky = false,
  stickyOffset = 0,
  style,
  ...props
}: React.ComponentProps<"td"> & { rowHeader?: boolean; tone?: "default" | "danger"; sticky?: boolean | "end"; stickyOffset?: number | string }) {
  const Component = rowHeader ? "th" : "td"
  return (
    <Component
      scope={rowHeader ? "row" : undefined}
      data-slot="table-cell"
      data-sticky={sticky === "end" ? "end" : undefined}
      style={sticky ? { ...style, ...(sticky === "end" ? { insetInlineEnd: stickyOffset } : { insetInlineStart: stickyOffset }) } : style}
      className={cn(
        "p-2 text-start align-middle whitespace-nowrap",
        rowHeader && "font-normal",
        stickyClasses(sticky),
        sticky && "z-1",
        tone === "danger" && "bg-destructive/10 text-destructive",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
