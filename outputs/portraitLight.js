// The softbox moves in portrait space. Only render the change in exposure:
// the full-resolution photograph supplies the texture, highlights and grain.
const size = 320;
const step = 1254 / size;

function smooth(a, b, value) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t*t*(3 - 2*t);
}

// Broad forms measured in the source portrait's pixel coordinates.
// The height field is used for lighting only, never to move image pixels.
function surface(x, y) {
  const u = x - 640;
  const d = Math.abs(u);
  const ridge = (cx, cy, w, h) =>
    Math.exp(-(((d - cx) / w) ** 2 + ((y - cy) / h) ** 2));
  const head = 138 * Math.sqrt(Math.max(.02, 1 - (u/262)**2 - ((y-533)/410)**2));
  return head
    + 13 * ridge(89, 464, 89, 34)     // brow
    - 16 * ridge(95, 511, 59, 33)     // eye sockets
    + 19 * ridge(120, 583, 78, 55)    // cheeks
    + 31 * ridge(0, 573, 42, 86)      // bridge
    + 39 * ridge(0, 627, 47, 36)      // nose tip
    + 12 * ridge(47, 636, 24, 19)
    + 18 * ridge(0, 698, 102, 49)     // mouth
    + 27 * ridge(0, 805, 88, 49);     // chin
}

// Trace back toward the light to find where each point on the face sees
// the passing leaf. Its shadow tightens on the nose and spreads in recesses.
function passingLeaf(elapsed, left, up) {
  if (elapsed >= 2200) return;
  const t = elapsed / 1000;
  const cx = 732 - 165*t + 12*Math.sin(t*3.1);
  const cy = 260 + 495*t - 86*t*t;
  const angle = -.29 + .115*Math.sin(t*3 - 1.08);
  const c = Math.cos(angle), s = Math.sin(angle);
  const strength = .46 * smooth(0, 210, elapsed) * (1 - smooth(1550, 2200, elapsed));
  return (k, height) => {
    const z = height*step - 130;
    const x = (k % size + .5)*step + z*(.1 + .62*left) - cx;
    const y = (Math.floor(k / size) + .5)*step + z*(.44 + .66*up) - cy;
    const u = (x*c + y*s) / 223;
    const v = y*c - x*s;
    // A curved, tapered blade, with its widest part just behind centre.
    const width = 46 * (1-u*u) * (1+.2*u);
    const edge = Math.max(223*(Math.abs(u)-1), Math.abs(v - 18*u*u) - width);
    const blur = 27 - .17*z;
    return strength * (1 - smooth(-blur, blur, edge));
  };
}

export function portraitLight(canvas, photo) {
  if (!photo.complete || !photo.naturalWidth) return;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  canvas.width = canvas.height = size;
  ctx.drawImage(photo, 0, 0, size, size);
  const source = ctx.getImageData(0, 0, size, size).data;
  ctx.clearRect(0, 0, size, size);
  const shadow = ctx.createImageData(size, size);
  const depth = new Float32Array(size * size);
  const weight = new Float32Array(depth.length);
  const coverage = new Float32Array(depth.length);
  const pixels = [];
  for (let j = 38; j < 259; j++) {
    for (let i = 83; i < 237; i++) {
      const x = (i + .5) * step, y = (j + .5) * step;
      const k = j * size + i;
      depth[k] = surface(x, y) / step;
      const r = ((x-638)/232)**2 + ((y-534)/350)**2;
      if (r >= 1.32 || !source[4*k+3]) continue;
      // Protect the dark hair, pupils and bright catchlights from clipping.
      const tone = source[4*k+1] / 255;
      coverage[k] = source[4*k+3] * (1 - smooth(.68, 1.32, r));
      weight[k] = (.45 + .55 * smooth(.03, .36, tone)) * (1 - .83 * smooth(.86, 1, tone));
      pixels.push(k);
    }
  }

  // Surface normals are fixed. Once the light stops moving, only the
  // exposure changes, so reuse its final visibility for the entire fade.
  const normals = new Float64Array(pixels.length * 3);
  const direct = new Float64Array(pixels.length);
  for (let n = 0; n < pixels.length; n++) {
    const k = pixels[n];
    const nx = (depth[k+2] - depth[k-2]) * .25;
    const ny = (depth[k+2*size] - depth[k-2*size]) * .25;
    const length = Math.sqrt(1 + nx*nx + ny*ny);
    normals[3*n] = nx;
    normals[3*n+1] = ny;
    normals[3*n+2] = length;
  }
  function trace(left, up) {
    const front = Math.sqrt(1 - left*left - up*up);
    const dx = left / front, dy = up / front;
    // All samples share the same light direction for this frame.
    const ray = [];
    for (let h = 3; h <= 20; h += 3) {
      const x = dx*h, y = dy*h;
      const offset = Math.floor(x) + size*Math.floor(y);
      const a = x % 1, b = y % 1;
      ray.push({ offset, a, b, h, radius: 2 + h*.78 });
    }
    for (let n = 0; n < pixels.length; n++) {
      const k = pixels[n];
      const incidence = (front + normals[3*n]*left + normals[3*n+1]*up) / normals[3*n+2];
      const diffuse = smooth(-.48, .96, incidence);
      // Trace toward the broad source. A distant occluder produces a more
      // gradual transition than one just above the skin.
      let occlusion = 0;
      for (const { offset, a, b, h, radius } of ray) {
        const i = k - offset;
        const height = (depth[i]*(1-a) + depth[i-1]*a)*(1-b)
          + (depth[i-size]*(1-a) + depth[i-size-1]*a)*b;
        occlusion = Math.max(occlusion, (height - depth[k] - h + radius)/(2*radius));
      }
      // Smoothstep is monotonic, so only the strongest occluder needs it.
      const blocked = smooth(0, 1, occlusion);
      direct[n] = diffuse*(1 - .62*blocked);
    }
  }

  let lastSwing;
  return elapsed => {
    const swing = smooth(220, 2340, elapsed);
    const power = .49 * (1 - smooth(1150, 4600, elapsed));
    if (!power) {
      canvas.hidden = true;
      return;
    }
    const left = .87 - .59 * swing;
    const up = .27 + .30 * swing;
    if (swing !== lastSwing) {
      trace(left, up);
      lastSwing = swing;
    }
    const leaf = passingLeaf(elapsed, left, up);
    for (let n = 0; n < pixels.length; n++) {
      const k = pixels[n];
      const shade = weight[k] * power * (1 - direct[n]);
      const cast = leaf ? leaf(k, depth[k]) * (.44 + .56*direct[n]) : 0;
      shadow.data[4*k+3] = coverage[k] * (shade + (1-shade)*cast);
    }
    ctx.putImageData(shadow, 0, 0, 83, 38, 154, 221);
    canvas.hidden = false;
  };
}
