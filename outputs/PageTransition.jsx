import React, { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Lens, lensMap } from "./HeroEntrance.jsx";
import { workImages } from "./Work.jsx";
import profilePhoto from "./about/photo.png";
import portrait from "./portrait.png";

const images = { work: workImages, profile: [profilePhoto], home: [portrait] };

function route(url) {
  const { hash, pathname } = url;
  const page = hash === "#about" || hash === "#skills" ? "profile"
    : hash === "#work" || pathname.endsWith("/work.html") ? "work" : "home";
  return { page, hash, intro: false };
}

export default function PageTransition({ Page }) {
  const [current, setCurrent] = useState(() => ({ ...route(location), intro: true }));
  const lens = useRef(null);
  const stage = useRef(null);

  useLayoutEffect(() => {
    const container = stage.current;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(location.search);
    const preview = params.get("motion") === "on" || params.get("intro") === "play" || params.get("tilt") === "on";
    const svg = lens.current;
    const map = svg.querySelector("feImage");
    const warp = svg.querySelector("feDisplacementMap");
    const split = svg.querySelector("feOffset");
    const mix = svg.querySelector("feComposite");
    const paper = svg.querySelector("feFlood");
    let shown = route(location);
    let frame;

    function reset() {
      cancelAnimationFrame(frame);
      container.removeAttribute("style");
      container.inert = false;
      document.body.classList.remove("changing-page");
    }

    function navigate() {
      const next = route(location);
      reset();
      if (next.page === shown.page) {
        if (shown.hash !== next.hash) setCurrent(next);
        shown = next;
        return;
      }
      function commit() {
        shown = next;
        flushSync(() => setCurrent(next));
        window.scrollTo(0, 0);
        container.inert = false;
        container.focus({ preventScroll: true });
      }
      if (document.hidden) return commit();
      let ready = false;
      const decoding = images[next.page].map(src => {
        const image = new Image();
        image.src = src;
        return image.decode();
      });
      Promise.allSettled(decoding).then(() => { ready = true; });
      const deadline = performance.now() + 900;
      const subtle = motion.matches && !preview;
      if (!subtle && !map.hasAttribute("href")) map.setAttribute("href", lensMap());
      const direction = next.page === "home" ? -1 : 1;
      const width = Math.min(1600, container.clientWidth);
      let incoming = false;
      let previous, elapsed = 0;
      document.body.classList.add("changing-page");
      container.inert = true;
      container.style.willChange = "transform, opacity";
      if (!subtle) container.style.filter = "url(#page-lens)";
      container.style.transformOrigin = "50% " + (scrollY + innerHeight / 2) + "px";
      const backdrop = () => paper.setAttribute("flood-color",
        container.querySelector(".night") ? "#181818" : shown.page === "profile" ? "#fbf8f0" : "#efebe6");
      backdrop();

      // Give each half a fresh clock so mounting the new page can't consume
      // the reveal. Limit frame jumps on slow devices and cold image loads.
      function draw(now) {
        const duration = subtle ? 130 : incoming ? 550 : 340;
        if (!incoming && !ready && performance.now() < deadline && elapsed >= duration * .6) {
          previous = now;
          frame = requestAnimationFrame(draw);
          return;
        }
        elapsed += Math.min(50, now - (previous ?? now));
        previous = now;
        if (elapsed >= duration) {
          if (incoming) return reset();
          container.style.opacity = 0;
          // The reel measures its cards during mount in unscaled CSS pixels.
          container.style.transform = "none";
          commit();
          incoming = true;
          elapsed = 0;
          previous = undefined;
          container.style.transformOrigin = "50% 50vh";
          backdrop();
        }
        const phase = incoming ? 1 - elapsed / duration : elapsed / duration;
        const amount = phase * phase * (2 - phase);
        container.style.opacity = 1 - phase ** 2;
        frame = requestAnimationFrame(draw);
        if (subtle) return;
        const depth = direction * (incoming ? -1 : 1);
        container.style.transform = "scale(" + (1 + depth * .19 * amount) + ")";
        warp.setAttribute("scale", width * .095 * depth * amount);
        split.setAttribute("dx", width * .009 * depth * phase);
        mix.setAttribute("k2", .75 * phase);
        mix.setAttribute("k3", 1 - .75 * phase);
      }
      frame = requestAnimationFrame(draw);
    }

    function click(event) {
      const link = event.target.closest("a[href]");
      if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.protocol !== location.protocol) return;
      event.preventDefault();
      if (url.href === location.href) return;
      try {
        history.pushState(null, "", url);
      } catch {
        location.assign(url);
        return;
      }
      navigate();
    }
    container.addEventListener("click", click);
    window.addEventListener("popstate", navigate);
    return () => {
      reset();
      container.removeEventListener("click", click);
      window.removeEventListener("popstate", navigate);
    };
  }, []);

  return <>
    <Lens svg={lens} id="page-lens" />
    <div ref={stage} className="page-stage" tabIndex={-1}>
      <Page {...current} />
    </div>
  </>;
}
