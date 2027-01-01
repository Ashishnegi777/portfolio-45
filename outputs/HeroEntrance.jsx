import React, { useLayoutEffect, useRef } from "react";
import { portraitLight } from "./portraitLight.js";
import { ambientLens } from "./FrameLens.jsx";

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

const lightDuration = 4600;

// Two depths of foliage sway at different rates. Bake the defocused leaf
// clusters once, then sample them in the same coordinates as the window.
function canopy() {
  let seed = 109;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const map = new Float32Array(512 * 512);
  for (let branch = 0; branch < 68; branch++) {
    const x = random() * 512, y = random() * 512;
    const angle = random() * Math.PI;
    for (let leaf = -5; leaf <= 5; leaf++) {
      const cx = x + leaf * 7 * Math.cos(angle) + random() * 22;
      const cy = y + leaf * 7 * Math.sin(angle) + random() * 22;
      const a = angle + (leaf % 2 ? .7 : -.7);
      const c = Math.cos(a), s = Math.sin(a);
      const length = 12 + random() * 14, width = length * .53;
      for (let j = Math.max(0, Math.floor(cy-26)); j <= Math.min(511, cy+26); j++) {
        for (let i = Math.max(0, Math.floor(cx-26)); i <= Math.min(511, cx+26); i++) {
          const u = i-cx, v = j-cy;
          const r = ((u*c+v*s)/length)**2 + ((v*c-u*s)/width)**2;
          const k = j*512+i;
          if (r < 1) map[k] += (1-map[k]) * .68 * (1-r)**2;
        }
      }
    }
  }
  return (x, y) => {
    const u = x*180+256, v = y*180+166;
    const i = Math.floor(u), j = Math.floor(v);
    const a = u-i, b = v-j, k = j*512+i;
    return (map[k]*(1-a)+map[k+1]*a)*(1-b) + (map[k+512]*(1-a)+map[k+513]*a)*b;
  };
}

let foliageMap;
function windowLight(wall, expose) {
  const backdrop = wall.getContext("2d");
  if (!backdrop) return;
  const leaves = foliageMap ??= canopy();
  const width = wall.width = 192;
  const height = wall.height = 128;
  const background = backdrop.createImageData(width, height);
  const data = background.data;
  const cloud = new Float32Array(width);
  const canopyShade = new Float64Array(width);
  const panes = new Float64Array(width * height);
  let previousAspect, previousTravel;
  let last = -Infinity;
  return elapsed => {
    if (elapsed - last < (elapsed < lightDuration ? 15 : 60)) return;
    last = elapsed;
    const aspect = wall.clientWidth / Math.max(1, wall.clientHeight);
    const span = Math.min(1.85, aspect * 1.36);
    // Follow the initial zoom, then drift slowly while the type settles.
    const travel = .52 * smooth(0, 1280, elapsed) + .48 * smooth(350, lightDuration, elapsed);
    const soften = smooth(1100, lightDuration, elapsed);
    const t = elapsed / 1000;
    // Uneven cloud cover, drifting slowly from left to right. Sample its
    // center for the portrait, with a slight delay across the backdrop.
    const daylight = smooth(1750, lightDuration, elapsed);
    const phase = t * .64 + .42 * Math.sin(t * .37);
    const sky = .29 * Math.sin(t * .31 + .9) + .13 * Math.sin(t * 1.12);
    const cover = x => daylight * (.58 * Math.sin(phase - x * 1.35) + sky);
    if (daylight) expose(cover(0));
    const sway = .034 * Math.sin(t*1.08) + .012 * Math.sin(t*2.37);
    const drift = .018 * Math.sin(t*.86) + .009 * Math.cos(t*1.85);
    const center = -.132 + .19 * travel;
    const halfWidth = .095 + .062 * travel;
    const rail = .283 + .114 * travel;
    // After the zoom, the window is stationary. Only the two foliage
    // samples and daylight change until the viewport is resized.
    for (let i = 0; i < width; i++) {
      const column = (i / width - .5) * span;
      cloud[i] = .22 * cover(column);
      if (previousAspect === aspect && previousTravel === travel) continue;
      const x = column + .055;
      canopyShade[i] = .43 + .36 * smooth(.09, .33, Math.abs(x));
      const side = Math.abs(x - center) - halfWidth;
      const frame = smooth(-.085, .085, side) * (1 - smooth(.075, .22, side))
        + .65 * smooth(.53, .88, side);
      for (let j = 0; j < height; j++) {
        const v = (j / height - .5) * span / aspect + .46 + .32*x - rail;
        const bar = Math.min(Math.abs(v), Math.abs(v - .162), Math.abs(v - .324));
        const pane = 1 - .68 * (1 - smooth(-.067, .103, bar));
        panes[j*width+i] = (1 - .82*frame) * pane;
      }
    }
    previousAspect = aspect;
    previousTravel = travel;
    wall.style.opacity = smooth(0, 380, elapsed) * (.32 - .21 * soften);
    for (let j = 0; j < height; j++) {
      const y = (j / height - .5) * span / aspect + .46;
      for (let i = 0; i < width; i++) {
        const x = (i / width - .5) * span + .055;
        const v = y + .32*x;
        const k = j*width+i;
        const foliage = leaves(x+sway, v+drift) + .55 * leaves(x-.6*drift, v-.75*sway+.26);
        const sun = panes[k] * (1 - Math.min(.8, foliage * canopyShade[i]));
        const exposure = sun * 1.19 - .90 + cloud[i];
        data[4*k] = data[4*k+1] = data[4*k+2] = exposure > 0 ? 255 : 0;
        data[4*k+3] = 255 * Math.abs(exposure);
      }
    }
    backdrop.putImageData(background, 0, 0);
  };
}

// R/G pull samples inward along each diagonal. Blue controls defocus
// independently, so the center stays sharp even during the largest zoom.
function cornerMap(width, height) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const map = ctx.createImageData(size, size);
  const longest = Math.max(width, height);
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) * 2 / (size - 1) - 1;
    const y = Math.floor(i / size) * 2 / (size - 1) - 1;
    // A rounded field avoids a crease where adjacent corners meet.
    const diagonal = Math.sqrt(x*x*y*y + .14 * (x*x + y*y) ** 2);
    const pull = smooth(.045, 1, diagonal);
    map.data[4*i] = 128 - 124 * x * pull * width / longest;
    map.data[4*i+1] = 128 - 124 * y * pull * height / longest;
    map.data[4*i+2] = 255 * smooth(.035, .55, diagonal);
    map.data[4*i+3] = 255;
  }
  ctx.putImageData(map, 0, 0);
  return canvas.toDataURL();
}

export default function HeroEntrance({ intro }) {
  const svg = useRef(null);
  useLayoutEffect(() => {
    const lens = svg.current;
    const stage = lens.parentElement.querySelector(".composition");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(location.search);
    const preview = params.get("motion") === "on" || params.get("intro") === "play";
    const reduced = motion.matches && !preview;
    const wall = stage.querySelector(".window-shadow");
    const expose = ambientLens(lens.parentElement);
    const face = stage.querySelector(".portrait-light");
    const loading = new AbortController();
    let shade, lightFace;
    const animations = [];
    let frame, stopped = false;
    function releaseZoom() {
      window.removeEventListener("keydown", skip);
      animations.forEach(a => a.cancel());
      animations.length = 0;
      stage.classList.remove("entering");
    }
    const finish = () => {
      stopped = true;
      clearTimeout(timeout);
      loading.abort();
      cancelAnimationFrame(frame);
      releaseZoom();
      wall.style.opacity = 0;
      expose(0);
      face.hidden = true;
      lightFace = undefined;
      shade = undefined;
      stage.style.removeProperty("visibility");
      motion.removeEventListener("change", finish);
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
      if (elapsed >= end && !shade) return finish();
      shade?.(elapsed);
      if (lightFace) {
        lightFace(elapsed);
        if (elapsed >= lightDuration) lightFace = undefined;
      }
      frame = requestAnimationFrame(draw);
      // The longer light fade must not keep the lens or text animations active.
      if (elapsed >= end) {
        if (animations.length) releaseZoom();
        return;
      }
      for (const animation of animations) animation.currentTime = elapsed;
      if (!stage.classList.contains("entering")) return;
      // Focus catches up with the zoom, then the last color fringe resolves.
      const bend = 1 - smooth(280, 1730, elapsed);
      const fringe = 1 - smooth(490, 1530, elapsed);
      const defocus = 1 - smooth(370, 1640, elapsed);
      const scale = strength * .21 * bend;
      warp.setAttribute("scale", scale);
      split.setAttribute("scale", scale + strength * .025 * fringe);
      blur.setAttribute("stdDeviation", strength * .0045 * defocus);
      if (!bend) stage.classList.remove("entering");
    }
    let timeout;
    if (!preview) motion.addEventListener("change", finish);
    if (!intro) {
      if (!reduced) {
        elapsed = lightDuration;
        shade = windowLight(wall, expose);
        document.addEventListener("visibilitychange", playback);
        playback();
      }
      return finish;
    }
    window.addEventListener("keydown", skip);
    stage.style.visibility = "hidden";
    const warp = lens.querySelector('[result="bent"]');
    const split = lens.querySelector('[result="split"]');
    const blur = lens.querySelector("feGaussianBlur");
    const { clientWidth: width, clientHeight: height } = stage;
    lens.querySelector("feImage").setAttribute("href", cornerMap(width, height));
    const strength = reduced ? 0 : Math.min(Math.max(width, height), 1800);
    // The sibling image can still be mounting when this layout effect runs.
    // Wait for its real load before decoding or sampling the portrait.
    const photo = stage.querySelector(".portrait img");
    const loaded = new Promise(resolve => {
      if (photo.complete && photo.naturalWidth) return resolve();
      const options = { once: true, signal: loading.signal };
      photo.addEventListener("load", resolve, options);
      photo.addEventListener("error", resolve, options);
    });
    const ready = Promise.allSettled([loaded.then(() => photo.decode()), document.fonts.ready]);
    Promise.race([ready, new Promise(resolve => { timeout = setTimeout(resolve, 4500); })]).then(() => {
      if (stopped) return;
      clearTimeout(timeout);
      loading.abort();
      stage.classList.add("entering");
      if (!reduced) {
        shade = windowLight(wall, expose);
        lightFace = portraitLight(face, photo);
      }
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
  }, [intro]);

  return (
    <svg ref={svg} width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <filter id="entrance-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage preserveAspectRatio="none" result="field" />
        <feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" result="bent" />
        <feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" result="split" />
        <feColorMatrix values=".65 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
        <feColorMatrix in="bent" values=".35 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" />
        <feComposite in2="red" operator="arithmetic" k2="1" k3="1" result="image" />
        <feGaussianBlur in="image" edgeMode="duplicate" result="soft" />
        <feColorMatrix in="field" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="corners" />
        <feComposite in="soft" in2="corners" operator="in" />
        <feComposite in2="image" operator="over" />
      </filter>
    </svg>
  );
}
