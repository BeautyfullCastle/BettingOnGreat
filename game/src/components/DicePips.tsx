import clsx from "clsx";
import type { DiceFace } from "../game/types";

const PIP_LAYOUT: Record<DiceFace, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function DicePips({
  face,
  size = "md",
  tone = "default",
}: {
  face: DiceFace;
  size?: "sm" | "md" | "lg";
  tone?: "default" | "special";
}) {
  const active = new Set(PIP_LAYOUT[face]);
  const dims = size === "sm" ? "w-6 h-6" : size === "lg" ? "w-11 h-11" : "w-8 h-8";
  const pipSize = size === "sm" ? "w-1 h-1" : size === "lg" ? "w-2 h-2" : "w-1.5 h-1.5";

  return (
    <div
      className={clsx(
        dims,
        "grid grid-cols-3 grid-rows-3 gap-0.5 rounded-md border p-1 shadow-sm",
        tone === "special"
          ? "border-(--color-grade-legend)/70 bg-(--color-grade-legend)/10"
          : "border-white/15 bg-white/5",
      )}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span
          key={i}
          className={clsx(
            "self-center justify-self-center rounded-full",
            pipSize,
            active.has(i) ? (tone === "special" ? "bg-(--color-grade-legend)" : "bg-white") : "bg-transparent",
          )}
        />
      ))}
    </div>
  );
}
