import React, { useRef, useLayoutEffect } from "react";

// Radial offsets for the red channel. The innermost third stays in register.
let mapURL;
function radialMap() {
  if (mapURL) return mapURL;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const map = ctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = (i % 128) / 63.5 - 1;
    const y = Math.floor(i / 128) / 63.5 - 1;
    const radius = Math.hypot(x, y);
    const falloff = Math.min(1, Math.max(0, (radius - .33) / .82));
    const shift = 122 * falloff * falloff * (3 - 2 * falloff);
    map.data[4*i] = 128 - shift * x;
    map.data[4*i+1] = 128 - shift * y;
    map.data[4*i+3] = 255;
  }
  ctx.putImageData(map, 0, 0);
  mapURL = canvas.toDataURL();
  return mapURL;
}

// Crossfade the refracted red channel instead of changing its pixel offset.
// Keeping the two weights complementary preserves neutral grays in the center.
export function ambientLens(hero) {
  const fringe = hero.querySelector('#frame-lens [result="fringe"]');
  const base = hero.querySelector('#frame-lens [result="base"]');
  const portrait = hero.querySelector(".portrait");
  return light => {
    const mix = .26 + .11 * light;
    fringe.setAttribute("values", redMatrix(mix));
    base.setAttribute("values", baseMatrix(1 - mix));
    portrait.style.filter = light ? `brightness(${1 + light * .021})` : "";
  };
}

const redMatrix = weight => `${weight} 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0`;
const baseMatrix = weight => `${weight} 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0`;

export default function FrameLens() {
  const map = useRef(null);
  const shift = useRef(null);
  useLayoutEffect(() => {
    map.current.setAttribute("href", radialMap());
    const narrow = matchMedia("(max-width: 950px)");
    const resize = () => shift.current.setAttribute("scale", narrow.matches ? "2.4" : "4.5");
    resize();
    narrow.addEventListener("change", resize);
    return () => narrow.removeEventListener("change", resize);
  }, []);
  return (
    <svg width="0" height="0" style={{position:"absolute"}} aria-hidden="true">
      <filter id="frame-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage ref={map} preserveAspectRatio="none" result="offsets" />
        <feDisplacementMap ref={shift} in="SourceGraphic" in2="offsets" xChannelSelector="R" yChannelSelector="G" />
        <feColorMatrix values={redMatrix(.26)} result="fringe" />
        <feColorMatrix in="SourceGraphic" values={baseMatrix(.74)} result="base" />
        <feComposite in2="fringe" operator="arithmetic" k2="1" k3="1" />
      </filter>
    </svg>
  );
}
