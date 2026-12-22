import type { ReactNode } from "react";
import type { PublicShop } from "@/lib/db/queries/shops";
import { readableOn } from "@/lib/color";
import { CafeMark } from "@/components/stamp-card";

export function ShopHeader({ shop, subtitle }: { shop: PublicShop; subtitle?: string }) {
  return (
    <header className="flex items-center gap-3.5">
      <span className="grid h-[52px] w-[52px] flex-none place-items-center overflow-hidden rounded-[14px]" style={{ background: shop.logoUrl ? "#fff" : shop.brandColor }}>
        <CafeMark shop={shop} round={!!shop.logoUrl} className={shop.logoUrl ? "h-[52px]" : "h-[38px]"} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-lg font-semibold leading-tight tracking-[-0.01em]">{shop.name}</p>
        {subtitle && <p className="text-[13px] tracking-[0.01em] text-ink-muted">{subtitle}</p>}
      </div>
    </header>
  );
}

/**
 * A page with one thing to do (open a card, read a notice): the top edge of the café's card, with the
 * message on a sheet over it. It gives nothing away about the card itself.
 */
export function CardSheet({ shop, children, footer }: { shop: PublicShop; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-1 flex-col px-5 pb-8 pt-8">
      <div className="flex items-center gap-2.5 rounded-t-[20px] px-4 pb-10 pt-3.5" style={{ background: shop.brandColor, color: readableOn(shop.brandColor) }}>
        <CafeMark shop={shop} />
        <p className="truncate text-[17px] font-medium">{shop.name}</p>
      </div>
      <section className="relative -mt-6 rounded-[24px] border border-line bg-paper p-6 shadow-[0_24px_40px_-28px_rgba(24,41,31,0.45)]">{children}</section>
      {footer && <div className="mt-6 text-center text-sm text-ink-muted">{footer}</div>}
    </main>
  );
}

export const SHEET_TITLE = "text-[26px] leading-[1.12] [text-wrap:balance]";
export const SHEET_TEXT = "mt-2.5 text-[15px] leading-[1.55] text-ink-soft [text-wrap:pretty]";
