import type { ReactNode } from "react";
export { inputCls, btnCls, Err } from "@/components/AuthShell";

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className="mb-1 block text-xs text-muted-foreground">{label}</span>{children}</label>
);
export const ghostBtn = "min-h-[44px] rounded-md border border-input px-4 text-sm hover:border-primary disabled:opacity-50";
export const dangerBtn = "min-h-[44px] rounded-md border border-destructive/50 px-4 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50";
