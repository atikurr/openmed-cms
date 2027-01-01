"use client";

import { useEffect, useState } from "react";
import { z } from "zod";

import { contentRequest, ApiFailure } from "@/lib/auth-client";
import { documentSchema } from "../pages/contract";
import { Button } from "../ui/button";

const schema = z.object({
  title: z.string(),
  slug: z.string(),
  summary: z.string(),
  sortOrder: z.number(),
  body: documentSchema,
  details: z.record(z.string(), z.unknown()),
  relatedServiceIds: z.array(z.string()),
  status: z.string(),
  version: z.number(),
  contentVersion: z.number().nullable(),
  approvedVersion: z.number().nullable(),
});

export function Review({
  kind,
  id,
  canApprove,
}: {
  kind: string;
  id: string;
  canApprove: boolean;
}) {
  const [record, setRecord] = useState<z.infer<typeof schema> | null>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = "catalog/" + kind + "/" + id;

  useEffect(() => {
    let active = true;

    contentRequest(path + "/review")
      .then((response) => {
        if (active) setRecord(schema.parse(response.data));
      })
      .catch(() => {
        if (active) setRecord(null);
      });

    return () => {
      active = false;
    };
  }, [path]);

  if (record === null) {
    return (
      <p role="alert">
        Review unavailable. You need an administrator account with a recent MFA
        sign-in.
      </p>
    );
  }

  if (!record) return <p role="status">Loading draft...</p>;

  const approved =
    record.contentVersion !== null &&
    record.approvedVersion === record.contentVersion;

  async function approve() {
    if (!record || busy) return;
    setBusy(true);
    setError("");

    try {
      await contentRequest(path + "/approve", "POST", {
        expectedVersion: record.version,
        expectedContentVersion: record.contentVersion,
      });
      const response = await contentRequest(path + "/review");
      setRecord(schema.parse(response.data));
    } catch (reason) {
      const status = reason instanceof ApiFailure ? reason.status : 0;
      setError(
        status === 403
          ? "Access denied. The creator or last editor cannot approve. Sign in again if your MFA check is old."
          : status === 409
            ? "This draft changed. Reload the page and review it again."
            : "Approval failed. Reload the page and try again.",
      );
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <article className="grid min-w-0 gap-4">
      <h2>{record.title}</h2>
      <p>{record.summary}</p>

      {record.body.content.map((paragraph, index) => (
        <p key={index}>{paragraph.content.map((run) => run.text).join("")}</p>
      ))}

      <h3>Other fields</h3>
      <pre className="overflow-x-auto whitespace-pre-wrap">
        {JSON.stringify(
          {
            slug: record.slug,
            sortOrder: record.sortOrder,
            relatedServiceIds: record.relatedServiceIds,
            ...record.details,
          },
          null,
          2,
        )}
      </pre>

      {error && <p role="alert">{error}</p>}
      <p role="status">{approved ? "Approved" : "Waiting for approval"}</p>

      {canApprove && !approved && (
        <div className="flex gap-3">
          {confirming ? (
            <>
              <Button type="button" disabled={busy} onClick={() => void approve()}>
                Confirm approval
              </Button>
              <Button type="button" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => setConfirming(true)}>
              Approve
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
