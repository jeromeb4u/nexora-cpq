import Link from 'next/link';
import { Button } from '@nexora/ui';

/**
 * Public pages: readable without a session.
 *
 * Deliberately static — no session lookup — so these pages never touch the
 * database and cannot leak anything about who is signed in. "Open the app"
 * goes to `/`, which routes to the dashboard or sign-in as appropriate.
 */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-raised)]">
        <div className="mx-auto flex h-[var(--spacing-topbar)] max-w-5xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2">
            <svg viewBox="0 0 16 16" className="size-6" aria-hidden focusable="false">
              <rect width="16" height="16" rx="3" fill="var(--accent-solid)" />
              <path
                d="M4.5 11.5v-7l7 7v-7"
                fill="none"
                stroke="var(--text-inverse)"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-sm font-semibold text-[var(--text-primary)]">Nexora Telecom</span>
          </Link>
          <Button asChild size="sm">
            <Link href="/">Open the app</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
