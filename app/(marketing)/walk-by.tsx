import { CupGlyph } from "./wallet-card";
/**
 * "A walk past the café": a little street map where a regular walks by, gets the optional nearby
 * reminder, steps in, gets stamped, and earns the free drink. Server-rendered in its final state so it
 * reads fine without motion; landing-motion.tsx scrubs the walk with the scroll.
 */
export function WalkBy() {
  return (
    <div className="pl-walk" data-walk>
      <svg className="pl-walk-map" viewBox="0 0 1000 440" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <defs>
          <pattern id="pl-walk-grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.3" fill="rgba(31,77,58,0.12)" />
          </pattern>
        </defs>
        <rect width="1000" height="440" fill="url(#pl-walk-grid)" />
        {/* Blocks */}
        <g fill="#e6dcc9">
          <rect x="-20" y="40" width="190" height="200" rx="16" />
          <rect x="190" y="40" width="150" height="200" rx="16" />
          <rect x="360" y="40" width="160" height="200" rx="16" />
          <rect x="800" y="40" width="240" height="200" rx="16" />
          <rect x="-20" y="360" width="300" height="120" rx="16" />
          <rect x="300" y="360" width="400" height="120" rx="16" />
          <rect x="800" y="360" width="240" height="120" rx="16" />
        </g>
        <rect x="190" y="40" width="150" height="200" rx="16" fill="#d9e3d3" />
        <g fill="#c5d4bf">
          <circle cx="230" cy="90" r="18" /><circle cx="292" cy="120" r="24" /><circle cx="240" cy="180" r="20" /><circle cx="305" cy="200" r="14" />
        </g>
        {/* Streets */}
        <rect x="-10" y="262" width="1020" height="76" fill="#fbf8f2" />
        <rect x="720" y="-10" width="64" height="460" fill="#fbf8f2" />
        <path d="M0 300H1000M752 0V440" stroke="#e6dcc9" strokeWidth="3" strokeDasharray="18 16" />
        {/* The geofence */}
        <circle cx="620" cy="252" r="176" className="pl-walk-zone" data-walk-zone />
        <circle cx="620" cy="252" r="176" className="pl-walk-ping" />
        {/* The café */}
        <g>
          <rect x="540" y="96" width="160" height="152" rx="14" fill="#3e2a20" />
          <path d="M540 132h160v-6a12 12 0 0 0-12-12H552a12 12 0 0 0-12 12z" fill="#2f1f17" />
          <path d="M548 132h24v14a12 12 0 0 1-24 0zM572 132h24v14a12 12 0 0 1-24 0zM596 132h24v14a12 12 0 0 1-24 0zM620 132h24v14a12 12 0 0 1-24 0zM644 132h24v14a12 12 0 0 1-24 0zM668 132h24v14a12 12 0 0 1-24 0z" fill="#e6c393" />
          <rect x="604" y="196" width="32" height="52" rx="4" fill="#e6c393" />
          <text x="620" y="182" textAnchor="middle" className="pl-walk-sign">Maple &amp; Bean</text>
        </g>
        {/* The walk */}
        <path id="pl-walk-path" d="M30 300H560Q620 300 620 266" className="pl-walk-trail" data-walk-trail />
        <g data-walk-dot transform="translate(620 266)">
          <circle r="22" fill="rgba(181,69,44,0.16)" />
          <circle r="11" fill="#b5452c" stroke="#fff" strokeWidth="4" />
        </g>
      </svg>

      <div className="pl-walk-card" data-walk-card>
        <span className="pl-walk-card-mark"><CupGlyph /></span>
        <span className="pl-walk-card-text">
          <span className="pl-walk-card-before" data-walk-before>Maya&rsquo;s card · 9/10</span>
          <span className="pl-walk-card-after" data-walk-after>Free drink ready</span>
        </span>
      </div>

      <ol className="pl-walk-feed" aria-label="What the customer's phone shows">
        <Banner data="nearby" tag="Walking past" tagNote="optional" time="8:12" body="Maple & Bean is around the corner. One stamp to your free drink." />
        <Banner data="stamp" tag="Stamp added" time="8:14" body="10 of 10. Nice one, Maya." />
        <Banner data="reward" tag="Reward ready" time="8:14" body="Your free drink is ready. Show this card at the counter." accent />
      </ol>
    </div>
  );
}

function Banner({ data, tag, tagNote, time, body, accent = false }: { data: string; tag: string; tagNote?: string; time: string; body: string; accent?: boolean }) {
  return (
    <li className={`pl-walk-n${accent ? " pl-walk-n--accent" : ""}`} data-walk-n={data}>
      <span className="pl-walk-n-icon" aria-hidden><CupGlyph /></span>
      <span className="pl-walk-n-body">
        <span className="pl-walk-n-head">
          <b>{tag}</b>
          {tagNote && <span className="pl-walk-n-note">{tagNote}</span>}
          <span className="pl-walk-n-time">{time}</span>
        </span>
        <span>{body}</span>
      </span>
    </li>
  );
}
