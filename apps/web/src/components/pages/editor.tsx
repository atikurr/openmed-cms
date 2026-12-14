"use client";

import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import Italic from "@tiptap/extension-italic";
import Paragraph from "@tiptap/extension-paragraph";
import Strike from "@tiptap/extension-strike";
import Text from "@tiptap/extension-text";
import { Placeholder, UndoRedo } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect } from "react";
import { Button } from "../ui/button";
import type { DocumentBody } from "./contract";
import styles from "./editor.module.scss";

export function Editor({
  initial,
  disabled,
  onChange,
}: {
  initial?: DocumentBody;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      Document,
      Paragraph,
      Text,
      Bold,
      Italic,
      Strike,
      UndoRedo,
      Placeholder.configure({ placeholder: "Write your page content…" }),
    ],
    content: initial,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Page content",
        "aria-multiline": "true",
      },
      handleDrop: () => true,
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain");
        if (text && text.length <= 48000)
          view.dispatch(view.state.tr.insertText(text.replace(/\s+/g, " ")));
        return true;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON()),
  });
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  if (!editor) return <p role="status">Loading editor…</p>;
  return (
    <div className={styles.editor}>
      <div
        role="group"
        aria-label="Text formatting"
        className="flex flex-wrap gap-2"
      >
        {(["bold", "italic", "strike"] as const).map((mark) => (
          <Button
            key={mark}
            disabled={disabled}
            aria-pressed={editor.isActive(mark)}
            onClick={() => editor.chain().focus().toggleMark(mark).run()}
          >
            {mark}
          </Button>
        ))}
        <Button
          disabled={disabled || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          Undo
        </Button>
        <Button
          disabled={disabled || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          Redo
        </Button>
        <Button
          disabled={disabled}
          onClick={() => editor.chain().focus().unsetAllMarks().run()}
        >
          Clear formatting
        </Button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
