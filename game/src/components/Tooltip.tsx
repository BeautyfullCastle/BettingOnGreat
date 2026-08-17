import { useState, type ReactNode } from "react";
import clsx from "clsx";

interface Props {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  side?: "top" | "bottom";
}

export function Tooltip({ label, children, className, side = "top" }: Props) {
  const [show, setShow] = useState(false);

  return (
    <span
      className={clsx("relative inline-flex", className)}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      {children}
      {show && (
        <span
          role="tooltip"
          className={clsx(
            "pointer-events-none absolute left-1/2 z-50 w-max max-w-[190px] -translate-x-1/2 rounded-md border border-white/15 bg-black/95 px-2 py-1.5 text-[10px] font-normal leading-snug text-white/90 shadow-lg",
            side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          {label}
        </span>
      )}
    </span>
  );
}
