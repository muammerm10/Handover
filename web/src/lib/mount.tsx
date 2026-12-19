import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/index.css";

/** Her sayfanın ortak sarmalayıcısı. reducedMotion="user": sistem ayarına uyar. */
export function mount(app: ReactNode) {
  createRoot(document.getElementById("root")!).render(
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={80}>
        {app}
        <Toaster position="top-center" richColors />
      </TooltipProvider>
    </MotionConfig>,
  );
}
