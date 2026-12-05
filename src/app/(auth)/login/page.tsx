import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { safeNextPath } from "@/lib/auth/validation";

export const metadata: Metadata = { title: "Log in" };

const NOTICES: Record<string, string> = {
  "signed-out": "You have been signed out.",
};
const ERRORS: Record<string, string> = {
  link: "That link is invalid or has expired. Please try again.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  // The form shows at once; messages from the URL (?notice=, ?error=) stream in.
  return (
    <Suspense fallback={<LoginForm next="/dashboard" />}>
      <LoginWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    <LoginForm
      next={safeNextPath(one(sp.next))}
      notice={NOTICES[one(sp.notice) ?? ""]}
      linkError={ERRORS[one(sp.error) ?? ""]}
    />
  );
}
