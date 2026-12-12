import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTask, listProductOptions } from "@/lib/maintenance-queries";
import { isUUID } from "@/lib/parse";
import { TaskForm } from "@/components/maintenance/task-form";
import { getAccount } from "@/lib/account";
import { PageHeader } from "@/components/page-header";
import { updateTask } from "../../actions";

export const metadata: Metadata = { title: "Edit maintenance task" };

export default async function EditTaskPage({ params }: PageProps<"/maintenance/[id]/edit">) {
  const { id } = await params;
  if (!isUUID(id)) notFound();
  const [task, products] = await Promise.all([getTask(id), listProductOptions()]);
  if (!task) notFound();

  return (
    <>
      <PageHeader title="Edit task" back={{ href: `/maintenance/${id}`, label: task.task_name }} />
      <div className="max-w-3xl">
        <TaskForm
            isPlus={(await getAccount()).isPlus}
          action={updateTask.bind(null, id)}
          products={products}
          initial={{
            product_id: task.product_id,
            task_name: task.task_name,
            description: task.description ?? "",
            due_date: task.due_date,
            repeats: task.recurrence_value ? "on" : "",
            recurrence_value: String(task.recurrence_value ?? 1),
            recurrence_unit: task.recurrence_unit ?? "month",
            reminders_enabled: task.reminders_enabled ? "on" : "",
          }}
          submitLabel="Save changes"
          cancelHref={`/maintenance/${id}`}
        />
      </div>
    </>
  );
}
