import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export default function Modal({ open, onClose, title, description, children, wide }:
  { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className={cn("mobile-dialog fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[94vw] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-primary/30 bg-popover p-5 shadow-cyan", wide ? "max-w-2xl" : "max-w-lg")}>
          <Dialog.Close className="absolute right-3 top-3 grid place-items-center rounded-full hover:bg-muted" aria-label="Close"><X size={18} /></Dialog.Close>
          <Dialog.Title className="pr-8 text-xl text-glow">{title}</Dialog.Title>
          <Dialog.Description className={description ? "text-xs text-muted-foreground" : "sr-only"}>{description ?? title}</Dialog.Description>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
