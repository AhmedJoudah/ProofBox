import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bell, BellOff, Pencil } from "lucide-react";
import { getTask, listCompletions } from "@/lib/maintenance-queries";
import { recurrenceText } from "@/lib/maintenance";
import { daysBetween, todayISO } from "@/lib/warranty";
import { formatDate } from "@/lib/format";
import { isUUID } from "@/lib/parse";
import { TaskBadge } from "@/components/maintenance/task-badge";
import { CompleteForm } from "@/components/maintenance/complete-form";
import { PageHeader, secondaryLink } from "@/components/page-header";
import { FormAlert } from "@/components/auth/form-parts";
import { ConfirmDelete } from "@/components/confirm-delete";
import { completeTask, deleteTask } from "../actions";

export const metadata: Metadata = { title: "Maintenance task" };

const NOTICES: Record<string, { kind: "success" | "error"; text: string }> = {
  created: { kind: "success", text: "Task saved." },
  updated: { kind: "success", text: "Changes saved." },
  completed: { kind: "success", text: "Marked as done." },
  "completed-next": { kind: "success", text: "Marked as done. The next due date has been set." },
  "delete-failed": { kind: "error", text: "The task could not be deleted. Please try again." },
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children || "—"}</dd>
    </div>
  );
}

export default async function TaskPage({ params, searchParams }: PageProps<"/maintenance/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUUID(id)) notFound();
  const [task, history] = await Promise.all([getTask(id), listCompletions(id)]);
  if (!task) notFound();

  const days = daysBetween(todayISO(), task.due_date);
  const notice = NOTICES[typeof sp.notice === "string" ? sp.notice : ""];

  return (
    <>
      <PageHeader
        title={task.task_name}
        description={
          <Link href={`/products/${task.product_id}`} className="font-medium text-brand-deep hover:underline">
            {task.product_name}
          </Link>
        }
        back={{ href: "/maintenance", label: "Maintenance" }}
        actions={
          <>
            <Link href={`/maintenance/${id}/edit`} className={secondaryLink}>
              <Pencil className="size-4" /> Edit
            </Link>
            <ConfirmDelete action={deleteTask.bind(null, id)} label="Delete" question="Delete this task and its history?" />
          </>
        }
      />

      {notice && (
        <div className="mb-4">
          <FormAlert kind={notice.kind}>{notice.text}</FormAlert>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Schedule</h2>
              <TaskBadge state={task.state} />
            </div>
            <dl className="mt-2 divide-y divide-line">
              <Row label={task.status === "scheduled" ? "Next due" : "Was due"}>
                {formatDate(task.due_date)}
                {task.status === "scheduled" &&
                  (days < 0 ? ` (${-days} days overdue)` : days === 0 ? " (today)" : ` (in ${days} days)`)}
              </Row>
              <Row label="Repeats">{recurrenceText(task.recurrence_value, task.recurrence_unit)}</Row>
              <Row label="Reminders">
                <span className="inline-flex items-center gap-1.5">
                  {task.reminders_enabled ? <Bell className="size-4" /> : <BellOff className="size-4" />}
                  {task.reminders_enabled ? "On" : "Off"}
                </span>
              </Row>
              <Row label="Last done">{task.last_completed_at ? formatDate(task.last_completed_at) : null}</Row>
              <Row label="Notes"><span className="whitespace-pre-line">{task.description}</span></Row>
            </dl>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <h2 className="text-base font-semibold">History</h2>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Not done yet.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {history.map((h) => (
                  <li key={h.id} className="rounded-xl bg-surface px-4 py-3 text-sm">
                    <p className="font-medium text-navy">
                      Done {formatDate(h.completed_at)}
                      <span className="font-normal text-muted-foreground"> · was due {formatDate(h.due_date)}</span>
                    </p>
                    {h.notes && <p className="mt-1 whitespace-pre-line text-ink">{h.notes}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside>
          <section className="rounded-2xl border border-line bg-white p-5">
            {task.status === "scheduled" ? (
              <>
                <h2 className="mb-3 text-base font-semibold">Done it?</h2>
                <CompleteForm action={completeTask.bind(null, id)} recurring={Boolean(task.recurrence_value)} />
              </>
            ) : (
              <>
                <h2 className="text-base font-semibold">Task closed</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  To plan it again, <Link href={`/maintenance/${id}/edit`} className="font-medium text-brand-deep hover:underline">edit the task</Link> and set a new due date.
                </p>
              </>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
