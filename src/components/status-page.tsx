import type { ReactNode } from 'react'
import { SpiLogo } from '@/components/spi-logo'

/**
 * A whole-page answer when there's nothing to show: page not found, an account with no role, a crash. Built like the login
 * page (logo on top, centred). The one picture is a hotel room-door plate, since SPI is a hotel school: "404" is a room
 * that doesn't exist, a key is an account with no key card yet.
 */
export function StatusPage({ plate, title, children, actions }: { plate: ReactNode; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-10 bg-muted/40 px-4 py-10 text-center">
      <SpiLogo variant="full" height={56} alt="SPI Portal, Sekolah Perhotelan Internasional" className="h-14 w-auto" />
      <div className="flex w-full max-w-md flex-col items-center gap-5">
        <DoorPlate>{plate}</DoorPlate>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="max-w-[38ch] text-muted-foreground text-pretty">{children}</p>
        <div className="mt-1 flex w-full flex-col gap-2 sm:w-auto sm:flex-row-reverse sm:justify-center">{actions}</div>
      </div>
    </main>
  )
}

const SCREWS = ['left-2.5 top-2.5', 'right-2.5 top-2.5', 'left-2.5 bottom-2.5', 'right-2.5 bottom-2.5']

function DoorPlate({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="relative flex h-28 w-48 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[inset_0_0_0_3px_oklch(1_0_0/0.18),0_14px_30px_-12px_var(--primary)]"
    >
      {SCREWS.map((at) => (
        <span key={at} className={`absolute size-1.5 rounded-full bg-primary-foreground/45 ${at}`} />
      ))}
      <span className="text-6xl leading-none font-semibold tracking-tight tabular-nums">{children}</span>
    </div>
  )
}
