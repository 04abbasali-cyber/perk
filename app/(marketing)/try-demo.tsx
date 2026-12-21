import { Qr } from "@/components/qr";
import { APP_URL, DEMO_SHOP_SLUG } from "@/lib/site";

/**
 * "Hold one": a real card from Maple & Bean, our pretend café. On a computer the stand carries a live QR
 * for the phone's camera; on a phone it's one tap.
 */
export function TryDemo() {
  if (!DEMO_SHOP_SLUG) return null;
  const addPath = `/${DEMO_SHOP_SLUG}/add`;
  return (
    <section className="pl-section pl-try" id="try" aria-labelledby="try-title">
      <div className="pl-section-head pl-try-head">
        <p className="pl-try-kicker">Try the live demo</p>
        <h2 id="try-title" className="pl-h2">Don&rsquo;t take our word for it. <em>Hold one.</em></h2>
        <p className="pl-sub">Get a real card from Maple &amp; Bean, our pretend caf&eacute;, just as your customers would. Then play barista and watch your lock screen.</p>
      </div>

      <div className="pl-try-grid">
        <div className="pl-try-left">
          <h3 className="pl-try-welcome">Welcome to Maple &amp; Bean.</h3>
          <p className="pl-try-intro">You&rsquo;ve just ordered a flat white, and there&rsquo;s a little stand by the till. The card you get comes with a button that plays barista, so you can stamp it yourself and feel your phone buzz.</p>

          <div className="pl-try-mobile">
            <a href={addPath} className="pl-btn">Add the demo card</a>
            <p className="pl-try-note">No sign-up, no email. Delete it from your wallet whenever you like.</p>
          </div>
        </div>

        <div className="pl-try-stand" aria-label="Demo counter stand">
          <div className="pl-try-qr"><Qr value={`${APP_URL}${addPath}`} size={164} label="QR code for the Maple & Bean demo card" /></div>
          <div className="pl-try-stand-copy">
            <span className="pl-try-chip">Scan me</span>
            <p className="pl-try-stand-title">Scan to join Maple &amp; Bean</p>
            <p className="pl-try-stand-hint">Point your phone&rsquo;s camera here.</p>
            <p className="pl-try-stand-fine">No sign-up, no email.</p>
          </div>
        </div>
      </div>

      <ol className="pl-try-strip">
        <li>
          <span className="pl-try-desk">Scan the stand</span>
          <span className="pl-try-mob">Tap &ldquo;Add the demo card&rdquo;</span>
        </li>
        <li>Add it to Apple or Google Wallet</li>
        <li>Stamp it yourself, then lock your phone</li>
      </ol>
    </section>
  );
}
