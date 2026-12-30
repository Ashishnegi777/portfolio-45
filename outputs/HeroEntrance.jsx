import React, { useLayoutEffect, useRef } from "react";

// Red and green encode horizontal and vertical refraction. The lens bends
// most at the perimeter, leaving the center of the portrait in focus.
export function lensMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d");
  const map = ctx.createImageData(192, 192);
  for (let i = 0; i < 192 * 192; i++) {
    const x = (i % 192) / 95.5 - 1;
    const y = Math.floor(i / 192) / 95.5 - .84;
    const r = x*x + y*y;
    const edge = Math.min(1, 2.6*r);
    map.data[4*i] = 128 + edge * 91 * (.7*Math.sin(6*y + 3*x) - .32*x*r);
    map.data[4*i+1] = 128 + edge * 78 * (.5*Math.sin(5*x - 2*y) - .5*y*r);
    map.data[4*i+3] = 255;
  }
  ctx.putImageData(map, 0, 0);
  return canvas.toDataURL();
}

const sequence = [
  [".portrait", 0, 1760],
  ["h1", 300, 1380],
  ["header p", 475, 1100],
  ["h2", 605, 1320],
  ["section p span", 795, 1060, 100],
  ["nav a", 1150, 970, 75],
];

function smooth(start, end, value) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t*t*(3 - 2*t);
}

export default function HeroEntrance() {
  const svg = useRef(null);
  useLayoutEffect(() => {
    const lens = svg.current;
    const stage = lens.parentElement.querySelector(".composition");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const reduced = motion.matches && new URLSearchParams(location.search).get("intro") !== "play";
    const animations = [];
    let frame, stopped = false;
    const finish = () => {
      stopped = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      animations.forEach(a => a.cancel());
      stage.classList.remove("entering");
      stage.style.removeProperty("visibility");
      motion.removeEventListener("change", finish);
      window.removeEventListener("keydown", skip);
      document.removeEventListener("visibilitychange", playback);
    };
    function skip(event) {
      if (event.key === "Escape" || event.key === "Tab") finish();
    }
    function playback() {
      cancelAnimationFrame(frame);
      if (!document.hidden && !stopped) {
        previous = undefined;
        frame = requestAnimationFrame(draw);
      }
    }
    let previous, elapsed = 0, end = 0;
    function draw(now) {
      // Keep a slow first paint or a background tab from consuming the zoom.
      elapsed += Math.min(65, now - (previous ?? now));
      previous = now;
      if (elapsed >= end) return finish();
      for (const animation of animations) animation.currentTime = elapsed;
      // Let the color fringe peak as the face resolves, then fade the
      // displaced red channel into the original before the lens straightens.
      const bend = 1 - smooth(240, 1700, elapsed);
      const fringe = smooth(0, 380, elapsed) * (1 - smooth(440, 1370, elapsed));
      warp.setAttribute("scale", strength * .09 * bend);
      split.setAttribute("dx", strength * .005 * (.32 + .68 * bend));
      mix.setAttribute("k2", .68 * fringe);
      mix.setAttribute("k3", 1 - .68 * fringe);
      if (!bend) stage.classList.remove("entering");
      frame = requestAnimationFrame(draw);
    }
    let timeout;
    motion.addEventListener("change", finish);
    window.addEventListener("keydown", skip);
    stage.style.visibility = "hidden";
    const warp = lens.querySelector("feDisplacementMap");
    const split = lens.querySelector("feOffset");
    const mix = lens.querySelector("feComposite");
    lens.querySelector("feImage").setAttribute("href", lensMap());
    const strength = Math.min(stage.clientWidth, 1800) * (reduced ? .12 : 1);
    const ready = Promise.allSettled([stage.querySelector("img").decode(), document.fonts.ready]);
    Promise.race([ready, new Promise(resolve => { timeout = setTimeout(resolve, 2200); })]).then(() => {
      if (stopped) return;
      clearTimeout(timeout);
      stage.classList.add("entering");
      for (const [selector, delay, duration, stagger = 0] of sequence) {
        stage.querySelectorAll(selector).forEach((node, i) => {
          const portrait = selector === ".portrait";
          const heading = node.matches("h1,h2");
          // Interpolate in log space so the last few percent glide into focus.
          // The scale longhand preserves the type's original scaleX and translate.
          const keys = Array.from({ length: 81 }, (_, k) => {
            const t = k / 80;
            const remaining = 1 - t;
            const zoom = portrait
              ? .72 * remaining ** 4.8 + .28 * remaining ** 2.6
              : .86 * remaining ** (heading ? 5 : 6) + .14 * remaining ** 2.5;
            return {
              scale: String((reduced ? 1.08 : 40) ** zoom),
              opacity: portrait ? smooth(0, .18, t)
                : smooth(heading ? .11 : .19, .49, t),
            };
          });
          const start = delay + stagger*i;
          end = Math.max(end, start + duration);
          const animation = node.animate(keys, { duration, delay: start, fill: "both" });
          animation.pause();
          animation.currentTime = 0;
          animations.push(animation);
        });
      }
      stage.style.removeProperty("visibility");
      document.addEventListener("visibilitychange", playback);
      playback();
    }).catch(finish);
    return finish;
  }, []);

  return <Lens svg={svg} id="entrance-lens" />;
}

export function Lens({ svg, id }) {
  return (
    <svg ref={svg} width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feOffset in="bent" result="shift" />
          <feFlood floodColor="#efebe6" result="paper" />
          <feMerge result="base"><feMergeNode in="paper" /><feMergeNode in="bent" /></feMerge>
          <feMerge><feMergeNode in="paper" /><feMergeNode in="shift" /></feMerge>
          <feComposite in2="base" operator="arithmetic" k3="1" />
          <feColorMatrix values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feColorMatrix in="base" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" />
          <feBlend in2="red" mode="screen" />
        </filter>
      </defs>
    </svg>
  );
}
