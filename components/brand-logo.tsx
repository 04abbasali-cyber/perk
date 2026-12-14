import { PunchlineMark } from "@/components/punchline-mark";
import { PRODUCT_NAME } from "@/lib/site";

/** Mark + serif wordmark, in bottle green. Use wherever the old Perk lockup sat. */
export function BrandLogo({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" }) {
  return (
    <span className={`inline-flex items-center gap-2 text-accent ${className}`}>
      <PunchlineMark className={size === "sm" ? "h-auto w-6" : "h-auto w-7"} />
      <span className={`font-heading font-semibold tracking-tight ${size === "sm" ? "text-lg" : "text-xl"}`}>{PRODUCT_NAME}</span>
    </span>
  );
}
