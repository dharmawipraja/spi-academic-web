"use client"

// Changed from shadcn's, and lost if re-added with `shadcn add --overwrite`: error toasts stay until closed (the toast.error
// patch below), the theme is fixed to light (the app has no dark mode), toasts sit top right, and next-themes is not used.
import { toast, Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// Errors stay until closed (sonner has no per-type default); every toast.error in the app goes through this.
const showError = toast.error
toast.error = (message, data) => showError(message, { duration: Infinity, closeButton: true, ...data })

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      // The app has no dark mode (nothing sets .dark), so a toast must not follow the OS: its description turned pale grey on the light card
      theme="light"
      className="toaster group"
      // Top right, so the undo toast never covers the bulk bar's buttons at the bottom
      position="top-right"
      // Other successes stay 6 s; undoToast asks for 10 s
      duration={6000}
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
