import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { StampCard } from "@/components/stamp-card";
import { PRESETS, presetDesign } from "@/lib/card-design";

/** Example cards behind the sign-in pages: what an owner is here for. Front card last. */
const FAN = [
  { key: "night", at: "left-[4%] top-[9%] -rotate-[7deg]" },
  { key: "petit", at: "left-[30%] top-[35%] rotate-[5deg]" },
  { key: "maple", at: "left-[10%] top-[62%] -rotate-[3deg]" },
];

/** Sign-in and account pages: one short message on paper, with a few finished cards beside it on wide screens. */
export function AuthShell({ title, lede, children }: { title: string; lede: ReactNode; children?: ReactNode }) {
  return (
    <main className="grid flex-1 lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-5 pb-12 pt-6 sm:px-10">
        <Link href="/" aria-label="Punchline home" className="w-fit"><BrandLogo size="sm" /></Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">
          <h1 className="text-[clamp(2.2rem,8vw,3rem)] leading-[1.03] text-accent [text-wrap:balance]">{title}</h1>
          <div className="mt-3 text-[17px] leading-[1.5] text-ink-soft [text-wrap:pretty]">{lede}</div>
          {children && <div className="mt-8">{children}</div>}
        </div>
      </div>
      <div aria-hidden className="relative m-3 hidden overflow-hidden rounded-[28px] bg-accent lg:block">
        {FAN.map(({ key, at }) => (
          <div key={key} className={`absolute w-[min(62%,380px)] ${at}`}>
            <StampCard shop={{ ...presetDesign(key)!, name: PRESETS[key].name }} stamps={PRESETS[key].demoStamps} />
          </div>
        ))}
      </div>
    </main>
  );
}
