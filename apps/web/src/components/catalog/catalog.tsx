"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";

import { row, workflowResult, type Item } from "./contract";
import { Fields, attributes } from "./fields";
import { contentRequest, ApiFailure } from "@/lib/auth-client";
import { DataTable } from "../admin/data-table";
import { useSummary } from "../admin/summary";
import type { TableQuery } from "../admin/table-state";
import { Button } from "../ui/button";
import { Editor } from "../pages/editor";
import { Confirmation } from "../pages/form";
import { documentSchema } from "../pages/contract";
import { Review } from "./review";

import styles from "../account/account.module.scss";

const names: Record<string, string> = {
  services: "Services",
  technologies: "Technologies",
  "market-access": "Market Access",
  packages: "Packages",
  posts: "Blog",
  "case-studies": "Case Studies",
  "training-programs": "Academy",
};

type Props = {
  kind: string;
  id?: string;
  preview: boolean;
  edit: boolean;
  publish: boolean;
};

function base(kind: string) {
  const paths: Record<string, string> = {
    packages: "market-access/packages",
    posts: "blog",
    "training-programs": "academy",
  };

  return "/admin/" + (paths[kind] ?? kind);
}

export function Catalog(props: Props) {
  const { kind, id } = props;
  const summary = useSummary();
  const reviewing = useSyncExternalStore(
    () => () => {},
    () => location.search === "?review=1",
    () => false,
  );

  return (
    <section className={styles.section}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1>{names[kind]}</h1>

        {id ? (
          <a href={base(kind)}>Back to list</a>
        ) : (
          props.edit && <a href={base(kind) + "/new"}>Create draft</a>
        )}
      </header>

      {["market-access", "packages"].includes(kind) && (
        <nav className="flex gap-5">
          <Link prefetch={false} href="/admin/market-access">
            Programs
          </Link>

          <Link prefetch={false} href="/admin/market-access/packages">
            Packages {summary?.metrics.packages}
          </Link>
        </nav>
      )}

      {!id ? (
        <List {...props} />
      ) : props.preview && reviewing ? (
        <Review kind={kind} id={id} canApprove={props.publish} />
      ) : (
        <RecordView {...props} />
      )}
    </section>
  );
}

function List({ kind, edit }: Props) {
  const [query, change] = useState<TableQuery>({
    page: 0,
    size: 10,
    sort: "title",
    descending: false,
    search: "",
    filter: "",
  });

  const [result, setResult] = useState<{
    rows: Item[];
    total: number;
  } | null>();

  useEffect(() => {
    let active = true;

    async function load() {
      const params = new URLSearchParams({
        page: String(query.page + 1),
        limit: String(query.size),
        sort: query.sort,
        order: query.descending ? "desc" : "asc",
      });

      if (query.filter) {
        params.set("status", query.filter);
      }

      if (query.search.trim()) {
        params.set("search", query.search.trim());
      }

      try {
        const response = await contentRequest("catalog/" + kind + "?" + params);

        const rows = row.array().parse(response.data);

        if (active) {
          setResult({
            rows,
            total: response.pagination?.total ?? rows.length,
          });
        }
      } catch {
        if (active) setResult(null);
      }
    }

    const timer = setTimeout(load, 250);

    window.addEventListener("focus", load);
    window.addEventListener("content-change", load);

    return () => {
      active = false;

      clearTimeout(timer);

      window.removeEventListener("focus", load);
      window.removeEventListener("content-change", load);
    };
  }, [kind, query]);

  return (
    <>
      {result === null ? (
        <p role="alert">Could not load records. Check your search.</p>
      ) : (
        !result && <p role="status">Loading records...</p>
      )}

      <DataTable<Item>
        caption={names[kind]}
        status="ready"
        rows={result?.rows ?? []}
        id={(item) => item.id}
        remote={{
          query,
          total: result?.total ?? 0,
          ready: Boolean(result),
          onChange: (next) => {
            setResult(undefined);
            change(next);
          },
        }}
        filter={{
          options: ["draft", "published"],
          category: (item) => item.status,
        }}
        columns={[
          {
            key: "title",
            label: "Title",
            value: (item) => item.title,
          },
          {
            key: "status",
            label: "Status",
            render: (item) => item.status,
          },
          {
            key: "actions",
            label: "Actions",
            render: (item) => (
              <div className="flex gap-3">
                <a href={base(kind) + "/" + item.id + "/preview"}>Preview</a>

                {edit && item.version !== null && (
                  <a href={base(kind) + "/" + item.id + "/edit"}>Edit</a>
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

function RecordView(props: Props) {
  const { kind, id, preview } = props;
  const [record, setRecord] = useState<Item | null>();

  useEffect(() => {
    if (id === "new") return;

    let active = true;

    contentRequest("catalog/" + kind + "/" + id)
      .then((response) => {
        if (active) setRecord(row.parse(response.data));
      })
      .catch(() => {
        if (active) setRecord(null);
      });

    return () => {
      active = false;
    };
  }, [kind, id]);

  if (record === null) {
    return <p role="alert">Record unavailable</p>;
  }

  if (!record && id !== "new") {
    return <p role="status">Loading content...</p>;
  }

  if (!preview && record?.version === null) {
    return (
      <p role="alert">
        This content is read-only. You are not assigned to edit it.
      </p>
    );
  }

  if (
    !preview &&
    record?.details.modules?.some((label) => !/^([A-D]) - /.test(label))
  ) {
    return <p role="alert">Review legacy program labels before editing.</p>;
  }

  if (preview && record) {
    return (
      <article className="grid gap-4">
        <p>
          {record.version === null
            ? "Published content preview"
            : "Private draft preview"}
        </p>

        <h2>{record.title}</h2>

        <p>{record.summary}</p>

        <p>
          {record.details.application ??
            record.details.category?.replaceAll("_", " ") ??
            record.details.tier}
        </p>

        {kind === "posts" && Boolean(record.details.tags?.length) && (
          <div className="flex flex-wrap gap-2">
            {record.details.tags?.map((tag) => (
              <span key={tag} className="rounded border px-3 py-1 text-sm">
                {tag}
              </span>
            ))}
          </div>
        )}

        {kind === "case-studies" && (
          <>
            <section className="grid gap-2">
              <h3>Challenge</h3>
              <p className="whitespace-pre-wrap">{record.details.challenge}</p>
            </section>

            <section className="grid gap-2">
              <h3>Outcome</h3>
              <p className="whitespace-pre-wrap">{record.details.outcome}</p>
            </section>
          </>
        )}

        {kind === "training-programs" && (
          <section className="grid gap-2">
            <h3>Training information</h3>

            <p>Target audience: {record.details.audience}</p>

            {record.details.durationMinutes !== undefined && (
              <p>Duration: {record.details.durationMinutes} minutes</p>
            )}
          </section>
        )}

        {record.body.content.map((paragraph, index) => (
          <p key={index}>
            {paragraph.content.map((run, i) => (
              <span
                key={i}
                className={run.marks
                  ?.map(
                    (mark) =>
                      ({
                        bold: "font-bold",
                        italic: "italic",
                        strike: "line-through",
                      })[mark.type],
                  )
                  .join(" ")}
              >
                {run.text}
              </span>
            ))}
          </p>
        ))}

        {(record.details.modules ?? record.details.features)?.map((value) => (
          <p key={value}>{value}</p>
        ))}

        {record.details.included?.map(({ key }) => (
          <p key={key}>Module {key}</p>
        ))}

        {kind === "packages" && (
          <p>
            {record.details.price
              ? record.details.price.minorUnits +
                " minor units (" +
                record.details.price.currency +
                ")"
              : "Contact us for pricing"}
          </p>
        )}
      </article>
    );
  }

  return <Form {...props} initial={record} />;
}

function Form({
  initial,
  kind,
  publish,
}: Props & {
  initial?: Item;
}) {
  const [record, setRecord] = useState(initial);
  const [body, setBody] = useState<unknown>(initial?.body);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");

  async function save(action: string, form?: FormData) {
    if (busy || record?.version === null) return;

    setBusy(true);
    setError("");

    try {
      if (
        form &&
        ((kind === "technologies" && !form.has("application")) ||
          (kind === "packages" && !form.has("included")))
      ) {
        throw new Error("Options unavailable");
      }

      const path = "catalog/" + kind + (record ? "/" + record.id : "");

      const version = record ? { expectedVersion: record.version } : {};

      const data = form
        ? {
            ...version,
            title: form.get("title"),
            slug: form.get("slug"),
            summary: form.get("summary"),
            sortOrder: Number(form.get("sortOrder")),
            body: documentSchema.parse(body),
            relatedServiceIds:
              kind === "technologies"
                ? form.getAll("services")
                : (record?.relatedServiceIds ?? []),
            details: attributes(kind, form),
          }
        : version;

      const result = await contentRequest(
        form ? path : path + "/" + action,
        form && record ? "PATCH" : "POST",
        data,
      );

      if (form) {
        const item = row.parse(result.data);

        setRecord(item);
        setDirty(false);

        if (!record) {
          location.replace(base(kind) + "/" + item.id + "/edit");
        }
      } else {
        const workflow = workflowResult.parse(result.data);

        if (!record || workflow.id !== record.id) {
          throw new Error("Unexpected workflow response");
        }

        setRecord({
          ...record,
          status: workflow.status,
          version: workflow.version,
        });

        setDirty(false);
      }
    } catch (reason) {
      if (reason instanceof ApiFailure) {
        if (reason.status === 409) {
          setError(
            "Conflict. Check references, approval and the latest version.",
          );
        } else if (reason.status === 403) {
          setError(
            "Access denied. Check assignment, approval and recent MFA verification.",
          );
        } else {
          setError("Request failed. Check the fields and try again.");
        }
      } else {
        setError("Check the fields, content and selections.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        void save("save", new FormData(event.currentTarget));
      }}
    >
      <fieldset
        disabled={busy}
        className="grid min-w-0 gap-4 sm:grid-cols-2"
        onChange={() => setDirty(true)}
      >
        <label>
          Title
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={initial?.title}
          />
        </label>

        <label>
          Slug
          <input
            name="slug"
            required
            readOnly={record?.status === "published"}
            defaultValue={initial?.slug}
          />
        </label>

        <label>
          Description
          <input
            name="summary"
            required
            maxLength={700}
            defaultValue={initial?.summary}
          />
        </label>

        <label>
          Display order
          <input
            name="sortOrder"
            type="number"
            required
            min={0}
            defaultValue={initial?.sortOrder ?? 0}
          />
        </label>

        <Fields kind={kind} initial={initial} />
      </fieldset>

      <Editor
        disabled={busy}
        initial={initial?.body}
        onChange={(value) => {
          setBody(value);
          setDirty(true);
        }}
      />

      {error && <p role="alert">{error}</p>}

      <p role="status">{dirty ? "Unsaved changes" : record?.status}</p>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy} className={styles.primary}>
          {busy ? "Saving..." : "Save draft"}
        </Button>

        {record && (
          <>
            <a href={base(kind) + "/" + record.id + "/preview"}>Preview</a>

            <a href={base(kind) + "/" + record.id + "/preview?review=1"}>
              Review link for a second admin
            </a>

            {publish && (
              <Confirmation
                action="publish"
                disabled={busy || dirty}
                confirm={() => void save("publish")}
              />
            )}

            {publish && record.status === "published" && (
              <Confirmation
                action="unpublish"
                disabled={busy || dirty}
                confirm={() => void save("unpublish")}
              />
            )}
          </>
        )}
      </div>
    </form>
  );
}
