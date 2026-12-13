import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function Button({
  className,
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg text-sm font-medium enabled:cursor-pointer disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    />
  );
}
