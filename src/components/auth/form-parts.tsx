"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function FormAlert({
  kind,
  children,
}: {
  kind: "error" | "success" | "info";
  children: React.ReactNode;
}) {
  const styles = {
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-brand-soft/50 bg-brand-light text-navy",
  }[kind];
  const Icon = kind === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2 rounded-lg border p-3 text-sm", styles)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function Field({
  id,
  label,
  hint,
  ...input
}: { id: string; label: string; hint?: string } & React.ComponentProps<"input">) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </Label>
      <Input id={id} name={id} className="h-10 bg-white text-[15px]" {...input} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const controlClass =
  "w-full rounded-lg border border-input bg-white px-2.5 text-[15px] text-ink outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted-foreground";

export function SelectField({
  id,
  label,
  options,
  hint,
  ...select
}: {
  id: string;
  label: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
} & React.ComponentProps<"select">) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </Label>
      <select id={id} name={id} className={cn(controlClass, "h-10")} {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextareaField({
  id,
  label,
  hint,
  ...textarea
}: { id: string; label: string; hint?: string } & React.ComponentProps<"textarea">) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </Label>
      <textarea id={id} name={id} rows={3} className={cn(controlClass, "py-2")} {...textarea} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SubmitButton({
  pending,
  children,
  pendingText,
  disabled,
  className,
}: {
  pending: boolean;
  children: React.ReactNode;
  pendingText: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="submit"
      disabled={pending || disabled}
      className={cn("h-10 w-full text-[15px] font-semibold hover:bg-brand-deep", className)}
    >
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
