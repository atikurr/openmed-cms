"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";

import {
  useEffect,
  useState,
} from "react";

import {
  getLead,
  listLeads,
  leadErrorMessage,
  LEAD_STATUSES,
  type LeadStatus,
  type LeadDetail,
  type LeadListResponse,
} from "@/lib/lead-client";

/* =========================================================
   COMPONENT TYPES
========================================================= */

type LoadState<T> =
  | {
      status: "loading";
    }
  | {
      status: "ready";
      value: T;
    }
  | {
      status: "error";
      message: string;
    };

type Query = {
  page: number;
  search: string;
  status: LeadStatus | "";
};

/* =========================================================
   DISPLAY HELPERS
========================================================= */

function formatDate(
  value: string | null,
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function displayAnswer(
  value: string | number | boolean | undefined,
): string {
  if (value === undefined) {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return String(value);
}

/* =========================================================
   STATUS BADGE
========================================================= */

const statusColors: Record<LeadStatus, string> = {
  new: "bg-blue-500/10 text-blue-600 dark:text-blue-400",

  contacted:
    "bg-purple-500/10 text-purple-600 dark:text-purple-400",

  qualified:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",

  proposal:
    "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",

  negotiation:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400",

  won: "bg-green-500/10 text-green-600 dark:text-green-400",

  lost: "bg-red-500/10 text-red-600 dark:text-red-400",

  archived: "bg-muted text-muted-foreground",
};

function StatusBadge({
  status,
}: {
  status: LeadStatus;
}) {
  return (
    <span
      className={
        "inline-flex rounded-full px-3 py-1 text-xs font-medium capitalize " +
        statusColors[status]
      }
    >
      {status}
    </span>
  );
}

/* =========================================================
   DETAIL FIELD
========================================================= */

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <div className="min-w-0 rounded-lg border p-3">
      <dt className="text-xs text-muted-foreground">
        {label}
      </dt>

      <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
        {value ?? "—"}
      </dd>
    </div>
  );
}

/* =========================================================
   CRM DASHBOARD
========================================================= */

export function LeadsDashboard() {
  const [query, setQuery] = useState<Query>({
    page: 1,

    search: "",

    status: "",
  });

  const [search, setSearch] = useState("");

  const [list, setList] = useState<
    LoadState<LeadListResponse>
  >({
    status: "loading",
  });

  const [selectedId, setSelectedId] = useState<
    string | null
  >(null);

  const [detail, setDetail] = useState<
    LoadState<LeadDetail>
  >({
    status: "loading",
  });

  /* -----------------------------------------------------
     LOAD AUTHORIZED LEADS
  ----------------------------------------------------- */

  useEffect(() => {
    const controller = new AbortController();

    void listLeads(
      query.page,

      query.search,

      query.status,

      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setList({
            status: "ready",

            value: result,
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setList({
            status: "error",

            message: leadErrorMessage(error),
          });
        }
      });

    return () => controller.abort();
  }, [query]);

  /* -----------------------------------------------------
     LOAD SELECTED LEAD
  ----------------------------------------------------- */

  useEffect(() => {
    if (!selectedId) {
      return;
    }

    const controller = new AbortController();

    void getLead(
      selectedId,

      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setDetail({
            status: "ready",

            value: result,
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setDetail({
            status: "error",

            message: leadErrorMessage(error),
          });
        }
      });

    return () => controller.abort();
  }, [selectedId]);

  /* -----------------------------------------------------
     QUERY CONTROLS
  ----------------------------------------------------- */

  function changeQuery(
    changes: Partial<Query>,
  ) {
    setSelectedId(null);

    setDetail({
      status: "loading",
    });

    setList({
      status: "loading",
    });

    setQuery((current) => ({
      ...current,

      ...changes,
    }));
  }

  function openLead(id: string) {
    if (selectedId === id) {
      return;
    }

    setDetail({
      status: "loading",
    });

    setSelectedId(id);
  }

  function closeLead() {
    setSelectedId(null);

    setDetail({
      status: "loading",
    });
  }

  const result =
    list.status === "ready"
      ? list.value
      : undefined;

  const totalPages = Math.max(
    1,

    Math.min(
      1000,

      result?.pagination.totalPages ?? 1,
    ),
  );

  /* =====================================================
     RENDER DASHBOARD
  ===================================================== */

  return (
    <section className="mx-auto grid w-full min-w-0 max-w-7xl gap-6">

      {/* HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            Leads & CRM
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage customer inquiries and business
            opportunities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => changeQuery({})}
          disabled={list.status === "loading"}
          className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={
              list.status === "loading"
                ? "animate-spin"
                : ""
            }
          />

          Refresh
        </button>
      </header>

      {/* SUMMARY */}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-5">

          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              Matching leads
            </span>

            <Users
              size={20}
              className="text-blue-500"
            />
          </div>

          <p className="mt-3 text-3xl font-semibold">
            {result?.pagination.total ?? "—"}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">
            Current page
          </p>

          <p className="mt-3 text-3xl font-semibold">
            {result?.data.length ?? "—"}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">
            Status filter
          </p>

          <p className="mt-3 text-xl font-semibold capitalize">
            {query.status || "All statuses"}
          </p>
        </div>
      </section>

      {/* LEADS TABLE */}

      <section
        className="min-w-0 rounded-xl border bg-card p-4 sm:p-6"
        aria-busy={list.status === "loading"}
      >
        <h2 className="mb-5 text-lg font-semibold">
          Customer inquiries
        </h2>

        {/* SEARCH AND FILTER */}

        <div className="mb-6 flex flex-wrap gap-3">
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(event) => {
              event.preventDefault();

              changeQuery({
                page: 1,

                search: search.trim(),
              });
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-3 text-muted-foreground"
              />

              <input
                type="search"
                aria-label="Search customer inquiries"
                value={search}
                maxLength={100}
                placeholder="Name, reference or email..."
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                className="h-10 w-full rounded-lg border bg-background pl-9 pr-3 text-sm"
              />
            </div>

            <button
              type="submit"
              className="rounded-lg border px-4 text-sm hover:bg-muted"
            >
              Search
            </button>
          </form>

          <select
            aria-label="Filter by lead status"
            value={query.status}
            onChange={(event) =>
              changeQuery({
                page: 1,

                status: event.target.value as
                  | LeadStatus
                  | "",
              })
            }
            className="h-10 min-w-40 rounded-lg border bg-background px-3 text-sm capitalize"
          >
            <option value="">
              All statuses
            </option>

            {LEAD_STATUSES.map((status) => (
              <option
                key={status}
                value={status}
              >
                {status}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="rounded-lg border px-4 py-2 text-sm hover:bg-muted"
            onClick={() => {
              setSearch("");

              changeQuery({
                page: 1,

                search: "",

                status: "",
              });
            }}
          >
            Reset
          </button>
        </div>

        {/* LOADING */}

        {list.status === "loading" && (
          <div
            role="status"
            className="grid min-h-48 place-items-center text-sm text-muted-foreground"
          >
            Loading customer inquiries...
          </div>
        )}

        {/* ERROR */}

        {list.status === "error" && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400"
          >
            {list.message}
          </div>
        )}

        {/* EMPTY STATE */}

        {result && result.data.length === 0 && (
          <div className="grid min-h-52 place-items-center rounded-xl border border-dashed p-6">
            <div className="text-center">
              <Inbox
                size={36}
                className="mx-auto text-muted-foreground"
              />

              <h3 className="mt-3 font-semibold">
                No customer inquiries found
              </h3>

              <p className="mt-2 text-sm text-muted-foreground">
                Submitted website inquiries will
                appear here.
              </p>
            </div>
          </div>
        )}

        {/* DATA TABLE */}

        {result && result.data.length > 0 && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  {[
                    "Reference",
                    "Customer",
                    "Organization",
                    "Country",
                    "Status",
                    "Received",
                    "Action",
                  ].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 font-medium"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {result.data.map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-t hover:bg-muted/30"
                  >
                    <td className="whitespace-nowrap px-4 py-4 font-medium">
                      {lead.reference}
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-medium">
                        {lead.contactName}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {lead.email ??
                          lead.phone ??
                          "—"}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      {lead.organization ?? "—"}
                    </td>

                    <td className="px-4 py-4">
                      {lead.country ?? "—"}
                    </td>

                    <td className="px-4 py-4">
                      <StatusBadge
                        status={lead.status}
                      />
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      {formatDate(lead.createdAt)}
                    </td>

                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() =>
                          openLead(lead.id)
                        }
                        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 hover:bg-muted"
                      >
                        <Eye size={15} />

                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}

        {result && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              Total: {result.pagination.total} leads
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous page"
                disabled={query.page <= 1}
                onClick={() =>
                  changeQuery({
                    page: query.page - 1,
                  })
                }
                className="rounded-lg border p-2 hover:bg-muted disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>

              <span className="text-sm">
                Page {query.page} of {totalPages}
              </span>

              <button
                type="button"
                aria-label="Next page"
                disabled={query.page >= totalPages}
                onClick={() =>
                  changeQuery({
                    page: query.page + 1,
                  })
                }
                className="rounded-lg border p-2 hover:bg-muted disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SELECTED LEAD DETAILS */}

      {selectedId && (
        <section
          aria-labelledby="lead-details-heading"
          className="rounded-xl border bg-card p-4 sm:p-6"
        >
          <header className="mb-5 flex items-center justify-between gap-4">
            <h2
              id="lead-details-heading"
              className="text-xl font-semibold"
            >
              Lead details
            </h2>

            <button
              type="button"
              aria-label="Close lead details"
              onClick={closeLead}
              className="rounded-lg border p-2 hover:bg-muted"
            >
              <X size={18} />
            </button>
          </header>

          {detail.status === "loading" && (
            <p role="status">
              Loading lead details...
            </p>
          )}

          {detail.status === "error" && (
            <p
              role="alert"
              className="text-sm text-red-500"
            >
              {detail.message}
            </p>
          )}

          {detail.status === "ready" && (
            <LeadInformation
              lead={detail.value}
            />
          )}
        </section>
      )}
    </section>
  );
}

/* =========================================================
   LEAD INFORMATION
========================================================= */

function LeadInformation({
  lead,
}: {
  lead: LeadDetail;
}) {
  return (
    <div className="grid gap-6">

      {/* IDENTITY */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">
            {lead.contactName}
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            {lead.reference}
          </p>
        </div>

        <StatusBadge status={lead.status} />
      </div>

      {/* CONTACT DETAILS */}

      <section>
        <h3 className="mb-3 font-semibold">
          Contact information
        </h3>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DetailField
            label="Full name"
            value={lead.contactName}
          />

          <DetailField
            label="Email address"
            value={lead.email}
          />

          <DetailField
            label="Phone"
            value={lead.phone}
          />

          <DetailField
            label="Organization"
            value={lead.organization}
          />

          <DetailField
            label="Country"
            value={lead.country}
          />

          <DetailField
            label="Source"
            value={lead.source}
          />
        </dl>
      </section>

      {/* FORM ANSWERS */}

      <section>
        <h3 className="mb-3 font-semibold">
          Submitted inquiry
        </h3>

        <dl className="grid gap-3 sm:grid-cols-2">
          {lead.fields.map((field) => (
            <DetailField
              key={field.name}
              label={field.label}
              value={displayAnswer(
                lead.answers[field.name],
              )}
            />
          ))}
        </dl>
      </section>

      {/* CRM INFORMATION */}

      <section>
        <h3 className="mb-3 font-semibold">
          Lead management information
        </h3>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DetailField
            label="Priority"
            value={lead.priority}
          />

          <DetailField
            label="Assignment"
            value={
              lead.assignedTo
                ? "Assigned"
                : "Unassigned"
            }
          />

          <DetailField
            label="Status"
            value={lead.status}
          />

          <DetailField
            label="Received at"
            value={formatDate(lead.createdAt)}
          />

          <DetailField
            label="Last activity"
            value={formatDate(
              lead.lastActivityAt,
            )}
          />

          <DetailField
            label="Next follow-up"
            value={formatDate(
              lead.nextFollowUpAt,
            )}
          />
        </dl>
      </section>
    </div>
  );
}