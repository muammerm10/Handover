import { motion } from "motion/react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { L } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type CellColor = "ok" | "late" | "bad" | "none" | "pending";

export interface Cell {
  index: number;
  color: CellColor;
  word: string;
  detail?: string;
}

const colors: Record<CellColor, string> = {
  ok: "bg-emerald-600 text-white",
  late: "bg-amber-400 text-amber-950",
  bad: "bg-red-600 text-white",
  none: "bg-zinc-300 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
  pending: "bg-emerald-600/30 text-emerald-950 dark:text-emerald-100",
};

/**
 * Zaman çizgisi: her saniye bir kare. Kare, mührü zincire düşünce belirir; kod ekranı
 * denetimi bitince son rengine döner. Kesilen kare kısa bir sarsıntıyla kendini gösterir.
 */
export function Timeline({
  cells,
  active,
  onSelect,
  size = "md",
  stagger = 0,
}: {
  cells: Cell[];
  active?: number | null;
  onSelect?: (index: number) => void;
  size?: "sm" | "md";
  /** Kareler arası gecikme (sn). 0: kare geldiği an belirir (canlı görünüm). */
  stagger?: number;
}) {
  return (
    <div
      className={cn(
        "grid gap-1.5",
        size === "md" ? "grid-cols-[repeat(auto-fill,minmax(76px,1fr))]" : "grid-cols-[repeat(auto-fill,minmax(54px,1fr))]",
      )}
    >
      {cells.map((cell) => {
        const delay = cell.index * stagger;
        const body = (
          <motion.button
            type="button"
            // Renk değişince kare yeniden doğar: "denetleniyor" → son renk geçişi görünür olur.
            key={`${cell.index}-${cell.color}`}
            initial={{ opacity: 0, scale: 0.3, y: 14, rotate: -10 }}
            animate={
              cell.color === "bad"
                ? { opacity: 1, scale: 1, y: 0, rotate: 0, x: [0, -6, 6, -4, 4, 0] }
                : { opacity: 1, scale: 1, y: 0, rotate: 0 }
            }
            transition={{
              type: "spring",
              stiffness: 520,
              damping: 22,
              delay,
              x: { duration: 0.45, delay: delay + 0.2 },
            }}
            whileHover={onSelect ? { y: -2 } : undefined}
            onClick={() => onSelect?.(cell.index)}
            className={cn(
              "flex flex-col items-center justify-center rounded-md border-2 border-ink outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              size === "md" ? "h-14" : "h-10",
              colors[cell.color],
              cell.color === "pending" && "animate-pulse",
              active === cell.index && "ring-2 ring-foreground ring-offset-2 ring-offset-card",
              onSelect ? "cursor-pointer" : "cursor-default",
            )}
          >
            <span className={cn("font-semibold leading-none", size === "md" ? "text-sm" : "text-xs")}>
              {cell.index + 1}
              <span className="font-normal opacity-80">{L(". sn", " s")}</span>
            </span>
            {size === "md" && <span className="mt-1 font-mono text-[10px] leading-none opacity-90">{cell.word}</span>}
          </motion.button>
        );
        if (!cell.detail) return body;
        return (
          <Tooltip key={`${cell.index}-${cell.color}`}>
            <TooltipTrigger asChild>{body}</TooltipTrigger>
            <TooltipContent className="max-w-xs text-pretty">{cell.detail}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function Legend() {
  const items: [CellColor, string, string][] = [
    ["ok", L("Yeşil", "Green"), L("tutuyor ve kod ekranı görünüyor: o anda çekildi", "matches and the code screen is visible: recorded live")],
    ["late", L("Sarı", "Yellow"), L("tutuyor ama o saniye kanıtsız", "matches but that second is unproven")],
    ["bad", L("Kırmızı", "Red"), L("kesilmiş, değiştirilmiş ya da sahte kod", "cut, changed or a fake code")],
    ["none", L("Gri", "Grey"), L("mühür eksik", "seal missing")],
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
      {items.map(([color, name, text]) => (
        <li key={color} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-[3px]", colors[color].split(" ")[0])} />
          <span className="font-medium text-foreground">{name}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}
