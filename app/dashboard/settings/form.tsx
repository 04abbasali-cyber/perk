"use client";

import { startTransition, useActionState, useState } from "react";
import { saveSettings, type SettingsState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Card, CardTitle } from "@/components/ui/card";
import { CardDesigner } from "@/components/card-designer/designer";
import type { CardDesign } from "@/lib/card-design";
import { LogoInput } from "@/components/logo-input";
import type { CardPattern, RewardTier, StampLook, StampStyle } from "@/lib/db/schema";
import { MAX_BONUS_TIERS } from "@/lib/validation/shop";

type ShopSettings = {
  name: string;
  brandColor: string;
  stampsRequired: number;
  rewardText: string;
  rewardTiers: RewardTier[];
  stampStyle: StampStyle;
  pattern: CardPattern;
  stampLook: StampLook;
  stampColor: string | null;
  coverUrl: string | null;
  welcomeStamps: number;
  stampMode: "barista" | "customer";
  customerScanCooldownMin: number;
  logoUrl: string | null;
  nearbyAlerts: boolean;
  coordinates: string;
  nearbyText: string;
};

export function SettingsForm({ shop }: { shop: ShopSettings }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  const [design, setDesign] = useState<CardDesign>({ name: shop.name, brandColor: shop.brandColor, stampStyle: shop.stampStyle, pattern: shop.pattern, stampLook: shop.stampLook, stampColor: shop.stampColor, stampsRequired: shop.stampsRequired, rewardText: shop.rewardText, welcomeStamps: shop.welcomeStamps });
  // Photo behind the stamps: the saved one, a local preview of a new pick, or removed.
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  const coverShown = coverPreview ?? (coverRemoved ? null : shop.coverUrl);
  const stamps = design.stampsRequired;
  const [tiers, setTiers] = useState<RewardTier[]>(shop.rewardTiers);
  const [mode, setMode] = useState(shop.stampMode);
  const [nearby, setNearby] = useState(shop.nearbyAlerts);
  const e = state.errors ?? {};

  const updateTier = (i: number, patch: Partial<RewardTier>) => setTiers((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const addTier = () => setTiers((ts) => [...ts, { stamps: Math.max(1, Math.floor(stamps / 2)), reward: "Free coffee" }]);
  const removeTier = (i: number) => setTiers((ts) => ts.filter((_, j) => j !== i));

  return (
    // Submitted by hand so React doesn't reset the form after saving (a reset puts every field back
    // to its first-render value, which unticks checkboxes and reverts inputs on screen).
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-6"
    >
      <Card className="space-y-6">
        <div>
          <CardTitle>Your card</CardTitle>
          <p className="mt-1 text-sm text-ink-muted">Changes reach every customer&rsquo;s card the next time their wallet refreshes. Raising the stamp count keeps everyone&rsquo;s progress; lowering it clamps cards already past the new total.</p>
        </div>
        <CardDesigner
          value={design}
          onChange={setDesign}
          errors={e}
          logoUrl={shop.logoUrl}
          coverUrl={coverShown}
          milestones={tiers.map((t) => t.stamps)}
          hiddenInputs
          photoSlot={
            <div className="space-y-2 rounded-2xl border border-dashed border-line bg-paper p-3.5">
              <input type="hidden" name="removeCover" value={coverRemoved && !coverPreview ? "1" : ""} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ink">Or use a photo</p>
                  <p className="text-xs text-ink-muted">Your shopfront, your counter, your best latte. It goes behind the stamps.</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer rounded-full bg-accent-soft px-4 py-2 text-sm font-medium text-accent-strong hover:brightness-95">
                    {coverShown ? "Change photo" : "Add a photo"}
                    <input
                      type="file"
                      name="cover"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="sr-only"
                      onChange={(ev) => {
                        const f = ev.target.files?.[0];
                        if (!f) return;
                        if (f.size > 8 * 1024 * 1024) { ev.target.value = ""; alert("That photo is over 8 MB. Try a smaller one."); return; }
                        setCoverPreview(URL.createObjectURL(f));
                        setCoverRemoved(false);
                      }}
                    />
                  </label>
                  {coverShown && (
                    <button
                      type="button"
                      className="rounded-full px-3 py-2 text-sm text-ink-soft hover:text-ink"
                      onClick={(ev) => {
                        const input = ev.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[name="cover"]');
                        if (input) input.value = "";
                        setCoverPreview(null);
                        setCoverRemoved(true);
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              {e.cover && <p className="text-sm text-danger">{e.cover}</p>}
              {coverShown && design.stampLook !== "floating" && <p className="text-xs text-ink-muted">Tip: the Bold stamp style shows off more of your photo.</p>}
            </div>
          }
        >
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">Logo</p>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shop.logoUrl && <img src={shop.logoUrl} alt="" className="h-11 w-11 rounded-lg border border-line bg-white object-contain" />}
              <LogoInput />
            </div>
            {e.logo ? <p className="text-sm text-danger">{e.logo}</p> : <p className="text-sm text-ink-muted">{shop.logoUrl ? "Upload to replace the current logo." : "Square PNG or SVG. Without one, your initials go on the card."}</p>}
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-ink">Bonus rewards along the way</p>
              <p className="text-sm text-ink-muted">Optional. For example a free coffee at 5 stamps on a 10-stamp card that ends with a gelato. The card keeps counting after a bonus.</p>
            </div>
            <input type="hidden" name="rewardTiers" value={JSON.stringify(tiers)} />
            {tiers.map((t, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-cream/60 p-3 sm:flex-nowrap">
                <span className="text-sm text-ink-soft">At</span>
                <div className="w-24 shrink-0">
                  <Select aria-label="Stamps for this bonus" value={t.stamps} onChange={(ev) => updateTier(i, { stamps: Number(ev.target.value) })}>
                    {Array.from({ length: stamps - 1 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </div>
                <span className="text-sm text-ink-soft">stamps:</span>
                <div className="min-w-40 flex-1"><Input aria-label="Bonus reward" value={t.reward} onChange={(ev) => updateTier(i, { reward: ev.target.value })} placeholder="Free coffee" /></div>
                <Button type="button" variant="ghost" size="sm" onClick={() => removeTier(i)} aria-label="Remove bonus reward">Remove</Button>
              </div>
            ))}
            {e.rewardTiers && <p className="text-sm text-danger">{e.rewardTiers}</p>}
            {tiers.length < MAX_BONUS_TIERS && (
              <Button type="button" variant="secondary" size="sm" onClick={addTier}>+ Add a bonus reward</Button>
            )}
          </div>
        </CardDesigner>
      </Card>

      <Card className="space-y-5">
        <CardTitle>Stamping</CardTitle>
        <Field label="How stamps are added" htmlFor="stampMode" error={e.stampMode}>
          <Select id="stampMode" name="stampMode" value={mode} onChange={(ev) => setMode(ev.target.value as "barista" | "customer")}>
            <option value="barista">Baristas scan the customer&rsquo;s card (recommended)</option>
            <option value="customer">Customers scan a QR at the counter</option>
          </Select>
        </Field>
        <Field label="Cooldown between customer self-stamps" htmlFor="customerScanCooldownMin" error={e.customerScanCooldownMin} hint={mode === "barista" ? "Only used in customer-scan mode." : undefined}>
          <Select id="customerScanCooldownMin" name="customerScanCooldownMin" defaultValue={shop.customerScanCooldownMin}>
            {[5, 10, 15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m >= 60 ? `${m / 60} hour${m > 60 ? "s" : ""}` : `${m} minutes`}</option>)}
          </Select>
        </Field>
      </Card>

      <Card className="space-y-5">
        <div>
          <CardTitle>Nearby reminder</CardTitle>
          <p className="mt-1 text-sm text-ink-muted">Off unless you turn it on. When a customer walks near your shop, their phone can show the card. On iPhone it&rsquo;s a quiet suggestion on the lock screen; on Android it&rsquo;s a notification, if they&rsquo;ve allowed nearby passes. The phone decides the distance and how often.</p>
        </div>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="nearbyAlerts" checked={nearby} onChange={(ev) => setNearby(ev.target.checked)} className="mt-1 h-4 w-4 accent-[var(--accent)]" />
          <span>
            <span className="block text-sm font-medium">Remind customers when they&rsquo;re nearby</span>
            <span className="block text-sm text-ink-muted">Updates every card the next time it refreshes.</span>
          </span>
        </label>
        <Field label="Shop location" htmlFor="coordinates" error={e.coordinates} hint="In Google Maps, right-click your shop and click the numbers at the top to copy them.">
          <Input id="coordinates" name="coordinates" defaultValue={shop.coordinates} placeholder="43.6532, -79.3832" inputMode="decimal" />
        </Field>
        <Field label="iPhone lock-screen message (optional)" htmlFor="nearbyText" error={e.nearbyText} hint="Leave blank to show how many stamps they have left.">
          <Input id="nearbyText" name="nearbyText" defaultValue={shop.nearbyText} maxLength={80} placeholder="Fresh croissants until 11." />
        </Field>
      </Card>

      <div className="flex items-center gap-4">
        <Button type="submit" size="lg" loading={pending}>Save changes</Button>
        {state.ok && <p className="text-sm text-ok">Saved.</p>}
      </div>
    </form>
  );
}
