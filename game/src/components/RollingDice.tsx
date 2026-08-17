import { motion } from "motion/react";
import type { Die } from "../game/types";
import { DicePips } from "./DicePips";

export function RollingDice({ dice }: { dice: Die[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dice.map((d, i) => (
        <motion.div
          key={d.id}
          layout
          layoutId={d.id}
          initial={{ opacity: 0, y: -32, rotate: -220, scale: 0.3 }}
          animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
          transition={{ delay: i * 0.11, type: "spring", stiffness: 220, damping: 16 }}
        >
          <DicePips face={d.face} tone={d.special ? "special" : "default"} />
        </motion.div>
      ))}
    </div>
  );
}
