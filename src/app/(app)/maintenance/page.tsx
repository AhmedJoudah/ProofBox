import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Repeat, Wrench } from "lucide-react";
import { listTasks, type Task } from "@/lib/maintenance-queries";
import { recurrenceText } from "@/lib/maintenance";
import { daysBetween, todayISO } from "@/lib/warranty";
import { formatDate } from "@/lib/format";
import { TaskBadge } from "@/components/maintenance/task-badge";
import { PageHeader, primaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";

export const metadata: Metadata = { title: "Maintenance" };

function dueText(t: Task, today: string) {
  if (t.status !== "scheduled") return t.last_completed_at ? `done ${formatDate(t.last_completed_at)}` : "";
  const d = daysBetween(today, t.due_date);
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} overdue`;
  if (d === 0) return "today";
  return `in ${d} day${d === 1 ? "" : "s"}`;
}

function TaskList({ title, tasks, today }: { title: string; tasks: Task[]; today: string }) {
  if (tasks.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink/60">
        {title} <span className="font-normal">({tasks.length})</span>
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {tasks.map((t) => (
          <li key={t.id}>
            <Link href={`/maintenance/${t.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-surface sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-navy">{t.task_name}</p>
                <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                  {t.product_name}
                  {t.recurrence_value && (
                    <>
                      <span aria-hidden>·</span>
                      <Repeat className="size-3.5 shrink-0" /> {recurrenceText(t.recurrence_value, t.recurrence_unit)}
                    </>
                  )}
                </p>
              </div>
              <div className="hidden text-right text-sm sm:block">
                <p className="text-ink">{t.status === "scheduled" ? formatDate(t.due_date) : ""}</p>
                <p className="text-muted-foreground">{dueText(t, today)}</p>
              </div>
              <div className="w-24 text-right">
                <TaskBadge state={t.state} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function MaintenancePage({ searchParams }: PageProps<"/maintenance">) {
  const sp = await searchParams;
  const tasks = await listTasks();
  const today = todayISO();
  const by = (...states: Task["state"][]) => tasks.filter((t) => states.includes(t.state));
  const done = by("completed", "cancelled").sort((a, b) => (b.last_completed_at ?? "").localeCompare(a.last_completed_at ?? ""));

  return (
    <>
      <PageHeader
        title="Maintenance"
        description="Recurring care and service for your products."
        actions={
          <Link href="/maintenance/new" className={primaryLink}>
            <Plus className="size-4" /> Add task
          </Link>
        }
      />

      {sp.notice === "deleted" && (
        <div className="mb-4">
          <FormAlert kind="success">Task deleted.</FormAlert>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
            <Wrench className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No maintenance tasks yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Plan things like filter changes, car service or yearly AC cleaning, and get a reminder before they are due.
          </p>
          <Link href="/maintenance/new" className={`${primaryLink} mt-6`}>
            <Plus className="size-4" /> Add task
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <TaskList title="Overdue" tasks={by("overdue")} today={today} />
          <TaskList title="Due within 7 days" tasks={by("due_today", "due_soon")} today={today} />
          <TaskList title="Upcoming" tasks={by("upcoming")} today={today} />
          <TaskList title="Completed" tasks={done} today={today} />
        </div>
      )}
    </>
  );
}
