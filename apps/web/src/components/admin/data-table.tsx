"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { queryRows, type TableQuery } from "./table-state";

type Column<T> = {
  key: string;
  label: string;
  value?: (row: T) => string;
  render?: (row: T) => ReactNode;
};
type Props<T> = {
  caption: string;
  columns: Column<T>[];
  rows: readonly T[];
  id: (row: T) => string;
  status: "loading" | "error" | "ready";
  filter?: { options: string[]; category: (row: T) => string };
  remote?: {
    query: TableQuery;
    total: number;
    ready?: boolean;
    onChange: (query: TableQuery) => void;
  };
};

export function DataTable<T>({
  caption,
  columns,
  rows,
  id,
  status,
  filter,
  remote,
}: Props<T>) {
  const [local, setLocal] = useState<TableQuery>({
    search: "",
    filter: "",
    page: 0,
    size: 4,
    sort: "",
    descending: false,
  });
  const query = remote?.query ?? local;
  const change = remote?.onChange ?? setLocal;
  const update = (patch: Partial<TableQuery>) =>
    change({ ...query, page: 0, ...patch });
  const values = (row: T) =>
    Object.fromEntries(
      columns
        .filter((column) => column.value)
        .map((column) => [column.key, column.value?.(row) ?? ""]),
    );
  if (status === "loading") return <p role="status">Loading records…</p>;
  if (status === "error") return <p role="alert">Could not load records.</p>;
  const { items, total } = remote
    ? { items: rows, total: remote.total }
    : queryRows(rows, query, values, filter?.category);
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Search
          <input
            type="search"
            value={query.search}
            onChange={(event) => update({ search: event.target.value })}
          />
        </label>
        {filter && (
          <label>
            Filter
            <select
              value={query.filter}
              onChange={(event) => update({ filter: event.target.value })}
            >
              <option value="">All</option>
              {filter.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="min-w-0 overflow-x-auto focus-visible:outline-2"
      >
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const selected = query.sort === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className="p-2"
                    aria-sort={
                      selected
                        ? query.descending
                          ? "descending"
                          : "ascending"
                        : undefined
                    }
                  >
                    {column.value ? (
                      <Button
                        onClick={() =>
                          update({
                            sort: column.key,
                            descending: selected && !query.descending,
                          })
                        }
                      >
                        {column.label}{" "}
                        {selected ? (query.descending ? "↓" : "↑") : "↕"}
                      </Button>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={id(row)}>
                {columns.map((column) => (
                  <td className="whitespace-nowrap p-2" key={column.key}>
                    {column.render?.(row) ?? column.value?.(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remote?.ready !== false && !items.length && (
        <p role="status">No matching records</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={!query.page}
          onClick={() => update({ page: query.page - 1 })}
        >
          Previous
        </Button>
        <span aria-live="polite">Page {query.page + 1}</span>
        <Button
          disabled={(query.page + 1) * query.size >= total}
          onClick={() => update({ page: query.page + 1 })}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
