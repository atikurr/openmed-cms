"use client";

import { AlertDialog } from "radix-ui";
import { useEffect, useState } from "react";
import { z } from "zod";

import { DataTable } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import {
  announceChange,
  ApiFailure,
  authRequest,
  csrfToken,
  signedOut,
} from "@/lib/auth-client";
import { codes, sessionPath, sessions, type SessionRow } from "@/lib/contracts";

import { RecoveryCodes } from "./codes";
import styles from "./account.module.scss";

const category = (row: SessionRow) => (row.current ? "Current" : "Other");
type Action =
  "Log out" | "Log out everywhere" | "Regenerate codes" | SessionRow;

export function Security({ recent }: { recent: boolean }) {
  const [rows, setRows] = useState<SessionRow[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [action, setAction] = useState<Action>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [replacement, setReplacement] = useState<string[]>();
  useEffect(() => {
    let live = true;
    authRequest("sessions", sessions)
      .then((result) => {
        if (!live) return;
        setRows(result);
        setStatus("ready");
      })
      .catch((failure) => {
        if (!live) return;
        if (failure instanceof ApiFailure && failure.status === 401)
          signedOut();
        else setStatus("error");
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!replacement) return;
    const timer = setTimeout(signedOut, 180000);
    return () => clearTimeout(timer);
  }, [replacement]);

  async function confirm(data: FormData) {
    if (!action || busy) return;
    setBusy(true);
    setError("");
    try {
      const csrf = await csrfToken();
      if (action === "Regenerate codes") {
        const result = await authRequest(
          "mfa/regenerate",
          z.strictObject({ recoveryCodes: codes }),
          { code: data.get("code") },
          csrf,
        );
        setReplacement(result.recoveryCodes);
        announceChange();
      } else if (typeof action === "string") {
        await authRequest(
          action === "Log out" ? "logout" : "logout-all",
          z.null(),
          {},
          csrf,
        );
        signedOut();
      } else {
        await authRequest(sessionPath(action.id), z.null(), undefined, csrf);
        if (action.current) signedOut();
        else setRows(await authRequest("sessions", sessions));
      }
      setAction(undefined);
    } catch (failure) {
      const status = failure instanceof ApiFailure ? failure.status : 0;
      if (status === 401 && action !== "Regenerate codes") signedOut();
      else
        setError(
          status === 403
            ? "Security check expired. Sign in again."
            : "Could not confirm this action. Check your session.",
        );
    } finally {
      setBusy(false);
    }
  }

  if (replacement)
    return <RecoveryCodes codes={replacement} finish={signedOut} />;
  const title = typeof action === "string" ? action : "Revoke session";
  return (
    <section className={styles.section}>
      <h1>Account security</h1>
      <p>Multi-factor authentication enabled</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setAction("Log out")}>Log out</Button>
        <Button onClick={() => setAction("Log out everywhere")}>
          Log out everywhere
        </Button>
        <Button
          disabled={!recent}
          onClick={() => setAction("Regenerate codes")}
        >
          Regenerate codes
        </Button>
      </div>
      <p>
        Regeneration requires recent authenticator sign-in and a fresh code. It
        signs out every session.
      </p>
      <h2>Active sessions</h2>
      <DataTable
        caption="Active sessions"
        status={status}
        rows={rows}
        id={(row) => row.id}
        filter={{ options: ["Current", "Other"], category }}
        columns={[
          { key: "session", label: "Session", value: category },
          {
            key: "activity",
            label: "Last active (UTC)",
            value: (row) => row.lastActivityAt,
            render: (row) => row.lastActivityAt.slice(0, 16).replace("T", " "),
          },
          {
            key: "action",
            label: "Action",
            render: (row) => (
              <Button onClick={() => setAction(row)}>Revoke</Button>
            ),
          },
        ]}
      />
      <AlertDialog.Root
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setAction(undefined);
            setError("");
          }
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <AlertDialog.Content className={styles.dialog}>
            <AlertDialog.Title>{title}</AlertDialog.Title>
            <AlertDialog.Description>
              {action === "Regenerate codes"
                ? "Old codes will stop working and all sessions will end."
                : "This ends access for the selected session or sessions."}
            </AlertDialog.Description>
            <form
              method="post"
              onSubmit={(event) => {
                event.preventDefault();
                void confirm(new FormData(event.currentTarget));
              }}
            >
              {action === "Regenerate codes" && (
                <label>
                  Fresh authenticator code
                  <input
                    required
                    name="code"
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                  />
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <Button type="submit" disabled={busy} className={styles.primary}>
                Confirm
              </Button>
              <AlertDialog.Cancel asChild>
                <Button disabled={busy}>Cancel</Button>
              </AlertDialog.Cancel>
            </form>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
