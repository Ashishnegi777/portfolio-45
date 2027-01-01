import React from "react";
import { createRoot } from "react-dom/client";
import { attachWave } from "./ripple.js";
import Breeze from "./Breeze.jsx";
import FilmGrain from "./FilmGrain.jsx";
import HeroEntrance from "./HeroEntrance.jsx";
import FrameLens from "./FrameLens.jsx";
import portrait from "./portrait.webp";
import "./style.css";
import Work from "./Work.jsx";
import About from "./About.jsx";
import PageTransition from "./PageTransition.jsx";

const links = {
  About: "#about",
  Work: location.protocol === "file:" ? "#work" : "./work.html",
  Connect: "mailto:ashishnegi.developer@gmail.com",
};

// The grid is anchored to the shirt corners, independent of pointer motion.
function CornerPixels() {
  const dots = [];
  let seed = 742;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const right of [false, true]) {
    for (let row = 0; row < 17; row++) {
      for (let col = -7; col < 19; col++) {
        const falloff = Math.hypot(col / (col < 0 ? 7 : 19), row / 17);
        const weight = Math.max(0, 1 - falloff);
        if (random() > .88 * weight ** 1.35) continue;
        const size = Math.round(2 + weight * (2 + 5 * random()));
        const x = right ? 1000 - col * 9 - size : col * 9;
        const y = 998 - row * 9 - size;
        const split = random() < .32 && size >= 4;
        const shade = random() < .36 ? "#fff" : "#25242a";
        dots.push(
          <g key={dots.length} transform={`translate(${x} ${y})`}
            opacity={.18 + random() * .5 + weight * .15}>
            {split && <>
              <rect x={-1.8} width={size} height={size} fill="#ff3658" />
              <rect x={1.8} width={size} height={size} fill="#00c6e0" />
            </>}
            <rect width={size} height={size} fill={shade} />
          </g>
        );
      }
    }
  }
  return <svg className="corner-pixels" viewBox="0 0 1000 1000" aria-hidden="true">{dots}</svg>;
}

function Portrait() {
  const photo = React.useRef(null);
  const layer = React.useRef(null);
  React.useEffect(() => attachWave(photo.current, layer.current), []);

  return (
    <div className="portrait">
      <img ref={photo} src={portrait} alt="" fetchPriority="high" />
      <canvas ref={layer} aria-hidden="true" />
      <canvas className="portrait-light" hidden aria-hidden="true" />
      <CornerPixels />
    </div>
  );
}
export function PortfolioHero({ destinations = links, intro = true }) {
  const hero = React.useRef(null);
  React.useEffect(() => {
    const root = hero.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const params = new URLSearchParams(location.search);
    const preview = params.get("tilt") === "on" || params.get("intro") === "play";
    function center() {
      root.classList.remove("tilting");
      root.style.removeProperty("--tilt-x");
      root.style.removeProperty("--tilt-y");
    }
    function tilt(event) {
      if (event.pointerType === "touch" || (reduced.matches && !preview)) return;
      const box = root.getBoundingClientRect();
      const height = Math.min(window.innerHeight, box.bottom) - Math.max(0, box.top);
      root.classList.add("tilting");
      root.style.setProperty("--tilt-x", 2 * (event.clientX - box.left) / box.width - 1);
      root.style.setProperty("--tilt-y", 2 * (event.clientY - Math.max(0, box.top)) / height - 1);
    }
    root.addEventListener("pointermove", tilt);
    root.addEventListener("pointerleave", center);
    window.addEventListener("blur", center);
    reduced.addEventListener("change", center);
    return () => {
      root.removeEventListener("pointermove", tilt);
      root.removeEventListener("pointerleave", center);
      window.removeEventListener("blur", center);
      reduced.removeEventListener("change", center);
    };
  }, []);
  return (
    <div className="hero" ref={hero}>
      <FrameLens />
      <HeroEntrance intro={intro} />
      <div className="composition">
        <canvas className="window-shadow" aria-hidden="true" />
        <Breeze />
        <nav aria-label="Portfolio">
          {Object.entries(destinations).map(([label, href]) => (
            <a key={label} href={href}>{label}</a>
          ))}
        </nav>
        <header>
          <h1>Ashish Negi</h1>
          <p>Web dev and designer</p>
        </header>
        <Portrait />
        <section>
          <h2>Design with <span>Intent</span></h2>
          <p>
            <span>Logic on one side.</span>{" "}
            <span>Creativity on the other.</span>{" "}
            <span>Same person, same build.</span>
          </p>
        </section>
      </div>
      <FilmGrain />
    </div>
  );
}

function Portfolio({ page, hash, intro }) {
  const gallery = page === "work";
  const profile = page === "profile";
  React.useEffect(() => {
    document.title = profile ? (hash === "#skills" ? "Skills" : "About") + " — Ashish Negi"
      : gallery ? "Selected Work — Ashish Negi" : "Ashish Negi — Web dev and designer";
  }, [gallery, hash, profile]);
  if (profile) return <About skills={hash === "#skills"} />;
  return gallery ? <Work /> : <main><PortfolioHero intro={intro} /></main>;
}

createRoot(document.getElementById("root")).render(<PageTransition Page={Portfolio} />);
