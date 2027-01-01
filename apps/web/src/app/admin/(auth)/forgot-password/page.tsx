import Link from "next/link";

export default function PasswordHelp() {
  return (
    <>
      <h1>Forgot password</h1>
      <p>
        Password reset is unavailable until secure email delivery is configured.
      </p>
      <Link href="/admin/login" prefetch={false}>
        Return to sign in
      </Link>
    </>
  );
}
