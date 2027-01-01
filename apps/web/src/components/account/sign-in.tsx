"use client";

import Link from "next/link";

import { Eye, EyeOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  announceChange,
  ApiFailure,
  authRequest,
  csrfToken,
} from "@/lib/auth-client";
import { challenge, completed, login } from "@/lib/contracts";
import { RecoveryCodes } from "./codes";
import styles from "./account.module.scss";

type Pending = z.infer<typeof challenge> & { csrf: string; deadline: number };

function Enrollment({ secret }: { secret: string }) {
  const uri =
    "otpauth://totp/OpenMed:Administrator?issuer=OpenMed&secret=" + secret;
  return (
    <>
      <p>Scan this code in your authenticator. Keep the setup key private.</p>
      <QRCodeSVG
        value={uri}
        size={160}
        marginSize={3}
        title="Authenticator enrollment"
      />
      <details>
        <summary>Enter a setup key manually</summary>
        <code>{secret}</code>
      </details>
    </>
  );
}

function PasswordField() {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor="password">Password</label>
      <div className={styles.password}>
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          required
        />
        <Button
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </Button>
      </div>
    </div>
  );
}

export function SignIn({ enabled }: { enabled: boolean }) {
  const path = usePathname();
  const [pending, setPending] = useState<Pending>();
  const [recovery, setRecovery] = useState(false);
  const [codes, setCodes] = useState<string[]>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    queueMicrotask(() => setReady(true));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attempts = useRef(0);
  const locked = useRef(false);
  const isLogin = path === "/admin/login";
  const isMfa = path === "/admin/mfa" || path === "/admin/mfa/enroll";

  useEffect(() => {
    if (!pending && !codes) return;
    const leave = () =>
      location.replace(codes ? "/admin/dashboard" : "/admin/login?expired=1");
    const timeout = setTimeout(
      leave,
      codes ? 180000 : Math.max(0, (pending?.deadline ?? 0) - Date.now()),
    );
    window.addEventListener("popstate", leave);
    window.addEventListener("pageshow", leave);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("popstate", leave);
      window.removeEventListener("pageshow", leave);
    };
  }, [pending, codes]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || locked.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      if (isLogin) {
        const input = login.safeParse(Object.fromEntries(fields));
        if (!input.success) {
          setError("Enter a valid email and a password of 15–128 characters.");
          return;
        }
        const csrf = await csrfToken();
        const next = await authRequest("login", challenge, input.data, csrf);
        form.reset();
        setPending({ ...next, csrf, deadline: Date.now() + 180000 });
        history.replaceState(
          null,
          "",
          next.secret ? "/admin/mfa/enroll" : "/admin/mfa",
        );
      } else if (pending && Date.now() < pending.deadline) {
        const { id, proof, csrf, secret } = pending;
        const method = secret
          ? "mfa/enroll"
          : recovery
            ? "mfa/recovery"
            : "mfa/totp";
        attempts.current++;
        const result = await authRequest(
          method,
          completed,
          { id, proof, code: fields.get("code") },
          csrf,
        );
        form.reset();
        setPending(undefined);
        announceChange();
        if (result.recoveryCodes) setCodes(result.recoveryCodes);
        else location.replace("/admin/dashboard");
      }
    } catch (failure) {
      const status = failure instanceof ApiFailure ? failure.status : 0;
      if (status === 403 || attempts.current >= 5) {
        location.replace("/admin/login?expired=1");
        return;
      }
      if (status === 429)
        setError("Too many attempts. Please wait before trying again.");
      else if (status === 401)
        setError("Sign-in failed. Check your details and try again.");
      else setError("Sign-in is temporarily unavailable.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  if (!isLogin && !isMfa) return null;
  if (codes)
    return (
      <RecoveryCodes
        codes={codes}
        finish={() => location.replace("/admin/dashboard")}
      />
    );
  if (isMfa && !pending)
    return (
      <>
        <p>Start a new sign-in to continue.</p>
        <Link
          href="/admin/login"
          prefetch={false}
          onNavigate={(event) => {
            event.preventDefault();
            window.location.assign("/admin/login");
          }}
        >
          Return to sign in
        </Link>
      </>
    );
  return (
    <form method="post" onSubmit={submit} aria-busy={busy}>
      {isLogin ? (
        <>
          <h1>Sign in</h1>
          <p>Access your administration workspace.</p>
          {!enabled && (
            <p role="status">Administrator sign-in is currently unavailable.</p>
          )}
          <ExpirationMessage />
          <label>
            Email address
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <PasswordField />
        </>
      ) : (
        <>
          <h1>
            {pending?.secret
              ? "Set up your authenticator"
              : "Verify your identity"}
          </h1>
          {pending?.secret && <Enrollment secret={pending.secret} />}
          <label>
            {recovery ? "Recovery code" : "Six-digit code"}
            <input
              key={String(recovery)}
              name="code"
              autoComplete="one-time-code"
              required
              inputMode={recovery ? "text" : "numeric"}
              pattern={recovery ? "[0-5]-[a-f0-9]{40}" : "[0-9]{6}"}
            />
          </label>
          {!pending?.secret && (
            <Button disabled={busy} onClick={() => setRecovery(!recovery)}>
              {recovery ? "Use authenticator" : "Use recovery code"}
            </Button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Button
        className={styles.primary}
        type="submit"
        disabled={!ready || !enabled || busy}
      >
        {busy ? "Checking…" : isLogin ? "Sign in" : "Verify"}
      </Button>
      {isLogin ? (
        <Link
          href="/admin/forgot-password"
          prefetch={false}
          onNavigate={(event) => {
            event.preventDefault();
            window.location.assign("/admin/forgot-password");
          }}
        >
          Password reset unavailable
        </Link>
      ) : (
        <Link
          href="/admin/login"
          prefetch={false}
          onNavigate={(event) => {
            event.preventDefault();
            window.location.assign("/admin/login");
          }}
        >
          Return to sign in
        </Link>
      )}
    </form>
  );
}

function ExpirationMessage() {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("expired")) queueMicrotask(() => setExpired(true));
  }, []);
  return expired ? (
    <p role="alert">Your session or security check expired. Sign in again.</p>
  ) : null;
}
