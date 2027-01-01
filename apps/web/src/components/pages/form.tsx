"use client";

import Link from "next/link";

import { AlertDialog } from "radix-ui";
import { useEffect, useState } from "react";
import { ApiFailure, pageRequest } from "@/lib/auth-client";
import styles from "../account/account.module.scss";
import { Button } from "../ui/button";
import {
  collection,
  documentSchema,
  saved,
  templates,
  type Access,
  type PageDetail,
  type PageRow,
} from "./contract";
import { Editor } from "./editor";

type Operation = "publish" | "unpublish" | "save";

export function Confirmation({
  action,
  confirm,
  disabled,
}: {
  action: "publish" | "unpublish";
  confirm: () => void;
  disabled: boolean;
}) {
  const label = action === "publish" ? "Publish" : "Unpublish";
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button disabled={disabled}>{label}</Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <AlertDialog.Content className={styles.dialog}>
          <AlertDialog.Title>{label} page?</AlertDialog.Title>
          <AlertDialog.Description>
            {action === "publish"
              ? "Make the saved draft available through the published content API."
              : "Remove this page from the published content API."}
          </AlertDialog.Description>
          <AlertDialog.Cancel asChild>
            <Button>Cancel</Button>
          </AlertDialog.Cancel>
          <AlertDialog.Action asChild>
            <Button className={styles.primary} onClick={confirm}>
              Confirm {action}
            </Button>
          </AlertDialog.Action>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

function feedback(error: unknown) {
  if (error instanceof ApiFailure) {
    if (error.status === 409)
      return "Conflict. Check the path and parent or reload the latest version before editing.";
    if (error.status === 403) return "Access denied. Refresh your session.";
    if (error.status === 422)
      return "Check the title, reserved paths, slug and content limits.";
  }
  return "Could not confirm this change. Reload to check the current version.";
}

export function PageForm({
  initial,
  access,
}: {
  initial?: PageDetail;
  access: Access;
}) {
  const [record, setRecord] = useState<PageRow | undefined>(initial);
  const [parents, setParents] = useState<PageRow[]>([]);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [parentId, setParent] = useState(initial?.parentId ?? "");
  const [template, setTemplate] = useState(initial?.template ?? "standard");
  const [content, setContent] = useState<unknown>(initial?.content);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const parent = parents.find((row) => row.id === parentId);
  const prefix =
    parent?.canonicalPath ??
    (parentId
      ? initial?.canonicalPath.slice(0, initial.canonicalPath.lastIndexOf("/"))
      : "");
  const canonicalPath =
    template === "home"
      ? "/"
      : (prefix === "/" ? "" : prefix) + "/" + slug.trim().toLowerCase();
  useEffect(() => {
    let active = true;
    pageRequest("?limit=50&sort=title&order=asc")
      .then((result) => {
        const rows = collection.parse(result).data;
        if (active)
          setParents(
            rows.filter(
              (row) =>
                row.id !== initial?.id &&
                ["draft", "published"].includes(row.status),
            ),
          );
      })
      .catch(() => {
        if (active) setNotice("Parent choices unavailable.");
      });
    return () => {
      active = false;
    };
  }, [initial]);
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function changed() {
    setDirty(true);
    setNotice("");
    setError("");
  }
  async function submit(action: Operation) {
    if (busy) return;
    const parsed = documentSchema.safeParse(content);
    if (!parsed.success) {
      setError(
        "Enter content without empty paragraphs. Use up to 60 paragraphs and 2,000 characters per text run.",
      );
      return;
    }
    const target = record ? "/" + record.id : "";
    const version = { expectedVersion: record?.version };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result =
        action === "save"
          ? await pageRequest(target, record ? "PATCH" : "POST", {
              title,
              slug,
              canonicalPath,
              parentId: parentId || null,
              template,
              content: parsed.data,
              ...version,
            })
          : await pageRequest(target + "/" + action, "POST", version);
      const row = saved.parse(result).data;
      setDirty(false);
      setRecord(row);
      setTitle(row.title);
      setSlug(row.slug);
      setNotice(
        action === "save"
          ? "Draft saved"
          : action === "publish"
            ? "Page published"
            : "Page unpublished",
      );
      if (!record) window.location.replace("/admin/pages/" + row.id + "/edit");
    } catch (error) {
      setError(feedback(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link
        href="/admin/pages"
        prefetch={false}
        onNavigate={(event) => {
          event.preventDefault();
          window.location.assign("/admin/pages");
        }}
      >
        Pages
      </Link>
      <h1>{record ? "Edit page" : "Create page"}</h1>
      <p role="status">{dirty ? "Unsaved changes" : notice}</p>
      <form
        className="grid min-w-0 gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit("save");
        }}
      >
        <fieldset
          disabled={busy}
          onChange={changed}
          className="grid min-w-0 gap-4 sm:grid-cols-2"
        >
          <label>
            Page title
            <input
              required
              maxLength={160}
              pattern=".*\S.*"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label>
            Slug
            <input
              required
              pattern="[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*"
              title="Words separated by hyphens"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
            />
          </label>
          <label>
            Template
            <select
              value={template}
              onChange={(event) => {
                const next = templates.find(
                  (value) => value === event.target.value,
                );
                if (next) setTemplate(next);
                if (next === "home") setParent("");
              }}
            >
              {templates.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Parent page
            <select
              disabled={template === "home"}
              value={parentId}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">Top level</option>
              {parentId && !parent && (
                <option value={parentId}>Current parent</option>
              )}
              {parents.map((row) => (
                <option value={row.id} key={row.id}>
                  {row.canonicalPath}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <p>Canonical path: {canonicalPath}</p>
        <Editor
          initial={initial?.content}
          disabled={busy}
          onChange={(value) => {
            setContent(value);
            changed();
          }}
        />
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy} className={styles.primary}>
            Save draft
          </Button>
          {record && (
            <>
              <span>
                Version {record.version} · {record.status}
              </span>
              {!dirty && (
                <a href={"/admin/pages/" + record.id + "/preview"}>
                  Preview draft
                </a>
              )}
              {access.publish && (
                <Confirmation
                  action="publish"
                  disabled={dirty || busy}
                  confirm={() => void submit("publish")}
                />
              )}
              {access.publish && record.status === "published" && (
                <Confirmation
                  action="unpublish"
                  disabled={dirty || busy}
                  confirm={() => void submit("unpublish")}
                />
              )}
            </>
          )}
        </div>
      </form>
    </>
  );
}
