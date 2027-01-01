import React, { useLayoutEffect, useRef, useState } from "react";
import { flushSync, preload } from "react-dom";
import { workImages } from "./Work.jsx";
import profilePhoto from "./about/photo.webp";
import portrait from "./portrait.webp";

const images = { work: workImages, profile: [profilePhoto], home: [portrait] };

// Start the current route's image before mounting the canvas effects.
preload(images[route(location).page][0], { as: "image", fetchPriority: "high" });

function route(url) {
  const { hash, pathname } = url;
  const page = hash === "#about" || hash === "#skills" ? "profile"
    : hash === "#work" || pathname.endsWith("/work.html") ? "work" : "home";
  return { page, hash, intro: false };
}

export default function PageTransition({ Page }) {
  const [current, setCurrent] = useState(() => ({ ...route(location), intro: true }));
  const flash = useRef(null);
  const stage = useRef(null);

  useLayoutEffect(() => {
    const container = stage.current;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(location.search);
    const preview = params.get("motion") === "on" || params.get("intro") === "play" || params.get("tilt") === "on";
    const glow = flash.current;
    const white = glow.firstElementChild;
    let shown = route(location);
    let frame;

    function reset() {
      cancelAnimationFrame(frame);
      glow.style.opacity = 0;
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
      if (document.hidden || (motion.matches && !preview)) return commit();
      let ready = false;
      const decoding = images[next.page].map(src => {
        const image = new Image();
        image.src = src;
        return image.decode();
      });
      Promise.allSettled(decoding).then(() => { ready = true; });
      const deadline = performance.now() + 900;
      let incoming = false;
      let previous, elapsed = 0;
      document.body.classList.add("changing-page");
      container.inert = true;
      // A soft pool of light leads the white exposure. The outgoing and
      // incoming pages stay still and swap only when fully covered.
      function draw(now) {
        const duration = incoming ? 760 : 460;
        elapsed += Math.min(50, now - (previous ?? now));
        previous = now;
        const progress = Math.min(1, elapsed / duration);
        const t = incoming ? 1 - progress : progress;
        const intensity = t*t*(3 - 2*t);
        glow.style.opacity = intensity;
        white.style.opacity = intensity * intensity;

        if (progress === 1) {
          if (incoming) return reset();
          if (ready || now >= deadline) {
            commit();
            incoming = true;
            elapsed = 0;
            previous = undefined;
          }
        }
        frame = requestAnimationFrame(draw);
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
    <div ref={stage} className="page-stage" tabIndex={-1}>
      <Page {...current} />
    </div>
    <div ref={flash} className="page-flash" aria-hidden="true"><div /></div>
  </>;
}
