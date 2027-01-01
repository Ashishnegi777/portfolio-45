import React from "react";
import Arrow from "./Arrow.jsx";
import generX from "./projects/generx.webp";
import vedTrust from "./projects/vedtrust.webp";
import astorowala from "./projects/astorowala.webp";
import appelgren from "./projects/appelgren.webp";
import "./work.css";

const projects = [
  { name: "GenerX", image: generX, key: "generx", alt: "Dark computer vision website on a silver laptop",
    href: "https://generx-git-orchestra-ashishnegi777s-projects.vercel.app/?_vercel_share=XypHLXw6066ia5MeVRh9vL7nqNiAQ9RH" },
  { name: "VedTRUST", image: vedTrust, key: "vedtrust", alt: "Uttarakhand landscape on a laptop in warm sunlight",
    href: "https://ved-trust.vercel.app/" },
  { name: "Astrowala", image: astorowala, key: "astorowala", alt: "Blue astrology website with a circular star chart",
    href: "https://astrowala.com/" },
  { name: "Appelgren", image: appelgren, key: "appelgren", alt: "Wedding photography website on a laptop resting on an orange chair",
    href: "https://appelgren.vercel.app/" },
];

const count = projects.length;
export const workImages = projects.map(project => project.image);
const wrap = (value, length) => ((value % length) + length) % length;
const number = value => String(value).padStart(2, "0");
const home = location.protocol === "file:" ? "" : "./";

// Keep three copies on one track. Wrapping the offset by exactly one
// measured cycle keeps the gallery continuous in either direction.
function useReel(view, track, setActive) {
  const api = React.useRef(null);
  React.useLayoutEffect(() => {
    const pane = view.current;
    const strip = track.current;
    const cycle = strip.children[1];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let length, stops, active = 0, offset = 0, target = 0;
    let frame = 0, drag = null, lastTime = 0, speed = 0;

    function nearest(value) {
      let distance = Infinity, index = 0, stop = 0;
      stops.forEach((start, i) => {
        const candidate = start + length * Math.round((value-start)/length);
        if (Math.abs(candidate-value) < distance) {
          distance = Math.abs(candidate-value);
          index = i;
          stop = candidate;
        }
      });
      return {index, stop};
    }
    function paint() {
      // Keep the keyboard-accessible copy centered at the first project,
      // even when fractional sizing puts its stop just below zero.
      const x = wrap(offset + length / (2 * count), length) - length / (2 * count);
      strip.style.transform = "translate3d(" + (-length-x) + "px,0,0)";
      const index = nearest(offset).index;
      if (index !== active) {
        active = index;
        setActive(index);
      }
    }
    function measure() {
      const box = cycle.getBoundingClientRect();
      // ResizeObserver can run while the page transition scales the whole reel.
      length = cycle.offsetWidth;
      const scale = box.width / length;
      const narrow = matchMedia("(max-width:760px), (min-aspect-ratio:5/2), (max-height:520px)").matches;
      stops = Array.from(cycle.children, card => {
        const rect = card.getBoundingClientRect();
        return (rect.left - box.left) / scale - (narrow ? (pane.clientWidth - rect.width / scale)/2 : pane.clientWidth*87/1920);
      });
      if (!drag) {
        offset = target = stops[active];
        speed = 0;
      }
      paint();
    }
    function tick(time) {
      const dt = Math.max(0, Math.min(50, time-lastTime)) / 1000;
      lastTime = time;
      // Exact critically damped spring. Retain velocity as input changes,
      // including when a trackpad reverses direction mid-gesture.
      const rate = reduced.matches ? 32 : 10;
      const error = offset - target;
      const slope = speed + rate * error;
      const decay = Math.exp(-rate * dt);
      offset = target + (error + slope * dt) * decay;
      speed = (speed - rate * slope * dt) * decay;
      const settled = Math.abs(target-offset) < .08 && Math.abs(speed) < 1;
      if (settled) {
        offset = target = wrap(target, length);
        speed = 0;
      }
      paint();
      frame = settled ? 0 : requestAnimationFrame(tick);
    }
    function animate(value) {
      target=value;
      if (!frame) {
        lastTime=performance.now();
        frame=requestAnimationFrame(tick);
      }
    }
    function go(index, direction=0) {
      const start = stops[wrap(index,count)];
      let next = start + length*Math.round((target-start)/length);
      if (direction && direction*(next-target)<=0) next+=direction*length;
      animate(next);
    }
    function step(delta) { go(nearest(target).index+delta,delta); }
    function wheel(e) {
      if(e.ctrlKey || drag) return;
      e.preventDefault();
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const amount = horizontal ? e.deltaX : e.deltaY;
      const unit = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? pane.clientWidth : 1;
      const stride = length / count;
      const gain = horizontal ? 1 : Math.min(2.6, stride / 155);
      const delta = amount * unit * gain;
      // Limit queued motion on fast wheels. Never quantize a small gesture.
      const remaining = (target-offset)*delta < 0 ? 0 : target-offset;
      const limit = stride * (reduced.matches ? .9 : 1.8);
      animate(offset + Math.max(-limit,Math.min(limit,remaining+delta)));
    }
    function key(e) {
      if(e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key==="ArrowRight" || e.key==="ArrowLeft") {
        e.preventDefault();
        step(e.key==="ArrowRight"?1:-1);
      }
    }
    let moved = false;
    function click(e) {
      if (moved && e.detail > 0) e.preventDefault();
    }
    function down(e) {
      if (!e.isPrimary || e.button!==0) return;
      cancelAnimationFrame(frame);
      frame=0;
      speed=0;
      target=offset;
      moved = false;
      (e.target.closest("a") || pane).setPointerCapture(e.pointerId);
      drag={start:e.clientX,x:e.clientX,origin:offset,time:e.timeStamp,velocity:0};
    }
    function move(e) {
      if(!drag || !e.isPrimary) return;
      if (!moved) {
        if (Math.abs(e.clientX - drag.start) < 6) return;
        moved = true;
        pane.classList.add("dragging");
      }
      const dt=Math.max(8,e.timeStamp-drag.time);
      const sample=(drag.x-e.clientX)/dt;
      drag.velocity+=(sample-drag.velocity)*(1-Math.exp(-dt/42));
      drag.time=e.timeStamp;
      drag.x=e.clientX;
      offset=target=drag.origin+drag.start-e.clientX;
      paint();
    }
    function up(e) {
      if (!drag) return;
      const release=drag.velocity*1000*Math.exp(-Math.max(0,e.timeStamp-drag.time)/55);
      speed=reduced.matches ? 0 : Math.max(-length*2,Math.min(length*2,release));
      drag=null;
      pane.classList.remove("dragging");
      animate(offset+speed/10);
    }
    measure();
    api.current={go,step};
    const observer=new ResizeObserver(measure);
    observer.observe(pane);
    observer.observe(cycle);
    const listeners={click,pointerdown:down,pointermove:move,pointerup:up,lostpointercapture:up};
    for(const [event,fn] of Object.entries(listeners)) pane.addEventListener(event,fn);
    window.addEventListener("wheel",wheel,{passive:false});
    window.addEventListener("keydown",key);
    return ()=>{
      observer.disconnect();
      window.removeEventListener("wheel",wheel);
      window.removeEventListener("keydown",key);
      for(const [event,fn] of Object.entries(listeners)) pane.removeEventListener(event,fn);
      cancelAnimationFrame(frame);
    };
  }, [view,track,setActive]);
  return api;
}

export default function Work() {
  const [active,setActive]=React.useState(0);
  const [dark,setDark]=React.useState(false);
  const view=React.useRef(null), track=React.useRef(null);
  const reel=useReel(view,track,setActive);
  return (
    <main className={dark?"work night":"work"} aria-label="Selected work">
      <div className="work-top">
        <a href={home || "#"} className="back"><Arrow back/>Ashish Negi</a>
        <div className="project-index" role="group" aria-label="Choose a project">
          {projects.map(({name},i)=>(
            <button key={name} aria-label={name} aria-current={i===active?"true":undefined}
              onClick={()=>reel.current.go(i)}>
              {number(i+1)}{active===i && <span>{name}</span>}
            </button>
          ))}
        </div>
        <div className="work-actions">
          <a href={home+"#about"}>About</a>
          <button aria-label="Dark mode" aria-pressed={dark} onClick={()=>setDark(!dark)}><i /></button>
        </div>
      </div>
      <div className="reel" ref={view} aria-label="Project carousel" role="region">
        <div className="strip" ref={track}>
          {[-1,0,1].map(copy=>(
            <div className="cycle" key={copy} aria-hidden={copy!==0}>
              {projects.map(({name,key,image,alt,href},i)=>(
                <a key={key} className={"project "+key+(active===i?" current":"")}
                  href={href} target="_blank" rel="noopener noreferrer" draggable={false}
                  tabIndex={copy===0 ? 0 : -1} aria-label={name + " (opens in a new tab)"}
                  onFocus={e=>{ if (e.target.matches(":focus-visible")) reel.current.go(i); }}>
                  <img src={image} alt={alt} draggable={false} />
                  <span>{name}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="work-bottom">
        <div className="progress" aria-live="polite" aria-atomic="true">
          {number(active+1)}<span><i style={{width:(active+1)*100/count+"%"}} /></span>{number(count)}
        </div>
        <div className="reel-controls">
          <button aria-label="Previous project" onClick={()=>reel.current.step(-1)}><Arrow back /></button>
          <button aria-label="Next project" onClick={()=>reel.current.step(1)}><Arrow /></button>
        </div>
      </div>
    </main>
  );
}


