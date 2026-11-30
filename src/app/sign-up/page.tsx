import Link from "next/link";
import { signUp } from "@/app/auth/actions";
import { AuthForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const safe = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : undefined;
  const fromRequest = safe?.startsWith("/request/new") ?? false;
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col justify-center px-6">
      <h1 className="mb-1 text-2xl font-semibold text-neutral-900">Need something done?</h1>
      <p className="mb-6 text-sm text-neutral-500">
        {fromRequest
          ? "Your request is saved. Create an account and we'll post it right after."
          : "Create an account and get it done with a Doer near you. You can apply to become a Doer any time after."}
      </p>
      <AuthForm mode="sign-up" action={signUp} next={safe} />
      <p className="mt-6 text-center text-sm text-neutral-500">
        Already have an account?{" "}
        <Link href={safe ? `/sign-in?next=${encodeURIComponent(safe)}` : "/sign-in"} className="font-medium text-neutral-900 underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
