import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, ChevronRight, Minus } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@nexora/ui';
import { Permission, QuoteScope, ROLE_LABELS, can, quoteReadScope } from '@nexora/auth/permissions';
import {
  DISCOUNT_ESCALATION_ORDER,
  QUOTE_TRANSITIONS,
  QUOTE_VALIDITY_DAYS,
  ROLE_MAX_DISCOUNT_BPS,
  TCV_APPROVAL_THRESHOLD_CENTS,
} from '@nexora/cpq-engine';
import { type QuoteStatus, type Role, Role as Roles } from '@nexora/types';

export const metadata: Metadata = { title: 'Permissions & approvals FAQ' };

/*
 * Every table on this page is generated from the same modules the server
 * enforces — the RBAC matrix, the discount policy and the quote state machine.
 * Change the policy and this page changes with it; it cannot drift.
 */

const ROLES: readonly Role[] = [
  Roles.SALES_REP,
  Roles.SALES_MANAGER,
  Roles.PRICING_ADMIN,
  Roles.ADMIN,
];

const MATRIX_ROWS: readonly { readonly label: string; readonly permission: Permission }[] = [
  { label: 'View customers', permission: Permission.CUSTOMER_READ },
  { label: 'Create and edit customers', permission: Permission.CUSTOMER_UPDATE },
  { label: 'Create quotes', permission: Permission.QUOTE_CREATE },
  { label: 'Edit their own quotes', permission: Permission.QUOTE_UPDATE_OWN },
  { label: "Edit anyone's quotes", permission: Permission.QUOTE_UPDATE_ANY },
  { label: 'See the approvals queue', permission: Permission.APPROVAL_READ_QUEUE },
  { label: 'Approve or reject quotes', permission: Permission.APPROVAL_DECIDE },
  { label: 'Manage products and rules', permission: Permission.PRODUCT_MANAGE },
  { label: 'Change pricing and discount limits', permission: Permission.PRICING_MANAGE },
  { label: 'Manage users', permission: Permission.USER_MANAGE },
];

const SCOPE_TEXT: Record<QuoteScope, { readonly title: string; readonly body: string }> = {
  [QuoteScope.OWN]: { title: 'Own', body: 'Only quotes they own.' },
  [QuoteScope.TEAM]: {
    title: 'Team',
    body: 'Their own quotes plus those of their direct reports.',
  },
  [QuoteScope.ALL]: { title: 'All', body: 'Every quote in the system.' },
  [QuoteScope.NONE]: { title: 'None', body: 'No quotes at all.' },
};

const MAIN_PATH: readonly QuoteStatus[] = [
  'DRAFT',
  'CONFIGURING',
  'READY_FOR_REVIEW',
  'APPROVAL_REQUIRED',
  'APPROVED',
  'SENT_TO_CUSTOMER',
  'ACCEPTED',
];

function statusLabel(status: string): string {
  const words = status.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function percent(bps: number): string {
  return `${bps / 100}%`;
}

function euros(cents: number): string {
  return `€${(cents / 100).toLocaleString('en-GB')}`;
}

function rolesText(roles: readonly Role[]): string {
  return roles.length === ROLES.length ? 'Any role' : roles.map((r) => ROLE_LABELS[r]).join(', ');
}

function Faq({
  question,
  children,
  open = false,
}: {
  question: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className="group rounded-md border border-[var(--border-subtle)] bg-[var(--surface-raised)]"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 text-[var(--text-tertiary)] transition-transform group-open:rotate-90"
          aria-hidden
        />
        {question}
      </summary>
      <div className="space-y-2 px-4 pb-4 pl-10 text-sm leading-relaxed text-[var(--text-secondary)]">
        {children}
      </div>
    </details>
  );
}

function SectionHeading({
  id,
  letter,
  title,
  description,
}: {
  id: string;
  letter: string;
  title: string;
  description: string;
}) {
  return (
    <div id={id} className="scroll-mt-6 pt-4">
      <div className="flex items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-md bg-[var(--accent-solid)] text-sm font-semibold text-[var(--text-inverse)]">
          {letter}
        </span>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
      </div>
      <p className="mt-1 text-sm text-[var(--text-tertiary)]">{description}</p>
    </div>
  );
}

export default function FaqPage() {
  const maxBps = Math.max(...Object.values(ROLE_MAX_DISCOUNT_BPS));
  const ladder = DISCOUNT_ESCALATION_ORDER.reduce<
    { readonly from: number; readonly to: number; readonly roles: Role[] }[]
  >((bands, role) => {
    const to = ROLE_MAX_DISCOUNT_BPS[role];
    const last = bands[bands.length - 1];
    if (last && last.to === to) {
      last.roles.push(role);
      return bands;
    }
    return [...bands, { from: last ? last.to : 0, to, roles: [role] }];
  }, []);
  const transitions = MAIN_PATH.concat(['REJECTED', 'EXPIRED']).flatMap((from) =>
    QUOTE_TRANSITIONS[from]
      .filter((rule) => rule.to !== 'CANCELLED')
      .map((rule) => ({ from, ...rule })),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <Badge tone="brand">FAQ</Badge>
        <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
          How permissions and approvals work
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Who may do what, who sees which quotes, when a discount needs approval, and how a quote
          moves from draft to accepted. Every table on this page is generated from the same code the
          server enforces, so it always matches what the system actually does.
        </p>
        <nav className="flex flex-wrap gap-2 pt-2" aria-label="FAQ sections">
          {[
            ['#roles', 'A · Roles & permissions'],
            ['#visibility', 'B · Who sees which quotes'],
            ['#limits', 'C · Approval limits'],
            ['#workflow', 'D · Approval workflow'],
            ['#try', 'Try it yourself'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-solid)]"
            >
              {label}
            </a>
          ))}
        </nav>
      </div>

      {/* A ------------------------------------------------------------- */}
      <SectionHeading
        id="roles"
        letter="A"
        title="Roles & permissions"
        description="Four roles, each with a fixed set of capabilities kept in one table."
      />
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-tertiary)]">
                <th className="px-4 py-2 font-medium">Capability</th>
                {ROLES.map((role) => (
                  <th key={role} className="px-3 py-2 text-center font-medium">
                    {ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRIX_ROWS.map((row) => (
                <tr
                  key={row.permission}
                  className="border-b border-[var(--border-subtle)] last:border-0"
                >
                  <td className="px-4 py-2 text-[var(--text-primary)]">{row.label}</td>
                  {ROLES.map((role) => (
                    <td key={role} className="px-3 py-2 text-center">
                      {can(role, row.permission) ? (
                        <Check
                          className="mx-auto size-4 text-[var(--color-success-600)]"
                          aria-label="Yes"
                        />
                      ) : (
                        <Minus
                          className="mx-auto size-4 text-[var(--text-tertiary)]"
                          aria-label="No"
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="space-y-2">
        <Faq question="What roles are there, and what can each one do?" open>
          <p>
            A <strong>Sales Representative</strong> manages customers and creates and edits their
            own quotes. A <strong>Sales Manager</strong> can do the same, can also see the team’s
            quotes, and decides approvals. A <strong>Pricing Administrator</strong> owns the product
            catalogue, the compatibility rules and the pricing policy, and can approve larger
            discounts. An <strong>Administrator</strong> manages users and the system.
          </p>
        </Faq>
        <Faq question="How does the system decide whether someone may do something?">
          <p>
            Every role has a list of permissions, such as <code>quote:create</code> or{' '}
            <code>approval:decide</code>, held in one table (the matrix above). All code asks the
            same function, <code>can(role, permission)</code>. Nowhere is a role name compared
            directly, so the table is the single place to read and review who may do what.
          </p>
        </Faq>
        <Faq question="If a button is hidden, is that the protection?">
          <p>
            No. The interface uses the same table to decide which buttons and menu items to show,
            but that is only convenience.{' '}
            <strong>Every action is checked again on the server.</strong> Calling the server
            directly, without the interface, gets exactly the same answer.
          </p>
        </Faq>
        <Faq question="Why can a Sales Manager approve discounts but not change the discount limits?">
          <p>
            Separation of duties. The person approving a deal should not also control the rules that
            decide whether approval was needed. Managers approve; only a Pricing Administrator
            changes the policy.
          </p>
        </Faq>
        <Faq question="Can a Sales Manager change a representative’s quote?">
          <p>
            A manager can <strong>see</strong> the team’s quotes but cannot <strong>edit</strong>{' '}
            them. Editing is deliberately stricter than reading, so nobody can rewrite a rep’s
            pricing behind their back.
          </p>
        </Faq>
        <Faq question="Can users give themselves a higher role?">
          <p>
            No. The role, the manager link and the active flag cannot be set through any form or
            request a user can submit; accounts are provisioned. A deactivated user is treated as
            signed out, even with a still-valid session cookie.
          </p>
        </Faq>
        <Faq question="How hard is it to add a new role?">
          <p>
            It is a change to the tables, not to screens. The role list is typed, so a new role does
            not compile until its permissions, approval limit and display name are defined — then
            the tests are extended.
          </p>
        </Faq>
      </div>

      {/* B ------------------------------------------------------------- */}
      <SectionHeading
        id="visibility"
        letter="B"
        title="Who sees which quotes"
        description="Visibility is a scope that is turned straight into the database query."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        {[QuoteScope.OWN, QuoteScope.TEAM, QuoteScope.ALL].map((scope) => (
          <Card key={scope}>
            <CardHeader>
              <CardTitle>{SCOPE_TEXT[scope].title}</CardTitle>
              <CardDescription>{SCOPE_TEXT[scope].body}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {ROLES.filter((role) => quoteReadScope(role) === scope).map((role) => (
                <Badge key={role} tone="brand">
                  {ROLE_LABELS[role]}
                </Badge>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="rounded-sm bg-[var(--surface-sunken)] px-2 py-1">Who is signed in?</span>
          <ChevronRight className="size-4 text-[var(--text-tertiary)]" aria-hidden />
          <span className="rounded-sm bg-[var(--surface-sunken)] px-2 py-1">
            Scope: own · team · all
          </span>
          <ChevronRight className="size-4 text-[var(--text-tertiary)]" aria-hidden />
          <code className="rounded-sm bg-[var(--surface-sunken)] px-2 py-1">
            WHERE ownerId IN (…)
          </code>
          <ChevronRight className="size-4 text-[var(--text-tertiary)]" aria-hidden />
          <span className="rounded-sm bg-[var(--color-success-50)] px-2 py-1 text-[var(--color-success-700)]">
            Only permitted rows are ever loaded
          </span>
        </CardContent>
      </Card>
      <div className="space-y-2">
        <Faq question="Who can see which quotes?" open>
          <p>
            A Sales Representative sees only their own quotes. A Sales Manager sees their own plus
            those of their direct reports. A Pricing Administrator and an Administrator see every
            quote. Teams come from the data — each user has a manager — so no groups are hard-coded.
          </p>
        </Faq>
        <Faq question="Why is the visibility rule part of the database query?">
          <p>
            A common security bug is to load a record by its id and only then check whether the user
            may see it; forget the check once and data leaks (an “IDOR”). Here the rule is built
            into the query’s <code>WHERE</code> clause, so a record the user may not see is never
            loaded at all. There is no check to forget.
          </p>
        </Faq>
        <Faq question="Why “not found” rather than “access denied”?">
          <p>
            “Access denied” confirms that the record exists. Answering “not found” means someone
            trying different ids learns nothing about what is in the system. A quote you can see but
            may not edit still gives a clear “no permission” message.
          </p>
        </Faq>
        <Faq question="What happens if a role has no defined visibility?">
          <p>
            The system fails closed: an unknown case produces a filter that matches nothing, never
            one that returns everything.
          </p>
        </Faq>
        <Faq question="How would this extend to several companies on one platform?">
          <p>
            With the same pattern one level higher: a company (tenant) id on every record, added to
            every query by the same filter builder, with PostgreSQL row-level security as a second,
            independent layer. This demo is single-company; that is the planned extension.
          </p>
        </Faq>
      </div>

      {/* C ------------------------------------------------------------- */}
      <SectionHeading
        id="limits"
        letter="C"
        title="Approval limits"
        description="How much discount each role may give, and who approves anything above it."
      />
      <Card>
        <CardContent>
          <div className="flex overflow-hidden rounded-md border border-[var(--border-subtle)] text-center text-xs">
            {ladder.map((band, index) => (
              <div
                key={band.to}
                style={{ flex: band.to - band.from }}
                className={
                  'border-r border-[var(--border-subtle)] px-2 py-3 ' +
                  (index === 0
                    ? 'bg-[var(--color-success-50)] text-[var(--color-success-700)]'
                    : index === 1
                      ? 'bg-[var(--accent-subtle)] text-[var(--accent-solid)]'
                      : 'bg-[var(--color-info-50)] text-[var(--color-info-700)]')
                }
              >
                <div className="opacity-80">
                  {percent(band.from)}–{percent(band.to)}
                </div>
                <div className="font-semibold">
                  {band.roles.map((role) => ROLE_LABELS[role]).join(' / ')}
                </div>
              </div>
            ))}
            <div
              style={{ flex: maxBps / 3 }}
              className="bg-[var(--color-danger-50)] px-2 py-3 text-[var(--color-danger-700)]"
            >
              <div>over {percent(maxBps)}</div>
              <div className="font-semibold">Nobody</div>
            </div>
          </div>
          <p className="mt-3 text-xs text-[var(--text-tertiary)]">
            Separately, any quote with a total contract value of{' '}
            {euros(TCV_APPROVAL_THRESHOLD_CENTS)} or more needs approval, whatever the discount.
          </p>
        </CardContent>
      </Card>
      <div className="space-y-2">
        <Faq question="When does a quote need approval?" open>
          <p>Two things trigger it:</p>
          <p>
            <strong>1.</strong> The requested discount is above the requester’s own limit —{' '}
            {ROLES.map(
              (role) => `${ROLE_LABELS[role]} ${percent(ROLE_MAX_DISCOUNT_BPS[role])}`,
            ).join(', ')}
            .
          </p>
          <p>
            <strong>2.</strong> The total contract value is {euros(TCV_APPROVAL_THRESHOLD_CENTS)} or
            more. That deserves a second pair of eyes even at list price.
          </p>
        </Faq>
        <Faq question="Who has to approve it?">
          <p>
            The <strong>lowest role whose limit covers the discount</strong>. A representative
            asking for 18% goes to a Sales Manager, not straight to an administrator. Only people
            who could actually approve that amount are notified — never the requester or the quote’s
            owner.
          </p>
        </Faq>
        <Faq question="Can a Sales Manager approve a 30% discount?">
          <p>
            A manager may <strong>reject</strong> it but not <strong>approve</strong> it. Holding an
            approver role is not the same as having authority for this amount; a 30% request needs a
            Pricing Administrator.
          </p>
        </Faq>
        <Faq question="What if someone asks for 99%?">
          <p>
            Anything above {percent(maxBps)} cannot be approved by anyone; the quote is blocked with
            a message to reduce the discount. The browser only ever sends a <em>requested</em>{' '}
            discount, never a price — the server recalculates everything from the catalogue, so a
            manipulated request cannot change the money.
          </p>
        </Faq>
        <Faq question="Even an Administrator is limited?">
          <p>
            Yes. Full access means administering the system, not giving away margin without limit.
            Each product can also cap its own maximum discount, which limits that product’s line.
          </p>
        </Faq>
        <Faq question="Where are the limits defined, and what if they change?">
          <p>
            All thresholds live in one policy module, as data, with tests; no screen hard-codes a
            limit. A request is re-checked against the current policy when it is submitted, and each
            approval stores a snapshot of what was requested and allowed, so history stays correct
            after the policy changes.
          </p>
        </Faq>
      </div>

      {/* D ------------------------------------------------------------- */}
      <SectionHeading
        id="workflow"
        letter="D"
        title="Approval workflow"
        description="A quote moves through fixed statuses. Every allowed move, and who may make it, is declared in one table."
      />
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {MAIN_PATH.map((status, index) => (
              <span key={status} className="flex items-center gap-1.5">
                <span
                  className={
                    'rounded-sm border px-2 py-1 font-medium ' +
                    (status === 'APPROVAL_REQUIRED'
                      ? 'border-[var(--color-warning-200)] bg-[var(--color-warning-50)] text-[var(--color-warning-700)]'
                      : status === 'APPROVED' || status === 'ACCEPTED'
                        ? 'border-[var(--color-success-200)] bg-[var(--color-success-50)] text-[var(--color-success-700)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-primary)]')
                  }
                >
                  {statusLabel(status)}
                </span>
                {index < MAIN_PATH.length - 1 ? (
                  <ChevronRight className="size-3.5 text-[var(--text-tertiary)]" aria-hidden />
                ) : null}
              </span>
            ))}
          </div>
          <p className="text-xs text-[var(--text-tertiary)]">
            Side paths: Approval required → <strong>Rejected</strong> (a reason is mandatory) → back
            to Configuring · Sent → <strong>Expired</strong> after {QUOTE_VALIDITY_DAYS} days · any
            open status → <strong>Cancelled</strong>.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Every allowed move</CardTitle>
          <CardDescription>
            Read directly from the quote state machine. Anything not listed is refused by the
            server. Moves to Cancelled are omitted for brevity.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-tertiary)]">
                <th className="px-4 py-2 font-medium">From</th>
                <th className="px-4 py-2 font-medium">To</th>
                <th className="px-4 py-2 font-medium">Who may do it</th>
                <th className="px-4 py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody>
              {transitions.map((t) => (
                <tr
                  key={`${t.from}-${t.to}`}
                  className="border-b border-[var(--border-subtle)] last:border-0"
                >
                  <td className="whitespace-nowrap px-4 py-2">{statusLabel(t.from)}</td>
                  <td className="whitespace-nowrap px-4 py-2 font-medium text-[var(--text-primary)]">
                    {statusLabel(t.to)}
                  </td>
                  <td className="px-4 py-2">
                    <span className="text-[var(--text-secondary)]">{rolesText(t.roles)}</span>
                    {t.forbidsSelf ? (
                      <Badge tone="warning" className="ml-2">
                        not the quote’s owner
                      </Badge>
                    ) : null}
                  </td>
                  <td className="px-4 py-2 text-[var(--text-tertiary)]">{t.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="space-y-2">
        <Faq question="Can someone skip approval by setting the status directly?" open>
          <p>
            No. The status is not a free field. The server refuses any move that is not in the table
            above, so sending <code>status: APPROVED</code> does nothing. Approving and rejecting
            are only possible through the approval queue, which needs an open request.
          </p>
        </Faq>
        <Faq question="Can someone approve their own quote?">
          <p>
            No — not even an Administrator. It is enforced twice, independently: by the permission
            check and by the state machine itself, where approve and reject are marked “not the
            quote’s owner”. Your own quotes do not even appear in your approval queue.
          </p>
        </Faq>
        <Faq question="What if two approvers click at the same moment?">
          <p>
            Exactly one decision wins. It is saved with the condition “only if still pending”,
            inside a database transaction; the second approver is told it has already been decided,
            and no duplicate audit entry or notification is created.
          </p>
        </Faq>
        <Faq question="What if the quote changes while it waits for approval?">
          <p>
            Each approval belongs to one specific version of the quote. A change creates a new
            version, so the old approval can no longer be decided and nobody approves out-of-date
            figures. If the representative withdraws the request to keep editing, it is closed as
            withdrawn and logged.
          </p>
        </Faq>
        <Faq question="What happens if an approved quote is changed?">
          <p>
            It must go back to Configuring, which voids the approval; the new figures need approval
            again. Old versions are never overwritten — they stay in the history, so what was
            approved can always be seen.
          </p>
        </Faq>
        <Faq question="Is every step recorded?">
          <p>
            Yes. Each change is saved in the same transaction as its audit entry and in-app
            notification, so a change can never exist without its record, and there is never a
            record of a change that did not happen. Emails are sent only after the change is
            committed, so an email outage can never block an approval.
          </p>
        </Faq>
        <Faq question="How is this tested?">
          <p>
            The permission and workflow rules are plain functions with unit tests — for example
            “never lets anyone approve their own quote, including an administrator”. Service tests
            run against a real PostgreSQL database, and Playwright browser tests cover the full
            approval flow and access control.
          </p>
        </Faq>
      </div>

      {/* Try it -------------------------------------------------------- */}
      <div id="try" className="scroll-mt-6 pt-4">
        <Card>
          <CardHeader>
            <CardTitle>Try it yourself</CardTitle>
            <CardDescription>A five-minute path through everything above.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[var(--text-secondary)]">
              <li>
                On the sign-in page, choose the <strong>Sales Representative</strong> demo account.
              </li>
              <li>
                Open quote <strong>QT-10482</strong> (ACME GmbH): an 18% discount, above the rep’s{' '}
                {percent(ROLE_MAX_DISCOUNT_BPS.SALES_REP)} limit, so it waits in{' '}
                <em>Approval required</em>. Note there is no Approve button for the rep.
              </li>
              <li>
                Sign out and choose the <strong>Sales Manager</strong> account. Open{' '}
                <strong>Approvals</strong> and approve it.
              </li>
              <li>
                Open the quote again: the decision and every step are in its activity timeline.
              </li>
            </ol>
            <div className="mt-4">
              <Link
                href="/sign-in"
                className="text-sm font-medium text-[var(--accent-solid)] hover:underline"
              >
                Go to sign-in →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <p className="text-2xs pt-4 text-center text-[var(--text-tertiary)]">
        Nexora Telecom is a fictional company created for a portfolio project. All customers,
        pricing and quotes are invented demonstration data.
      </p>
    </div>
  );
}
