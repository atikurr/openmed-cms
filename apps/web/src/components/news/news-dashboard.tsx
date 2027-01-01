"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  ArrowLeft,
  FileText,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import { Editor } from "@/components/pages/editor";

import { MediaPicker } from "@/components/admin/media-picker";

import type { MediaImage } from "@/lib/media-contract";

import {
  NEWS_PAGE_SIZE,
  createNewsContract,
  newsId,
  newsLabels,
  updateNewsContract,
  type NewsAccess,
  type NewsItem,
  type NewsListQuery,
  type NewsReview,
  type NewsStatus,
} from "@/lib/news-contract";

import {
  createNews,
  executeNewsWorkflow,
  getNews,
  getNewsReview,
  listNews,
  newsError,
  updateNews,
  type NewsWorkflowAction,
} from "@/lib/news-client";

import styles from "./news.module.scss";

/* =========================================================
   VIEW STATE
========================================================= */

type View =
  | { mode: "list" }
  | { mode: "create" }
  | { mode: "detail"; id: string }
  | { mode: "review"; id: string };

type ListResponse = Awaited<ReturnType<typeof listNews>>;

type ListState = {
  key: string;
  data?: ListResponse;
  error?: string;
};

/* =========================================================
   DISPLAY HELPERS
========================================================= */

function displayDate(value: string | null) {
  if (!value) return "Not set";

  return new Date(value).toLocaleString();
}

function StatusBadge({ status }: { status: NewsStatus }) {
  return (
    <span className={styles.status} data-status={status}>
      {newsLabels[status]}
    </span>
  );
}

function BackButton({
  onBack,
  disabled = false,
}: {
  onBack: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      className="border border-current bg-transparent"
      disabled={disabled}
      onClick={onBack}
    >
      <ArrowLeft size={16} />
      Back to news
    </Button>
  );
}

/* =========================================================
   SAFE ARTICLE PREVIEW
========================================================= */

function ArticlePreview({
  article,
}: {
  article: Pick<NewsItem, "title" | "summary" | "body">;
}) {
  return (
    <article className={styles.preview}>
      <h2>{article.title}</h2>

      <p className={styles.summary}>
        {article.summary}
      </p>

      <div className={styles.articleBody}>
        {article.body.content.map((paragraph, index) => (
          <p key={index}>
            {paragraph.content.map((run, position) => {
              const marks =
                run.marks?.map((mark) => mark.type) ?? [];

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
      </div>
    </article>
  );
}

/* =========================================================
   NEWS LIST AND FILTERS
========================================================= */

function NewsList({
  access,
  onCreate,
  onOpen,
  onReview,
}: {
  access: NewsAccess;
  onCreate: () => void;
  onOpen: (id: string) => void;
  onReview: (id: string) => void;
}) {
  const [query, setQuery] = useState<NewsListQuery>({
    page: 1,
    search: "",
    status: "",
  });

  const [search, setSearch] = useState("");

  const [reviewId, setReviewId] = useState("");

  const [reviewError, setReviewError] = useState("");

  const [refresh, setRefresh] = useState(0);

  const [result, setResult] = useState<ListState>();

  const key = JSON.stringify({ ...query, refresh });

  useEffect(() => {
    let active = true;

    listNews(query)
      .then((data) => {
        if (active) {
          setResult({ key, data });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setResult({
            key,
            error: newsError(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [query, key]);

  function searchNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setQuery({
      ...query,
      page: 1,
      search: search.trim(),
    });
  }

  function openReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = newsId.safeParse(reviewId.trim());

    if (!parsed.success) {
      setReviewError("Enter a valid 24-character News ID.");
      return;
    }

    setReviewError("");

    onReview(parsed.data);
  }

  const current = result?.key === key ? result : undefined;

  const total = current?.data?.pagination.total ?? 0;

  const rows = current?.data?.data ?? [];

  const pages = Math.max(
    1,
    Math.ceil(total / NEWS_PAGE_SIZE),
  );

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>News</h1>

          <p>
            Manage articles and manual publication.
          </p>
        </div>

        {access.canEdit && (
          <Button type="button" onClick={onCreate}>
            <Plus size={18} />
            Add news
          </Button>
        )}
      </header>

      <div className={styles.panel}>
        <div className={styles.toolbar}>
          <form
            className={styles.search}
            onSubmit={searchNews}
          >
            <label className={styles.searchField}>
              <span className="sr-only">Search news</span>

              <input
                type="search"
                value={search}
                maxLength={80}
                placeholder="Search news..."
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </label>

            <Button type="submit" className="border border-current bg-transparent">
              <Search size={16} />
              Search
            </Button>
          </form>

          <label className={styles.field}>
            Status

            <select
              value={query.status}
              onChange={(event) =>
                setQuery({
                  ...query,
                  status: event.target.value as NewsStatus | "",
                  page: 1,
                })
              }
            >
              <option value="">All statuses</option>

              <option value="draft">Draft</option>

              <option value="in_review">In review</option>

              <option value="published">Published</option>

              <option value="scheduled">
                Legacy scheduled
              </option>

              <option value="archived">Archived</option>
            </select>
          </label>

          <Button
            type="button"
           className="border border-current bg-transparent"
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshCw size={16} />
            Refresh
          </Button>
        </div>

        {!current && (
          <p role="status">Loading news...</p>
        )}

        {current?.error && (
          <p role="alert" className={styles.error}>
            {current.error}
          </p>
        )}

        {current?.data && rows.length === 0 && (
          <div className={styles.empty}>
            <FileText size={36} aria-hidden="true" />

            <h2>No news found</h2>

            <p>
              {query.search
                ? "Try a different search."
                : "There are no articles available in this view."}
            </p>
          </div>
        )}

        {rows.length > 0 && (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Status</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.title}</strong>

                      <small>{row.slug}</small>
                    </td>

                    <td>
                      <StatusBadge status={row.status} />
                    </td>

                    <td>{displayDate(row.updatedAt)}</td>

                    <td>
                      <div className={styles.actions}>
                        <Button
                          type="button"
                          className="border border-current bg-transparent"
                          onClick={() => onOpen(row.id)}
                        >
                          Open
                        </Button>

                        {access.canReview && (
                          <Button
                            type="button"
                            className="border border-current bg-transparent"
                            onClick={() => onReview(row.id)}
                          >
                            Review
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {current?.data && (
          <footer className={styles.pagination}>
            <span>
              {total} articles · Page {query.page} of {pages}
            </span>

            <div className={styles.actions}>
              <Button
                type="button"
                className="border border-current bg-transparent"
                disabled={query.page <= 1}
                onClick={() =>
                  setQuery({
                    ...query,
                    page: query.page - 1,
                  })
                }
              >
                Previous
              </Button>

              <Button
                type="button"
                className="border border-current bg-transparent"
                disabled={query.page >= pages}
                onClick={() =>
                  setQuery({
                    ...query,
                    page: query.page + 1,
                  })
                }
              >
                Next
              </Button>
            </div>
          </footer>
        )}
      </div>

      {access.canReview && (
        <section className={styles.panel}>
          <h2>Review an assigned article</h2>

          <p>
            Enter the News ID supplied by the editor to
            open the authorized administrative review.
          </p>

          <form
            className={styles.search}
            onSubmit={openReview}
          >
            <label className={styles.field}>
              News ID

              <input
                value={reviewId}
                maxLength={24}
                required
                placeholder="24-character News ID"
                onChange={(event) => {
                  setReviewId(event.target.value);
                  setReviewError("");
                }}
              />
            </label>

            <Button type="submit" className="border border-current bg-transparent">
              Open review
            </Button>
          </form>

          {reviewError && (
            <p role="alert" className={styles.error}>
              {reviewError}
            </p>
          )}
        </section>
      )}
    </section>
  );
}

/* =========================================================
   CREATE AND EDIT NEWS
========================================================= */

function NewsEditor({
  initial,
  access,
  onBack,
  onSaved,
  onReview,
}: {
  initial?: NewsItem;
  access: NewsAccess;
  onBack: () => void;
  onSaved: (id: string) => void;
  onReview: (id: string) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");

  const [slug, setSlug] = useState(initial?.slug ?? "");

  const [summary, setSummary] = useState(
    initial?.summary ?? "",
  );

  const [body, setBody] = useState<unknown>(initial?.body);

  const [mediaId, setMediaId] = useState<string | null>(
    initial?.featuredMediaId ?? null,
  );

  const [image, setImage] = useState<MediaImage | null>(null);

  const [dirty, setDirty] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const locked = useRef(false);

  useEffect(() => {
    if (!dirty) return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener("beforeunload", warn);

    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  function changed() {
    setDirty(true);
    setError("");
  }

  function leave(next: () => void) {
    if (locked.current) return;

    if (
      dirty &&
      !window.confirm("Discard unsaved changes?")
    ) {
      return;
    }

    next();
  }

  function generateSlug() {
    const value = title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 180)
      .replace(/-+$/g, "");

    setSlug(value);
    changed();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (locked.current || !access.canEdit) {
      return;
    }

    const content = {
      title,
      slug,
      summary,
      body,
    };

    let id: string;

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      if (initial) {
        if (initial.version === null) {
          setError("This article cannot be edited.");
          return;
        }

        const input = updateNewsContract.safeParse({
          ...content,
          expectedVersion: initial.version,
          featuredMediaId: mediaId,
        });

        if (!input.success) {
          setError(
            "Check the title, slug, summary and article content.",
          );

          return;
        }

        id = await updateNews(initial.id, input.data);
      } else {
        const input = createNewsContract.safeParse({
          ...content,
          ...(mediaId ? { featuredMediaId: mediaId } : {}),
        });

        if (!input.success) {
          setError(
            "Check the title, slug, summary and article content.",
          );

          return;
        }

        id = await createNews(input.data);
      }

      setDirty(false);

      onSaved(id);
    } catch (failure) {
      setError(newsError(failure));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>{initial ? "Edit news" : "Create news"}</h1>

          <p role="status">
            {dirty ? "Unsaved changes" : "Draft editor"}
          </p>
        </div>

        <BackButton
          disabled={busy}
          onBack={() => leave(onBack)}
        />
      </header>

      {initial && (
        <div className={styles.recordHeader}>
          <StatusBadge status={initial.status} />

          <span>
            News ID: <code>{initial.id}</code>
          </span>

          <span>Version {initial.version}</span>
        </div>
      )}

      <form onSubmit={save} className={styles.editorLayout}>
        <section className={styles.panel}>
          <h2>Article content</h2>

          <fieldset
            className={styles.fields}
            disabled={busy}
          >
            <label className={styles.field}>
              Title

              <input
                value={title}
                required
                maxLength={180}
                onChange={(event) => {
                  setTitle(event.target.value);
                  changed();
                }}
              />
            </label>

            <div className={styles.slugRow}>
              <label className={styles.field}>
                URL slug

                <input
                  value={slug}
                  required
                  maxLength={180}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  onChange={(event) => {
                    setSlug(event.target.value);
                    changed();
                  }}
                />
              </label>

              <Button
                type="button"
                className="border border-current bg-transparent"
                onClick={generateSlug}
              >
                Generate slug
              </Button>
            </div>

            <label className={styles.field}>
              Summary

              <textarea
                value={summary}
                required
                maxLength={600}
                rows={4}
                onChange={(event) => {
                  setSummary(event.target.value);
                  changed();
                }}
              />

              <small>{summary.length}/600</small>
            </label>
          </fieldset>

          <div className={styles.field}>
            <h3>Article body</h3>

            <Editor
              initial={initial?.body}
              disabled={busy}
              onChange={(value) => {
                setBody(value);
                changed();
              }}
            />
          </div>
        </section>

        <aside className={styles.editorAside}>
          <section className={styles.panel}>
            <h2>Featured image</h2>

            {access.canUseMedia ? (
              <fieldset disabled={busy}>
                <MediaPicker
                  value={mediaId}
                  image={image}
                  canUpload={access.canUploadMedia}
                  onChange={(id, selectedImage) => {
                    setMediaId(id);
                    setImage(selectedImage);
                    changed();
                  }}
                />
              </fieldset>
            ) : (
              <p>
                Media Library access is unavailable.
              </p>
            )}
          </section>

          <section className={styles.panel}>
            <h2>Publication</h2>

            <p>
              Save the article before administrative
              review and manual publication.
            </p>

            <Button
              type="submit"
              disabled={busy}
            >
              {busy ? "Saving..." : "Save draft"}
            </Button>

            {initial && access.canReview && (
              <Button
                type="button"
                className="border border-current bg-transparent"
                disabled={busy || dirty}
                onClick={() =>
                  leave(() => onReview(initial.id))
                }
              >
                Open review
              </Button>
            )}
          </section>

          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </aside>
      </form>
    </section>
  );
}

/* =========================================================
   AUTHORIZED NEWS DETAIL
========================================================= */

function NewsDetail({
  id,
  access,
  onBack,
  onSaved,
  onReview,
}: {
  id: string;
  access: NewsAccess;
  onBack: () => void;
  onSaved: (id: string) => void;
  onReview: (id: string) => void;
}) {
  const [record, setRecord] = useState<NewsItem>();

  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getNews(id)
      .then((value) => {
        if (active) setRecord(value);
      })
      .catch((failure: unknown) => {
        if (active) setError(newsError(failure));
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (record) {
    const editable =
      access.canEdit &&
      record.version !== null &&
      record.status !== "scheduled" &&
      record.status !== "archived";

    if (editable) {
      return (
        <NewsEditor
          initial={record}
          access={access}
          onBack={onBack}
          onSaved={onSaved}
          onReview={onReview}
        />
      );
    }

    return (
      <section className={styles.workspace}>
        <header className={styles.header}>
          <h1>News details</h1>

          <BackButton onBack={onBack} />
        </header>

        <div className={styles.recordHeader}>
          <StatusBadge status={record.status} />

          <code>{record.id}</code>

          {access.canReview && (
            <Button
              type="button"
              className="border border-current bg-transparent"
              onClick={() => onReview(record.id)}
            >
              Open review
            </Button>
          )}
        </div>

        <ArticlePreview article={record} />
      </section>
    );
  }

  return (
    <section className={styles.workspace}>
      <BackButton onBack={onBack} />

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : (
        <p role="status">Loading article...</p>
      )}
    </section>
  );
}

/* =========================================================
   REVIEW AND WORKFLOW CONTROLS
========================================================= */

function ReviewControls({
  record,
  access,
  onBack,
  onUpdated,
}: {
  record: NewsReview;
  access: NewsAccess;
  onBack: () => void;
  onUpdated: (action: NewsWorkflowAction["action"]) => void;
}) {
  const [assignedTo, setAssignedTo] = useState(
    record.assignedTo ?? "",
  );

  const [embargo, setEmbargo] = useState("");

  const [expiration, setExpiration] = useState("");

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const locked = useRef(false);

  const independent =
    access.actorId !== record.createdBy &&
    access.actorId !== record.updatedBy;

  const scheduled = record.status === "scheduled";

  const approved =
    record.approvedBy !== null &&
    record.approvedBy !== record.createdBy &&
    record.approvedBy !== record.updatedBy &&
    record.approvedAt !== null &&
    record.contentVersion !== null &&
    record.approvedVersion === record.contentVersion;

  const canApprove =
    independent &&
    !scheduled &&
    record.contentVersion !== null;

  const canPublish =
    approved &&
    !scheduled &&
    record.assignedTo !== null;

  const canDelete =
    record.status === "draft" ||
    record.status === "in_review" ||
    record.status === "archived";

  const version = {
    expectedVersion: record.version,
  };

  async function run(
    input: NewsWorkflowAction,
    confirmation?: string,
  ) {
    if (locked.current || !access.canReview) {
      return;
    }

    if (
      confirmation &&
      !window.confirm(confirmation)
    ) {
      return;
    }

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      await executeNewsWorkflow(record.id, input);

      onUpdated(input.action);
    } catch (failure) {
      setError(newsError(failure));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function assign() {
    const parsed = newsId.safeParse(assignedTo.trim());

    if (!parsed.success) {
      setError("Enter a valid editor account ID.");
      return;
    }

    void run({
      action: "assign",
      assignedTo: parsed.data,
      ...version,
    });
  }

  function approve() {
    if (!canApprove || record.contentVersion === null) {
      return;
    }

    void run(
      {
        action: "approve",
        expectedContentVersion: record.contentVersion,
        ...version,
      },
      "Approve this exact revision?",
    );
  }

  function setEmbargoDate() {
    if (!embargo) {
      setError("Select an embargo date and time.");
      return;
    }

    const date = new Date(embargo);

    if (!Number.isFinite(date.getTime())) {
      setError("Invalid embargo date.");
      return;
    }

    void run({
      action: "embargo",
      embargoUntil: date.toISOString(),
      ...version,
    });
  }

  function publish() {
    if (!canPublish) return;

    let expiresAt: string | null = null;

    if (expiration) {
      const date = new Date(expiration);

      if (
        !Number.isFinite(date.getTime()) ||
        date.getTime() <= Date.now()
      ) {
        setError("Expiration must be in the future.");
        return;
      }

      expiresAt = date.toISOString();
    }

    void run(
      {
        action: "publish",
        expiresAt,
        ...version,
      },
      "Publish this approved article on the public website?",
    );
  }

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>Administrative review</h1>

          <p>Manage the saved article revision.</p>
        </div>

        <BackButton
          onBack={onBack}
          disabled={busy}
        />
      </header>

      <div className={styles.recordHeader}>
        <StatusBadge status={record.status} />

        <code>{record.id}</code>
      </div>

      <div className={styles.editorLayout}>
        <ArticlePreview article={record} />

        <aside className={styles.editorAside}>
          <section className={styles.panel}>
            <h2>Review information</h2>

            <dl className={styles.metadata}>
              <dt>Revision</dt>
              <dd>{record.contentVersion ?? "Unavailable"}</dd>

              <dt>Approval</dt>
              <dd>
                {approved
                  ? "Current revision approved"
                  : "Approval required"}
              </dd>

              <dt>Approved at</dt>
              <dd>{displayDate(record.approvedAt)}</dd>

              <dt>Embargo</dt>
              <dd>{displayDate(record.embargoUntil)}</dd>

              <dt>Published at</dt>
              <dd>{displayDate(record.publishedAt)}</dd>

              <dt>Expires at</dt>
              <dd>{displayDate(record.expiresAt)}</dd>
            </dl>
          </section>

          {access.canEdit && !scheduled && (
            <section className={styles.panel}>
              <h2>Editor assignment</h2>

              <label className={styles.field}>
                Editor account ID

                <input
                  value={assignedTo}
                  maxLength={24}
                  disabled={busy}
                  onChange={(event) =>
                    setAssignedTo(event.target.value)
                  }
                />
              </label>

              <Button
                type="button"
                className="border border-current bg-transparent"
                disabled={busy}
                onClick={assign}
              >
                Assign editor
              </Button>
            </section>
          )}

          {!scheduled && (
            <>
              <section className={styles.panel}>
                <h2>Approval</h2>

                {!independent && (
                  <p>
                    A different administrator must approve
                    this article.
                  </p>
                )}

                <Button
                  type="button"
                  disabled={busy || !canApprove}
                  onClick={approve}
                >
                  Approve revision
                </Button>
              </section>

              <section className={styles.panel}>
                <h2>Embargo</h2>

                <label className={styles.field}>
                  Restrict publication until

                  <input
                    type="datetime-local"
                    value={embargo}
                    disabled={busy}
                    onChange={(event) =>
                      setEmbargo(event.target.value)
                    }
                  />
                </label>

                <Button
                  type="button"
                  className="border border-current bg-transparent"
                  disabled={busy || !embargo}
                  onClick={setEmbargoDate}
                >
                  Set embargo
                </Button>

                {record.embargoUntil && (
                  <Button
                    type="button"
                    className="border border-current bg-transparent"
                    disabled={busy}
                    onClick={() =>
                      void run({
                        action: "embargo",
                        embargoUntil: null,
                        ...version,
                      })
                    }
                  >
                    Clear embargo
                  </Button>
                )}
              </section>

              <section className={styles.panel}>
                <h2>Manual publication</h2>

                <label className={styles.field}>
                  Expiration (optional)

                  <input
                    type="datetime-local"
                    value={expiration}
                    disabled={busy}
                    onChange={(event) =>
                      setExpiration(event.target.value)
                    }
                  />
                </label>

                {!approved && (
                  <p>
                    The current revision must be approved first.
                  </p>
                )}

                {record.embargoUntil && (
                  <p>
                    Publication remains subject to the embargo.
                  </p>
                )}

                <Button
                  type="button"
                  disabled={busy || !canPublish}
                  onClick={publish}
                >
                  Publish approved news
                </Button>
              </section>
            </>
          )}

          {scheduled && (
            <section className={styles.panel}>
              <h2>Legacy scheduled article</h2>

              <Button
                type="button"
                disabled={busy}
                className="border border-current bg-transparent"
                onClick={() =>
                  void run(
                    {
                      action: "cancel-schedule",
                      ...version,
                    },
                    "Return this legacy scheduled article to draft?",
                  )
                }
              >
                Return to draft
              </Button>
            </section>
          )}

          {record.status === "published" && (
            <section className={styles.panel}>
              <h2>Withdraw publication</h2>

              <Button
                type="button"
                className="border border-current bg-transparent"
                disabled={busy}
                onClick={() =>
                  void run(
                    {
                      action: "unpublish",
                      ...version,
                    },
                    "Withdraw this news from the public website?",
                  )
                }
              >
                Unpublish
              </Button>
            </section>
          )}

          {canDelete && (
            <section className={styles.danger}>
              <h2>Delete article</h2>

              <p>
                This removes the article from active use.
              </p>

              <Button
                type="button"
                className="bg-red-600 text-white hover:bg-red-700"
                disabled={busy}
                onClick={() =>
                  void run(
                    {
                      action: "delete",
                      ...version,
                    },
                    "Delete this news article?",
                  )
                }
              >
                Delete news
              </Button>
            </section>
          )}

          {busy && <p role="status">Processing...</p>}

          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

/* =========================================================
   LOAD ADMINISTRATIVE REVIEW
========================================================= */

function NewsReviewView({
  id,
  access,
  onBack,
  onUpdated,
}: {
  id: string;
  access: NewsAccess;
  onBack: () => void;
  onUpdated: (action: NewsWorkflowAction["action"]) => void;
}) {
  const [record, setRecord] = useState<NewsReview>();

  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getNewsReview(id)
      .then((value) => {
        if (active) setRecord(value);
      })
      .catch((failure: unknown) => {
        if (active) setError(newsError(failure));
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (record) {
    return (
      <ReviewControls
        record={record}
        access={access}
        onBack={onBack}
        onUpdated={onUpdated}
      />
    );
  }

  return (
    <section className={styles.workspace}>
      <BackButton onBack={onBack} />

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : (
        <p role="status">Loading authorized review...</p>
      )}
    </section>
  );
}

/* =========================================================
   NEWS DASHBOARD
========================================================= */

export function NewsDashboard({
  access,
}: {
  access: NewsAccess;
}) {
  const [view, setView] = useState<View>({
    mode: "list",
  });

  const [generation, setGeneration] = useState(0);

  const [notice, setNotice] = useState("");

  function back() {
    setNotice("");
    setView({ mode: "list" });
  }

  function open(id: string) {
    setNotice("");
    setView({ mode: "detail", id });
  }

  function review(id: string) {
    if (!access.canReview) return;

    setNotice("");
    setView({ mode: "review", id });
  }

  function saved(id: string) {
    setNotice("News draft saved.");

    setView({ mode: "detail", id });

    setGeneration((value) => value + 1);
  }

  function workflowUpdated(
    action: NewsWorkflowAction["action"],
  ) {
    setNotice("News workflow updated.");

    if (action === "delete" || action === "unpublish") {
      setView({ mode: "list" });
    } else {
      setGeneration((value) => value + 1);
    }
  }

  return (
    <div className={styles.dashboard}>
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}

      {view.mode === "list" && (
        <NewsList
          access={access}
          onCreate={() => {
            if (access.canEdit) {
              setNotice("");
              setView({ mode: "create" });
            }
          }}
          onOpen={open}
          onReview={review}
        />
      )}

      {view.mode === "create" && access.canEdit && (
        <NewsEditor
          access={access}
          onBack={back}
          onSaved={saved}
          onReview={review}
        />
      )}

      {view.mode === "detail" && (
        <NewsDetail
          key={`${view.id}-${generation}`}
          id={view.id}
          access={access}
          onBack={back}
          onSaved={saved}
          onReview={review}
        />
      )}

      {view.mode === "review" && access.canReview && (
        <NewsReviewView
          key={`${view.id}-${generation}`}
          id={view.id}
          access={access}
          onBack={back}
          onUpdated={workflowUpdated}
        />
      )}
    </div>
  );
}