import { TASK_STATE_LABEL, type TaskState } from "@/lib/maintenance";
import { cn } from "@/lib/utils";

const STYLE: Record<TaskState, string> = {
  overdue: "bg-red-50 text-red-700 ring-red-200",
  due_today: "bg-amber-50 text-amber-800 ring-amber-200",
  due_soon: "bg-amber-50 text-amber-800 ring-amber-200",
  upcoming: "bg-brand-light text-brand-deep ring-brand-soft/50",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelled: "bg-surface text-muted-foreground ring-line",
};

export function TaskBadge({ state }: { state: TaskState }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", STYLE[state])}>
      {TASK_STATE_LABEL[state]}
    </span>
  );
}
