"use client";

import { Toaster as Sonner, toast } from "sonner";

/** Toast host, mounted once in the root layout. Call `toast.success(...)` anywhere on the client. */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      toastOptions={{ classNames: { toast: "font-sans rounded-xl border-line" } }}
    />
  );
}

export { toast };
