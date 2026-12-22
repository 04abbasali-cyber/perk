"use client";

import { useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { stampsLabel } from "@/lib/domain/tiers";

/**
 * All landing-page motion lives here; the page itself is plain server-rendered HTML that reads fine
 * without it. Reduced motion: nothing pins, nothing scales, everything is already in place.
 */
export function LandingMotion() {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = document.querySelector<HTMLElement>("[data-landing]");
    if (!root) return;

    const q = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => Array.from(scope.querySelectorAll<T>(sel));
    const one = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel);

    const mm = gsap.matchMedia();
    let lenis: Lenis | null = null;
    let tick: ((t: number) => void) | null = null;

    mm.add(
      { motion: "(prefers-reduced-motion: no-preference)", wide: "(min-width: 901px)" },
      (ctx) => {
        const { motion, wide } = ctx.conditions as { motion: boolean; wide: boolean };
        if (!motion) return;

        // Smooth scroll, driven by GSAP's clock so scrubbed scenes stay in step.
        lenis = new Lenis({ anchors: { offset: -80 }, lerp: 0.12, allowNestedScroll: true });
        lenis.on("scroll", ScrollTrigger.update);
        tick = (t: number) => lenis?.raf(t * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        const stampIn = (el: Element, rot = -14) =>
          gsap.fromTo(el, { scale: 2.4, autoAlpha: 0, rotation: rot, transformOrigin: "50% 50%" }, { scale: 1, autoAlpha: 1, rotation: 0, duration: 0.42, ease: "back.out(2.4)", immediateRender: false });

        /* ── Hero: lines rise, the slash underlines "punchline", the card lands and gets its two bonus stamps. ── */
        const heroCard = one("[data-hero-card]");
        const heroStamps = q("[data-card='hero'] [data-stamp]");
        const heroSlash = one<SVGPathElement>("[data-hero-slash]");
        gsap.set(heroStamps.slice(0, 2), { autoAlpha: 0 });
        const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
        intro
          .from(q(".pl-line > span"), { yPercent: 110, duration: 1.1, stagger: 0.09 })
          .from(heroSlash, { strokeDashoffset: 1, duration: 0.7, ease: "power2.inOut" }, 0.55)
          .from(q("[data-hero-fade]"), { y: 18, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.35)
          .from(heroCard, { y: 160, rotation: -14, autoAlpha: 0, duration: 1.3 }, 0.45)
          .add(stampIn(heroStamps[0], -18), 1.25)
          .add(stampIn(heroStamps[1], 12), 1.45)
          .from(q("[data-hero-chip]"), { scale: 0.6, autoAlpha: 0, duration: 0.6, ease: "back.out(2)", stagger: 0.15 }, 1.5)
          .from(one("[data-hero-stamp]"), { y: 16, autoAlpha: 0, duration: 0.7 }, 1.7);

        // Hero depth: as you leave, the card straightens and comes forward, the headline drifts back.
        gsap.timeline({ scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true } })
          .to("[data-hero-title]", { y: -90, ease: "none" }, 0)
          .to(heroCard, { y: -40, rotation: 4, scale: 1.08, ease: "none" }, 0)
          .to(one("[data-hero-stamp]"), { y: -70, ease: "none" }, 0)
          .to(q("[data-hero-chip]"), { y: (i) => (i ? -140 : -200), ease: "none" }, 0);

        /* ── Gone: the tally slash crosses each line out as it passes the middle of the screen. ── */
        q("[data-strike]").forEach((li) => {
          const bar = one(".pl-strike-slash", li);
          gsap.fromTo(bar, { scaleX: 0 }, {
            scaleX: 1, ease: "none",
            scrollTrigger: {
              trigger: li, start: "top 72%", end: "top 48%", scrub: 0.4,
              onUpdate: (st) => li.classList.toggle("is-struck", st.progress > 0.6),
            },
          });
        });
        gsap.from(".pl-gone-after", { y: 30, autoAlpha: 0, duration: 0.8, ease: "expo.out", scrollTrigger: { trigger: ".pl-gone-after", start: "top 85%", once: true } });

        /* ── Story: pinned scene, scrubbed. Poster → scan → wallet → stamps → free drink. ── */
        const story = one("[data-story]");
        if (story) {
          story.classList.add("is-live");
          const steps = q("[data-step]", story);
          const tally = q("[data-tally] i", story);
          const slashBar = one("[data-tally] b", story);
          const poster = one("[data-poster]", story);
          const phone = one("[data-phone]", story);
          const camera = one("[data-camera]", story);
          const scanline = one("[data-scanline]", story);
          const wallet = one("[data-wallet]", story);
          const card = one("[data-story-card]", story);
          const cardInner = one("[data-card='story'] [data-card-inner]", story);
          const stamps = q("[data-card='story'] [data-stamp]", story);
          const count = one("[data-card='story'] [data-count]", story);
          const togo = one("[data-card='story'] [data-togo]", story);
          const notif = one("[data-notif]", story);
          const staff = one("[data-staff]", story);
          const staffBtn = one("[data-staff-btn]", story);
          const staffCount = one("[data-staff-count]", story);
          const redeem = one("[data-staff-redeem]", story);

          // CSS centres these with `translate`; in live mode GSAP owns the whole transform instead.
          gsap.set([poster, phone, staff], { xPercent: -50, yPercent: -50 });
          gsap.set(stamps, { autoAlpha: 0 });
          gsap.set(phone, { y: wide ? 120 : 80, autoAlpha: 0, rotation: 6 });
          gsap.set(camera, { autoAlpha: 1 });
          gsap.set(wallet, { autoAlpha: 0 });
          gsap.set(card, { y: -60, autoAlpha: 0 });
          gsap.set(staff, { x: 80, y: 30, autoAlpha: 0, rotation: 8 });
          gsap.set(notif, { y: -40, autoAlpha: 0 });
          gsap.set(redeem, { autoAlpha: 0 });
          gsap.set(poster, { left: "50%", rotation: -3 });
          gsap.set(scanline, { top: "34%" });

          const tl = gsap.timeline({
            defaults: { ease: "power2.out" },
            scrollTrigger: {
              trigger: story, start: "top top", end: () => "+=" + window.innerHeight * (wide ? 2.8 : 2.4), pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true,
            },
            onUpdate: () => sync(),
          });

          tl.addLabel("scan")
            .to({}, { duration: 0.5 })
            .to(poster, { left: wide ? "22%" : "26%", rotation: -6, scale: 0.9, duration: 1 }, "phoneIn")
            .to(phone, { y: 0, autoAlpha: 1, rotation: 0, duration: 1 }, "phoneIn")
            .to(scanline, { top: "64%", duration: 0.7, ease: "sine.inOut", repeat: 1, yoyo: true }, "phoneIn+=0.7")
            .addLabel("wallet", "+=0.1")
            .to(camera, { autoAlpha: 0, duration: 0.35 }, "wallet")
            .to(wallet, { autoAlpha: 1, duration: 0.35 }, "wallet")
            .to(card, { y: 0, autoAlpha: 1, duration: 0.7, ease: "back.out(1.5)" }, "wallet+=0.1")
            .to(poster, { autoAlpha: wide ? 0.25 : 0, scale: 0.82, duration: 0.8 }, "wallet")
            .add(stampIn(stamps[0], -16), "wallet+=0.7")
            .add(stampIn(stamps[1], 12), "wallet+=0.95")
            .to({}, { duration: 0.3 })
            .addLabel("stamp")
            .to(staff, { x: 0, y: 0, autoAlpha: 1, rotation: -3, duration: 0.8, ease: "back.out(1.3)" }, "stamp");

          // Seven stamps in quick succession: the regular's month, not seven separate scrolls.
          for (let i = 2; i < 9; i++) {
            const at = `stamp+=${0.5 + (i - 2) * 0.16}`;
            tl.to(staffBtn, { scale: 0.92, duration: 0.1, yoyo: true, repeat: 1, ease: "power1.inOut" }, at)
              .add(stampIn(stamps[i], (i % 2 ? 1 : -1) * 14), `${at}+=0.12`);
          }

          tl.to({}, { duration: 0.2 })
            .addLabel("reward")
            .to(staffBtn, { scale: 0.92, duration: 0.1, yoyo: true, repeat: 1 }, "reward")
            .add(stampIn(stamps[9], -10), "reward+=0.12")
            .to(cardInner, { rotationY: 180, duration: 1.1, ease: "power3.inOut" }, "reward+=0.7")
            .to(notif, { y: 0, autoAlpha: 1, duration: 0.6, ease: "back.out(1.7)" }, "reward+=1.1")
            .to(redeem, { autoAlpha: 1, duration: 0.3 }, "reward+=1")
            .to(poster, { autoAlpha: 0, duration: 0.4 }, "reward")
            .to({}, { duration: 0.9 });

          const L = tl.labels;
          let lastStep = -1;
          function sync() {
            const t = tl.time();
            const step = t < L.wallet ? 0 : t < L.stamp ? 1 : t < L.reward ? 2 : 3;
            if (step !== lastStep) {
              lastStep = step;
              steps.forEach((s, i) => s.classList.toggle("is-active", i === step));
            }
            const on = stamps.filter((s) => Number(gsap.getProperty(s, "opacity")) > 0.5).length;
            tally.forEach((b, i) => b.classList.toggle("is-on", i <= Math.min(step, 3)));
            slashBar?.classList.toggle("is-on", on >= 10);
            if (count) count.textContent = String(on);
            if (togo) togo.textContent = stampsLabel(10 - on);
            if (staffCount) staffCount.textContent = String(Math.max(on, 2));
          }
          sync();
        }

        /* ── Dashboard: tiles land, numbers roll, bars grow. Once. ── */
        const dash = one("[data-dash]");
        if (dash) {
          const tiles = q(".pl-stat, .pl-dash-panel", dash);
          gsap.set(tiles, { y: 40, autoAlpha: 0 });
          gsap.set(q("[data-bars] span", dash), { scaleY: 0 });
          ScrollTrigger.create({
            trigger: dash, start: "top 75%", once: true,
            onEnter: () => {
              gsap.to(tiles, { y: 0, autoAlpha: 1, duration: 0.7, ease: "back.out(1.5)", stagger: 0.06 });
              gsap.to(q("[data-bars] span", dash), { scaleY: 1, duration: 0.8, ease: "back.out(1.6)", stagger: 0.05, delay: 0.3 });
              q("[data-countup]", dash).forEach((el, i) => {
                const to = Number(el.dataset.countup);
                const o = { v: 0 };
                gsap.to(o, { v: to, duration: 1.4, delay: 0.15 + i * 0.06, ease: "expo.out", onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString("en-CA"); } });
              });
            },
          });
        }

        /* ── Setup timeline: the line draws, then each step drops into place. ── */
        const timeline = one("[data-timeline]");
        if (timeline) {
          const nodes = q("[data-node]", timeline);
          const line = one("[data-timeline-line]", timeline);
          gsap.set(line, wide ? { scaleX: 0 } : { scaleY: 0 });
          gsap.set(nodes, { y: 36, autoAlpha: 0 });
          ScrollTrigger.create({
            trigger: timeline, start: "top 78%", once: true,
            onEnter: () => {
              gsap.to(line, { scaleX: 1, scaleY: 1, duration: 0.9, ease: "power2.inOut" });
              gsap.to(nodes, { y: 0, autoAlpha: 1, duration: 0.7, ease: "back.out(1.6)", stagger: 0.18, delay: 0.15 });
            },
          });
        }

        /* ── Card styles: dealt in from the right like cards onto a table. ── */
        const styles = one("[data-styles]");
        if (styles) {
          // fromTo with a fixed end, and the CSS hover transition off while it plays: with a plain .from() the
          // cards could settle tilted, because it read the half-moved spot as the end.
          const cards = q(".pl-styles-item", styles);
          gsap.set(cards, { transition: "none" });
          gsap.fromTo(cards, { x: 80, rotation: 6, autoAlpha: 0 }, { x: 0, rotation: 0, autoAlpha: 1, duration: 0.8, ease: "back.out(1.4)", stagger: 0.07, clearProps: "transform,transition", scrollTrigger: { trigger: styles, start: "top 82%", once: true } });
        }

        /* ── Walk past the café: scroll walks Maya down the street; crossing the ring sends the nearby
              reminder, stepping inside lands the stamp, and the free drink follows. ── */
        const walk = one("[data-walk]");
        const walkPath = one<SVGPathElement>("[data-walk-trail]");
        const walkDot = one<SVGGElement>("[data-walk-dot]");
        if (walk && walkPath && walkDot) {
          const len = walkPath.getTotalLength();
          // The path enters the ring (centre 620, r 176) at x = 444, i.e. 414 units along.
          const enterAt = 414 / len;
          const place = (p: number) => {
            const pt = walkPath.getPointAtLength(p * len);
            walkDot.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
          };
          const pos = { p: 0 };
          const banners = (k: string) => one(`[data-walk-n='${k}']`, walk);
          const before = one("[data-walk-before]", walk);
          const after = one("[data-walk-after]", walk);
          gsap.set(walkPath, { strokeDasharray: `2 9`, clipPath: "inset(0 100% 0 0)" });
          gsap.set(q("[data-walk-n]", walk), { y: 18, scale: 0.94, autoAlpha: 0 });
          gsap.set(before, { autoAlpha: 1 });
          gsap.set(after, { autoAlpha: 0 });
          place(0);
          const walkTl = gsap.timeline({
            defaults: { ease: "none" },
            // Wide screens hold the map in place while the walk plays. Phones scrub through it, finishing
            // while the map's top is still just under the floating header so the whole scene is on screen.
            scrollTrigger: wide
              ? { trigger: walk, start: "center 55%", end: "+=1100", pin: true, scrub: 0.8, anticipatePin: 1 }
              : { trigger: walk, start: "top 85%", end: "top 18%", scrub: 0.8 },
          });
          walkTl
            .to(pos, { p: 1, duration: 6, onUpdate: () => place(pos.p) }, 0)
            .to(walkPath, { clipPath: "inset(0 0% 0 0)", duration: 6 }, 0)
            .fromTo("[data-walk-zone]", { fillOpacity: 1 }, { fillOpacity: 2.4, duration: 0.4, yoyo: true, repeat: 1 }, enterAt * 6)
            .to(banners("nearby"), { y: 0, scale: 1, autoAlpha: 1, duration: 0.5, ease: "back.out(2)" }, enterAt * 6)
            .to(banners("stamp"), { y: 0, scale: 1, autoAlpha: 1, duration: 0.5, ease: "back.out(2)" }, 6.2)
            .to(before, { autoAlpha: 0, duration: 0.2 }, 6.2)
            .to(after, { autoAlpha: 1, duration: 0.2 }, 6.3)
            .fromTo(one("[data-walk-card]", walk), { scale: 1 }, { scale: 1.08, duration: 0.25, yoyo: true, repeat: 1, ease: "power2.out" }, 6.2)
            .to(banners("reward"), { y: 0, scale: 1, autoAlpha: 1, duration: 0.6, ease: "back.out(2.2)" }, 7)
            .to({}, { duration: 0.8 });
        }

        /* ── Ticket: lands on the table with a little weight, then the stub gets punched. ── */
        const ticket = one("[data-ticket]");
        if (ticket) {
          const punch = one("[data-punch]", ticket);
          gsap.set(ticket, { y: -50, rotation: -3, autoAlpha: 0 });
          gsap.set(punch, { scale: 0 });
          ScrollTrigger.create({
            trigger: ticket, start: "top 80%", once: true,
            onEnter: () => {
              gsap.timeline()
                .to(ticket, { y: 0, rotation: 0, autoAlpha: 1, duration: 0.9, ease: "back.out(1.4)" })
                .to(punch, { scale: 1, duration: 0.35, ease: "back.out(3)" }, "-=0.2");
            },
          });
        }

        /* ── Section headings rise from their line. ── */
        q(".pl-section-head").forEach((h) => {
          gsap.from(h.children, { y: 36, autoAlpha: 0, duration: 0.9, ease: "expo.out", stagger: 0.08, scrollTrigger: { trigger: h, start: "top 85%", once: true } });
        });

        /* ── Final: four strokes drop like they were just written, the slash completes the count. ── */
        const final = one("[data-final]");
        if (final) {
          const bars = q("[data-bar]", final);
          const slash = one("[data-slash]", final);
          gsap.set(bars, { strokeDasharray: 1, strokeDashoffset: 1 });
          gsap.set(slash, { strokeDasharray: 1, strokeDashoffset: 1 });
          ScrollTrigger.create({
            trigger: final, start: "top 70%", once: true,
            onEnter: () => {
              gsap.timeline()
                .to(bars, { strokeDashoffset: 0, duration: 0.32, ease: "power2.in", stagger: 0.16 })
                .to(slash, { strokeDashoffset: 0, duration: 0.45, ease: "power3.out" }, "+=0.12")
                // fromTo with a fixed end: a plain .from() that runs twice reads the half-moved spot as its end and
                // leaves the button stranded low. clearProps hands transform back to the CSS press effect.
                .fromTo(q(".pl-final-title, .pl-final-sub, .pl-final-ctas", final), { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: "expo.out", stagger: 0.08, clearProps: "transform" }, 0.2);
            },
          });
        }

        return () => {
          story?.classList.remove("is-live");
          if (tick) gsap.ticker.remove(tick);
          lenis?.destroy();
          lenis = null;
        };
      },
    );

    // Fonts change line heights; re-measure pins once they're in.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => mm.revert();
  }, []);

  return null;
}
