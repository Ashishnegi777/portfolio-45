import React, { useEffect, useRef } from "react";
import { previewWind, wind } from "./wind.js";

// Initial position, flight height, size, speed, and focal blur.
const flights = [
  [.06, .28, 30, .052, .35],
  [.24, .13, 19, .036, .85],
  [.45, .35, 28, .044, .25],
  [.67, .17, 37, .053, 0],
  [.88, .39, 24, .038, .7],
  [.16, .72, 18, .035, .6],
  [.37, .84, 48, .074, 1.1],
  [.61, .70, 21, .041, .35],
  [.81, .81, 64, .085, 2.4],
  [.98, .56, 31, .051, .2],
  [.14, .89, 36, .048, .35],
  [.74, .30, 27, .037, .45],
  [.55, .13, 26, .042, .4],
  [.92, .72, 40, .047, .1],
];

function Petal({ index }) {
  const [, , size, , blur] = flights[index];
  const near = size > 40;
  const curled = index % 3 === 0;
  return (
    <svg viewBox="0 0 100 76" className="wind-leaf" aria-hidden="true"
      style={{ width: `clamp(${size*.61}px, ${size/13}cqw, ${size*1.22}px)`,
        zIndex: near ? 1 : -2, filter: blur ? `blur(${blur}px)` : undefined }}>
      <g transform={index % 2 ? "translate(0 76) scale(1 -1)" : undefined}>
        <path fill="url(#petal-blush)" d={curled
          ? "M4 55C29 39 46 5 76 10Q90 12 83 28L94 21C99 53 52 75 4 55Z"
          : "M4 54C21 37 35 4 68 5C83 5 88 15 80 27Q95 16 96 33C94 62 45 79 4 54Z"} />
        <path fill="url(#petal-fold)" d={curled
          ? "M4 55C35 62 79 28 94 21C99 53 52 75 4 55Z"
          : "M4 54C46 68 74 31 94 27C106 58 47 81 4 54Z"} />
        <path fill="none" stroke="#fff5f6" strokeWidth="1.5" opacity=".46"
          d="M10 53Q48 44 78 27M10 53Q38 40 57 18" />
      </g>
    </svg>
  );
}

export default function Breeze() {
  const group = useRef(null);
  useEffect(() => {
    const root = group.current;
    const stage = root.parentElement;
    const portrait = stage.querySelector(".portrait");
    const leaves = root.querySelectorAll(".wind-leaf");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const paths = flights.map(([x,y]) => ({x,y}));
    let clock = 0;
    let width, travelHeight, top;
    function measure() {
      width = stage.clientWidth;
      top = width <= 950 ? portrait.offsetTop : 0;
      travelHeight = width <= 950 ? portrait.offsetHeight : stage.clientHeight;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(portrait);
    let frame, previous;
    measure();
    function paint(now) {
      const slow = motion.matches && !previewWind;
      const dt = Math.min(.1, (now - (previous ?? now)) / 1000) * (slow ? .42 : 1);
      previous = now;
      clock += dt;
      const gust = wind(now / 1000);
      leaves.forEach((leaf, i) => {
        const [, , size, speed] = flights[i];
        const phase = i * 2.4 + clock * (.54 + speed * 5 + .08 * (i % 3));
        const roll = phase * 1.6 + Math.sin(phase) * .55 + (slow ? 0 : gust * .7);
        // Gusts carry the petals left while gravity keeps them falling.
        const path = paths[i];
        const travel = dt * speed * 1.55;
        path.x -= travel * (.83 + gust * .7 + .21 * Math.cos(phase));
        path.y += travel * (.77 + .24 * Math.sin(phase) + .14 * Math.cos(roll));
        if (path.x < -.09) path.x += 1.18;
        if (path.y > 1.09) path.y -= 1.18;
        const {x,y} = path;
        const angle = (i % 2 ? 162 : -18) + 44 * Math.cos(phase) + 21 * Math.sin(roll);
        const pitch = .99 * Math.sin(roll);
        const clear = width <= 950 ? 1 : Math.min(1, Math.max(0,
          (Math.abs(x-.5)-.35)*18, (.23-y)*14, (y-.71)*14));
        leaf.style.transform = `translate3d(${x*width}px,${top+y*travelHeight}px,0) translate(-50%,-50%) rotate(${angle}deg) rotateX(${pitch}rad) rotateY(${.45*Math.sin(phase)}rad)`;
        const face = size > 40 ? Math.min(1, Math.hypot((x-.5)*(width <= 950 ? 3.6 : 6.5), (y-.4)*3.5)) : 1;
        const fade = Math.max(0, Math.min(1, y*12, (1-y)*12)) * face*face;
        leaf.style.opacity = fade * (.24 + .76*clear) * (size > 40 ? .78 : .96) * (.94 + .06*Math.cos(roll));
      });
      frame = requestAnimationFrame(paint);
    }
    function sync() {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (!document.hidden) frame = requestAnimationFrame(paint);
    }
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div className="breeze" ref={group} aria-hidden="true">
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <linearGradient id="petal-blush" x1="0" y1=".85" x2=".85" y2=".05">
            <stop stopColor="#986e99" /><stop offset=".48" stopColor="#d4afcc" />
            <stop offset=".84" stopColor="#f2d7df" /><stop offset="1" stopColor="#d7b4ce" />
          </linearGradient>
          <linearGradient id="petal-fold" x1=".35" y1="1" x2=".66" y2=".14">
            <stop stopColor="#946e97" /><stop offset=".56" stopColor="#c198bc" />
            <stop offset="1" stopColor="#f3dce6" />
          </linearGradient>
        </defs>
      </svg>
      {flights.map((_, i) => <Petal key={i} index={i} />)}
    </div>
  );
}
