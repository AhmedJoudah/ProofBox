import type { Metadata } from "next";
import Link from "next/link";
import { listProductOptions } from "@/lib/maintenance-queries";
import { todayISO } from "@/lib/warranty";
import { TaskForm } from "@/components/maintenance/task-form";
import { getAccount } from "@/lib/account";
import { PageHeader, primaryLink } from "@/components/page-header";
import { createTask } from "../actions";

export const metadata: Metadata = { title: "Add maintenance task" };

export default async function NewTaskPage({ searchParams }: PageProps<"/maintenance/new">) {
  const sp = await searchParams;
  const products = await listProductOptions();
  const pre = typeof sp.product === "string" && products.some((p) => p.value === sp.product) ? sp.product : "";
  const back = pre ? { href: `/products/${pre}`, label: "Product" } : { href: "/maintenance", label: "Maintenance" };

  return (
    <>
      <PageHeader title="Add maintenance task" back={back} />
      {products.length === 0 ? (
        <div className="max-w-xl rounded-2xl border border-dashed border-line bg-white p-8 text-center">
          <p className="text-sm text-muted-foreground">A maintenance task belongs to a product. Add a product first.</p>
          <Link href="/products/new" className={`${primaryLink} mt-4`}>Add product</Link>
        </div>
      ) : (
        <div className="max-w-3xl">
          <TaskForm
            isPlus={(await getAccount()).isPlus}
            action={createTask}
            products={products}
            initial={{ product_id: pre, due_date: todayISO(), reminders_enabled: "on", recurrence_value: "1", recurrence_unit: "month" }}
            submitLabel="Save task"
            cancelHref={back.href}
          />
        </div>
      )}
    </>
  );
}
