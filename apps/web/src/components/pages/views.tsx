"use client";

import Link from "next/link";

import { useEffect, useState } from "react";
import { ApiFailure, pageRequest } from "@/lib/auth-client";
import { DataTable } from "../admin/data-table";
import type { TableQuery } from "../admin/table-state";
import {
  collection,
  detail,
  templates,
  type Access,
  type PageDetail,
  type PageRow,
} from "./contract";
import { PageForm } from "./form";

export function PageList({ access }: { access: Access }) {
  const [query, change] = useState<TableQuery>({
    search: "",
    filter: "",
    sort: "updatedAt",
    descending: true,
    page: 0,
    size: 10,
  });
  const [template, setTemplate] = useState("");
  const [rows, setRows] = useState<PageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("Loading pages");
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(query.page + 1),
      limit: String(query.size),
      sort: query.sort,
      order: query.descending ? "desc" : "asc",
    });
    if (query.filter) params.set("status", query.filter);
    if (template) params.set("template", template);
    if (query.search.trim()) params.set("search", query.search.trim());
    const timer = setTimeout(async () => {
      try {
        const result = collection.parse(await pageRequest("?" + params));
        if (!active) return;
        setRows(result.data);
        setTotal(result.pagination.total);
        setStatus("");
      } catch (error) {
        if (!active) return;
        setRows([]);
        setTotal(0);
        setStatus(
          error instanceof ApiFailure && error.status === 403
            ? "Access denied"
            : "Could not load pages. Check the search and try again.",
        );
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, template]);
  function update(next: TableQuery) {
    setStatus("Loading pages");
    setRows([]);
    change(next);
  }
  const loading = status === "Loading pages";
  return (
    <section aria-labelledby="pages-heading" className="grid min-w-0 gap-4">
      <header className="flex flex-wrap justify-between gap-3">
        <h1 id="pages-heading">Pages</h1>
        {access.edit && (
          <Link href="/admin/pages/new" prefetch={false}>
            Create page
          </Link>
        )}
      </header>
      <label>
        Template
        <select
          value={template}
          onChange={(event) => {
            setTemplate(event.target.value);
            update({ ...query, page: 0 });
          }}
        >
          <option value="">All templates</option>
          {templates.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      {loading ? (
        <p role="status" aria-label="Page list loading">
          {status}
        </p>
      ) : (
        status && <p role="alert">{status}</p>
      )}
      <DataTable<PageRow>
        caption="Site pages"
        rows={rows}
        status="ready"
        id={(row) => row.id}
        remote={{ query, total, onChange: update, ready: !status }}
        filter={{
          options: ["draft", "published", "in_review", "scheduled"],
          category: (row) => row.status,
        }}
        columns={[
          { key: "title", label: "Title", value: (row) => row.title },
          { key: "path", label: "Path", render: (row) => row.canonicalPath },
          { key: "status", label: "Status", render: (row) => row.status },
          {
            key: "updatedAt",
            label: "Updated",
            value: (row) => new Date(row.updatedAt).toLocaleDateString(),
          },
          {
            key: "actions",
            label: "Actions",
            render: (row) =>
              ["draft", "published"].includes(row.status) ? (
                <div className="flex gap-3">
                  <a href={"/admin/pages/" + row.id + "/preview"}>Preview</a>
                  {access.edit && (
                    <a href={"/admin/pages/" + row.id + "/edit"}>Edit</a>
                  )}
                </div>
              ) : (
                "Unavailable"
              ),
          },
        ]}
      />
    </section>
  );
}

export function PageView({
  id,
  access,
  preview,
}: {
  id?: string;
  access: Access;
  preview: boolean;
}) {
  const [record, setRecord] = useState<PageDetail>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!id) return;
    let active = true;
    pageRequest("/" + id)
      .then((result) => {
        if (active) setRecord(detail.parse(result).data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (failed) return <p role="alert">This page is unavailable.</p>;
  if (id && !record) return <p role="status">Loading draft…</p>;
  if (preview && record)
    return (
      <>
        <Link href="/admin/pages" prefetch={false}>
          Pages
        </Link>
        <p>Private draft preview</p>
        <h1>{record.title}</h1>
        <article className="grid gap-4 whitespace-pre-wrap">
          {record.content.content.map((paragraph, index) => (
            <p key={index}>
              {paragraph.content.map((run, position) => {
                const marks = run.marks?.map((mark) => mark.type) ?? [];
                return (
                  <span
                    key={position}
                    className={[
                      marks.includes("bold") ? "font-bold" : "",
                      marks.includes("italic") ? "italic" : "",
                      marks.includes("strike") ? "line-through" : "",
                    ].join(" ")}
                  >
                    {run.text}
                  </span>
                );
              })}
            </p>
          ))}
        </article>
        {access.edit && (
          <a href={"/admin/pages/" + record.id + "/edit"}>Edit draft</a>
        )}
      </>
    );
  return <PageForm initial={record} access={access} />;
}
