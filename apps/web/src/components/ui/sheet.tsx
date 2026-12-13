"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "./button";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;

export function SheetContent({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
      <Dialog.Content className={className} aria-describedby={undefined}>
        <Dialog.Title className="sr-only">Dashboard navigation</Dialog.Title>
        <Dialog.Close asChild>
          <Button
            aria-label="Close navigation"
            className="absolute right-2 top-3 text-white"
          >
            <X size={20} />
          </Button>
        </Dialog.Close>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
