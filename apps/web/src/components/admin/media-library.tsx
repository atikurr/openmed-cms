
"use client";

import Image from "next/image";

import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  RefreshCw,
  Search,
  Upload,
  X,
} from "lucide-react";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { Button } from "@/components/ui/button";

import {
  listMedia,
  listPendingMedia,
  uploadMedia,
  updateMedia,
  recoverMedia,
  mediaErrorMessage,
} from "@/lib/media-client";

import {
  MEDIA_PAGE_SIZE,
  type MediaImage,
  type MediaItem,
  type PendingMediaItem,
} from "@/lib/media-contract";

import styles from "./media-library.module.scss";

/* =========================================================
   COMPONENT PROPERTIES
========================================================= */

type Props = {
  canManage: boolean;

  onSelect?: (item: MediaItem) => void;
};

type LibraryMode = "ready" | "pending";

type LoadResult =
  | {
      key: string;

      kind: "ready";

      items: MediaItem[];

      total: number;
    }
  | {
      key: string;

      kind: "pending";

      items: PendingMediaItem[];

      total: number;
    }
  | {
      key: string;

      kind: "error";

      message: string;
    };

type Notice = {
  kind: "success" | "error";

  message: string;
};

/* =========================================================
   REUSABLE IMAGE PREVIEW
========================================================= */

export function MediaPreview({
  image,
}: {
  image: MediaImage | null;
}) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  if (!image || failedUrl === image.url) {
    return (
      <div className={styles.imageFrame}>
        <div className={styles.imagePlaceholder}>
          <ImageOff size={28} aria-hidden="true" />

          <span>Preview unavailable</span>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.imageFrame}>
      <Image
        src={image.url}
        alt={image.alt ?? ""}
        fill
        unoptimized
        sizes="(max-width: 640px) 100vw, 300px"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(image.url)}
      />
    </div>
  );
}

/* =========================================================
   DISPLAY HELPERS
========================================================= */

function imageTitle(item: MediaItem): string {
  return (
    item.image?.alt ||
    item.image?.caption ||
    "Untitled image"
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/* =========================================================
   MEDIA LIBRARY
========================================================= */

export function MediaLibrary({
  canManage,
  onSelect,
}: Props) {
  const pickerMode = onSelect !== undefined;

  const fileInput =
    useRef<HTMLInputElement>(null);

  const operationLock = useRef(false);

  const [mode, setMode] =
    useState<LibraryMode>("ready");

  const [page, setPage] = useState(1);

  const [searchInput, setSearchInput] =
    useState("");

  const [search, setSearch] =
    useState("");

  const [refresh, setRefresh] =
    useState(0);

  const [result, setResult] =
    useState<LoadResult | null>(null);

  const [selected, setSelected] =
    useState<MediaItem | null>(null);

  const [alt, setAlt] = useState("");

  const [caption, setCaption] =
    useState("");

  const [busy, setBusy] =
    useState<string | null>(null);

  const [notice, setNotice] =
    useState<Notice | null>(null);

  const requestKey = JSON.stringify([
    mode,

    page,

    search,

    refresh,
  ]);

  const current =
    result?.key === requestKey
      ? result
      : null;

  const total =
    current && current.kind !== "error"
      ? current.total
      : 0;

  const pageCount = Math.max(
    1,

    Math.ceil(total / MEDIA_PAGE_SIZE),
  );

  /* -----------------------------------------------------
     FETCH CURRENT MEDIA PAGE

     Ignore responses from older searches or pages.
  ----------------------------------------------------- */

  useEffect(() => {
    let active = true;

    async function load(): Promise<void> {
      try {
        if (mode === "pending") {
          const response =
            await listPendingMedia(page);

          if (!active) {
            return;
          }

          setResult({
            key: requestKey,

            kind: "pending",

            items: response.data,

            total: response.pagination.total,
          });

          return;
        }

        const response =
          await listMedia(page, search);

        if (!active) {
          return;
        }

        setResult({
          key: requestKey,

          kind: "ready",

          items: response.data,

          total: response.pagination.total,
        });
      } catch (error) {
        if (!active) {
          return;
        }

        setResult({
          key: requestKey,

          kind: "error",

          message: mediaErrorMessage(error),
        });
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [mode, page, search, requestKey]);

  /* -----------------------------------------------------
     REFRESH AND VIEW SWITCHING
  ----------------------------------------------------- */

  function reload(): void {
    setRefresh((value) => value + 1);
  }

  function changeMode(
    next: LibraryMode,
  ): void {
    setSelected(null);

    setMode(next);

    setPage(1);

    setSearch("");

    setSearchInput("");

    setNotice(null);
  }

  function submitSearch(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    setPage(1);

    setSearch(searchInput.trim());

    setSelected(null);
  }

  /* -----------------------------------------------------
     MEDIA SELECTION AND PREVIEW
  ----------------------------------------------------- */

  function openImage(
    item: MediaItem,
  ): void {
    if (onSelect) {
      if (item.image) {
        onSelect(item);
      }

      return;
    }

    setSelected(item);

    setAlt(item.image?.alt ?? "");

    setCaption(item.image?.caption ?? "");

    setNotice(null);
  }

  /* -----------------------------------------------------
     SERIALIZE MUTATING OPERATIONS
  ----------------------------------------------------- */

  async function runOperation(
    name: string,

    operation: () => Promise<void>,
  ): Promise<void> {
    if (operationLock.current) {
      return;
    }

    operationLock.current = true;

    setBusy(name);

    setNotice(null);

    try {
      await operation();
    } catch (error) {
      setNotice({
        kind: "error",

        message: mediaErrorMessage(error),
      });
    } finally {
      operationLock.current = false;

      setBusy(null);
    }
  }

  /* -----------------------------------------------------
     IMAGE UPLOAD
  ----------------------------------------------------- */

  function handleFile(
    event: ChangeEvent<HTMLInputElement>,
  ): void {
    const file =
      event.currentTarget.files?.[0];

    event.currentTarget.value = "";

    if (!file || !canManage) {
      return;
    }

    void runOperation("upload", async () => {
      const uploaded =
        await uploadMedia(file);

      setMode("ready");

      setPage(1);

      setSearch("");

      setSearchInput("");

      reload();

      if (onSelect && uploaded.image) {
        onSelect(uploaded);

        return;
      }

      setSelected(uploaded);

      setAlt(uploaded.image?.alt ?? "");

      setCaption(
        uploaded.image?.caption ?? "",
      );

      setNotice({
        kind: "success",

        message: "Image uploaded successfully.",
      });
    });
  }

  /* -----------------------------------------------------
     IMAGE METADATA EDITING
  ----------------------------------------------------- */

  function saveMetadata(
    event: FormEvent<HTMLFormElement>,
  ): void {
    event.preventDefault();

    if (
      !selected ||
      !selected.image ||
      !canManage
    ) {
      return;
    }

    const item = selected;

    void runOperation("save", async () => {
      const updated = await updateMedia(
        item.id,

        {
          expectedVersion: item.revision,

          alt: alt.trim() || null,

          caption: caption.trim() || null,
        },
      );

      setSelected(updated);

      reload();

      setNotice({
        kind: "success",

        message: "Image details saved.",
      });
    });
  }

  /* -----------------------------------------------------
     PENDING UPLOAD RECOVERY
  ----------------------------------------------------- */

  function recover(
    id: string,
  ): void {
    if (!canManage) {
      return;
    }

    void runOperation(
      `recover:${id}`,

      async () => {
        await recoverMedia(id);

        setPage(1);

        reload();

        setNotice({
          kind: "success",

          message: "Image recovered successfully.",
        });
      },
    );
  }

  /* =====================================================
     MEDIA LIBRARY INTERFACE
  ===================================================== */

  return (
    <section className={styles.library}>
      <header className={styles.header}>
        <div>
          {pickerMode ? (
            <h2>Select image</h2>
          ) : (
            <h1>Media Library</h1>
          )}

          {canManage && (
            <p>JPEG, PNG or WebP. Up to 2 MB per image.</p>
          )}
        </div>

        {canManage && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFile}
              hidden
            />

            <Button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                fileInput.current?.click()
              }
              className={styles.primaryButton}
            >
              <Upload size={17} aria-hidden="true" />

              {busy === "upload"
                ? "Uploading..."
                : "Upload image"}
            </Button>
          </>
        )}
      </header>

      {canManage && !pickerMode && (
        <div
          className={styles.tabs}
          aria-label="Media views"
        >
          <button
            type="button"
            aria-pressed={mode === "ready"}
            onClick={() => changeMode("ready")}
            disabled={busy !== null}
          >
            Images
          </button>

          <button
            type="button"
            aria-pressed={mode === "pending"}
            onClick={() => changeMode("pending")}
            disabled={busy !== null}
          >
            Pending uploads
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        {mode === "ready" && (
          <form
            className={styles.search}
            onSubmit={submitSearch}
          >
            <div className={styles.searchInput}>
              <Search
                size={18}
                aria-hidden="true"
              />

              <input
                type="search"
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                maxLength={80}
                placeholder="Search images..."
                aria-label="Search by alt text or caption"
              />
            </div>

            <Button
              type="submit"
              className={styles.secondaryButton}
            >
              Search
            </Button>
          </form>
        )}

        <span className={styles.count}>
          {current && current.kind !== "error"
            ? `${total} ${mode === "ready" ? "images" : "pending uploads"}`
            : ""}
        </span>

        <Button
          type="button"
          className={styles.secondaryButton}
          onClick={reload}
          disabled={busy !== null}
          aria-label="Refresh media library"
        >
          <RefreshCw
            size={16}
            aria-hidden="true"
          />

          Refresh
        </Button>
      </div>

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={
            notice.kind === "error"
              ? styles.errorNotice
              : styles.successNotice
          }
        >
          {notice.message}
        </div>
      )}

      {!current && (
        <div
          role="status"
          className={styles.emptyState}
        >
          Loading media...
        </div>
      )}

      {current?.kind === "error" && (
        <div
          role="alert"
          className={styles.emptyState}
        >
          <p>{current.message}</p>

          <Button
            type="button"
            onClick={reload}
            className={styles.secondaryButton}
          >
            Retry
          </Button>
        </div>
      )}

      {current?.kind === "ready" && (
        <div className={styles.content}>
          <div className={styles.gallery}>
            {current.items.length === 0 ? (
              <div className={styles.emptyState}>
                <ImageOff
                  size={32}
                  aria-hidden="true"
                />

                <p>No images found.</p>
              </div>
            ) : (
              <div className={styles.grid}>
                {current.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.mediaCard}
                    data-selected={selected?.id === item.id}
                    disabled={
                      busy !== null ||
                      (pickerMode && !item.image)
                    }
                    onClick={() => openImage(item)}
                    aria-label={
                      (pickerMode ? "Select " : "View ") +
                      imageTitle(item)
                    }
                  >
                    <MediaPreview
                      image={item.image}
                    />

                    <div className={styles.cardDetails}>
                      <strong>
                        {imageTitle(item)}
                      </strong>

                      {item.image?.width &&
                      item.image.height ? (
                        <span>
                          {item.image.width} ×{" "}
                          {item.image.height}
                        </span>
                      ) : (
                        <span>
                          {item.image
                            ? "Image"
                            : "Unavailable"}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selected && !pickerMode && (
            <aside
              className={styles.details}
              aria-label="Selected image details"
            >
              <div className={styles.detailsHeader}>
                <h2>Image details</h2>

                <button
                  type="button"
                  className={styles.iconButton}
                  disabled={busy !== null}
                  onClick={() => setSelected(null)}
                  aria-label="Close image details"
                >
                  <X
                    size={19}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <MediaPreview
                image={selected.image}
              />

              <dl className={styles.metadata}>
                <dt>Media ID</dt>
                <dd>{selected.id}</dd>

                <dt>Revision</dt>
                <dd>{selected.revision}</dd>

                {selected.image?.width &&
                  selected.image.height && (
                    <>
                      <dt>Dimensions</dt>
                      <dd>
                        {selected.image.width} ×{" "}
                        {selected.image.height}
                      </dd>
                    </>
                  )}
              </dl>

              <form
                className={styles.editForm}
                onSubmit={saveMetadata}
              >
                <label>
                  Alt text

                  <input
                    value={alt}
                    maxLength={250}
                    readOnly={!canManage}
                    disabled={busy !== null}
                    onChange={(event) =>
                      setAlt(event.target.value)
                    }
                  />
                </label>

                <label>
                  Caption

                  <textarea
                    value={caption}
                    maxLength={500}
                    rows={3}
                    readOnly={!canManage}
                    disabled={busy !== null}
                    onChange={(event) =>
                      setCaption(event.target.value)
                    }
                  />
                </label>

                {canManage && (
                  <Button
                    type="submit"
                    disabled={
                      busy !== null ||
                      !selected.image
                    }
                    className={styles.primaryButton}
                  >
                    {busy === "save"
                      ? "Saving..."
                      : "Save changes"}
                  </Button>
                )}
              </form>
            </aside>
          )}
        </div>
      )}

      {current?.kind === "pending" && (
        <div className={styles.pendingList}>
          {current.items.length === 0 ? (
            <div className={styles.emptyState}>
              No pending uploads.
            </div>
          ) : (
            current.items.map((item) => (
              <div
                key={item.id}
                className={styles.pendingRow}
              >
                <div>
                  <strong>{item.id}</strong>

                  <p>
                    {item.mime} · {formatBytes(item.bytes)}
                  </p>

                  <p>
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>

                <Button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={busy !== null}
                  onClick={() => recover(item.id)}
                >
                  {busy === `recover:${item.id}`
                    ? "Recovering..."
                    : "Recover"}
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {current && current.kind !== "error" && (
        <footer className={styles.pagination}>
          <Button
            type="button"
            className={styles.secondaryButton}
            disabled={
              page <= 1 ||
              busy !== null
            }
            onClick={() => {
              setPage((value) =>
                Math.max(1, value - 1),
              );
            }}
            aria-label="Previous page"
          >
            <ChevronLeft
              size={18}
              aria-hidden="true"
            />
          </Button>

          <span>
            Page {page} of {pageCount}
          </span>

          <Button
            type="button"
            className={styles.secondaryButton}
            disabled={
              page >= pageCount ||
              busy !== null
            }
            onClick={() => {
              setPage((value) => value + 1);
            }}
            aria-label="Next page"
          >
            <ChevronRight
              size={18}
              aria-hidden="true"
            />
          </Button>
        </footer>
      )}
    </section>
  );
}
