import * as React from "react";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { whatsappLink } from "@/lib/whatsapp";

/** Click-to-chat link for any phone number (FR-17.3), optionally with a prefilled message (FR-18.2). */
export function WhatsAppLink({
  phone,
  message,
  children,
  variant = "text",
  className,
}: {
  phone: string;
  message?: string;
  children?: React.ReactNode;
  variant?: "text" | "button";
  className?: string;
}) {
  return (
    <a
      href={whatsappLink(phone, message)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1.5 font-medium whitespace-nowrap",
        variant === "text" && "text-success hover:underline",
        variant === "button" &&
          "h-8 rounded-lg border border-success/30 bg-success-50 px-3 text-sm text-success hover:bg-success/10",
        className,
      )}
    >
      <MessageCircle className="size-4 shrink-0" aria-hidden />
      {children ?? phone}
    </a>
  );
}
