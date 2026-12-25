import type { ReactNode } from "react";

import type { RichText as RichTextDocument } from "@/lib/public/contract";

type Props = {
  document: RichTextDocument;
  className?: string;
};

export function RichText({ document, className }: Props) {
  return (
    <div className={className}>
      {document.content.map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>
          {paragraph.content.map((node, nodeIndex) => {
            let content: ReactNode = node.text;

            for (const mark of node.marks ?? []) {
              switch (mark.type) {
                case "bold":
                  content = <strong>{content}</strong>;
                  break;

                case "italic":
                  content = <em>{content}</em>;
                  break;

                case "strike":
                  content = <s>{content}</s>;
                  break;
              }
            }

            return <span key={nodeIndex}>{content}</span>;
          })}
        </p>
      ))}
    </div>
  );
}