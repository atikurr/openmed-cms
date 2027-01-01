
"use client";

import { useState } from "react";

import {
  ImagePlus,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import type {
  MediaImage,
  MediaItem,
} from "@/lib/media-contract";

import {
  MediaLibrary,
  MediaPreview,
} from "./media-library";

import styles from "./media-library.module.scss";

type Props = {
  value: string | null;

  image?: MediaImage | null;

  canUpload?: boolean;

  onChange: (
    id: string | null,

    image: MediaImage | null,
  ) => void;
};

/* =========================================================
   REUSABLE CMS IMAGE SELECTOR
========================================================= */

export function MediaPicker({
  value,
  image = null,
  canUpload = false,
  onChange,
}: Props) {
  const [open, setOpen] =
    useState(false);

  function selectImage(
    item: MediaItem,
  ): void {
    if (!item.image) {
      return;
    }

    onChange(
      item.id,

      item.image,
    );

    setOpen(false);
  }

  return (
    <div className={styles.picker}>
      {value && image && (
        <div className={styles.pickerPreview}>
          <MediaPreview image={image} />
        </div>
      )}

      {value && !image && (
        <p>Featured image selected.</p>
      )}

      <div className={styles.pickerActions}>
        <Button
          type="button"
          className={styles.secondaryButton}
          aria-expanded={open}
          onClick={() =>
            setOpen((current) => !current)
          }
        >
          <ImagePlus
            size={17}
            aria-hidden="true"
          />

          {open
            ? "Close library"
            : value
              ? "Change image"
              : "Select image"}
        </Button>

        {value && (
          <Button
            type="button"
            className={styles.secondaryButton}
            onClick={() => {
              onChange(null, null);

              setOpen(false);
            }}
          >
            <X
              size={16}
              aria-hidden="true"
            />

            Remove selection
          </Button>
        )}
      </div>

      {open && (
        <section
          className={styles.pickerPanel}
          aria-label="Select a media library image"
        >
          <MediaLibrary
            canManage={canUpload}
            onSelect={selectImage}
          />
        </section>
      )}
    </div>
  );
}
