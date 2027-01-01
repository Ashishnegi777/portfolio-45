import { previewWind, wind } from "./wind.js";

const grid = 112;
const stride = grid + 1;
const windRows = Math.ceil(grid * .35);
const lifetime = .86;

// Each pointer segment pushes a broad strip across the portrait. The center
// follows the gesture while the shoulders of the wave lag and spring back.
function updateField(field, strokes, now, gust, reduced) {
  field.fill(0);
  const t = now / 1000;
  if (gust) {
    for (let j=0; j<windRows; j++) for (let i=0; i<=grid; i++) {
      const u=i/grid, v=j/grid, k=3*(j*stride+i);
      const edge=Math.min(1,Math.max(0,(Math.abs(u-.5)-.15)*22));
      const weight=Math.max(0,Math.min(1,(.19+.154*edge-v)*8,(.28-Math.abs(u-.5))*20));
      if (!weight) continue;
      const force=weight*weight*gust/3200;
      const wave=5*t+24*u+9*v;
      field[k]=force*(29+10*Math.sin(wave)+6*Math.sin(2*wave+12*v));
      field[k+1]=force*(8-8*Math.cos(wave)-4*Math.cos(3*wave));
    }
  }
  for (const {x, y, dx, dy, time} of strokes) {
    const age = Math.max(0, (now-time)/1000);
    const response = Math.sin(10*age) * Math.exp(-5.8*age);
    const pull = (reduced ? .16 : .68) * response;
    const blur = Math.hypot(dx, dy*.55) * Math.abs(pull);
    const radius = .175 + .055 * age;
    const center = y + dy * response;
    for (let j=Math.max(0,Math.floor((center-radius)*grid)); j<=Math.min(grid,(center+radius)*grid); j++) {
      const v = (j/grid-center)/radius;
      const band = Math.max(0, 1-v*v) ** 3;
      for (let i=0; i<=grid; i++) {
        const u = i/grid - x;
        const weight = band/(1+9*u*u);
        const k = 3*(j*stride+i);
        field[k] -= dx*pull*weight;
        field[k+1] -= (dy*.44 + dx*u*v*.78)*pull*weight;
        field[k+2] += blur*weight;
      }
    }
  }
  // Smoothly limit overlapping swipes so fast reversals never tear the face.
  if (strokes.length) for (let k=0; k<field.length; k+=3) {
    field[k] /= Math.sqrt(1 + (field[k]/.058)**2);
    field[k+1] /= Math.sqrt(1 + (field[k+1]/.047)**2);
    if (field[k+2]) field[k+2] = .064 * Math.tanh(field[k+2]/.115);
  }
}

const vertex = `
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = vec2(position.x, -position.y) * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 vUv;
uniform sampler2D portrait;
uniform sampler2D flow;
void main() {
  vec3 sampleFlow = texture2D(flow,(vUv * ${grid}. + .5)/${stride}.).rgb * 255.;
  vec2 offset = (sampleFlow.rg - 128.) / vec2(2100., 2450.);
  vec2 uv = vUv + offset;
  float blur = sampleFlow.b / 3300.;
  vec4 color = texture2D(portrait, uv);
  if (blur > .0004) {
    vec2 stretch = vec2(blur, offset.y * .42);
    for (int i=1; i<=6; i++) {
      float d = float(i) / 7.;
      vec2 stepUV = stretch * d;
      color += (texture2D(portrait,uv-stepUV) + texture2D(portrait,uv+stepUV)) * (1.-d);
    }
    color /= 7.;
  }
  gl_FragColor = color;
}`;

// Resample once per display size, before applying the animated displacement.
function drawPortrait(ctx, photo, size) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, size, size);
}

function gpu(photo, canvas) {
  canvas.hidden = true;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: true, depth: false });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.uniform1i(gl.getUniformLocation(program, "portrait"), 0);
  const flow = gl.createTexture();
  const bytes = new Uint8Array(stride*stride*4);
  const hair = bytes.subarray(0, stride*windRows*4);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, flow);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, "flow"), 1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,stride,stride,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  let textureSize, wasActive = true;
  return {
    paint(field, active) {
      if (textureSize !== canvas.width) {
        textureSize = canvas.width;
        const scaled = document.createElement("canvas");
        scaled.width = scaled.height = textureSize;
        drawPortrait(scaled.getContext("2d"), photo, textureSize);
        gl.activeTexture(gl.TEXTURE0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scaled);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.activeTexture(gl.TEXTURE1);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      // Clear the final swipe once, then upload only the rows touched by wind.
      const full = active || wasActive;
      wasActive = active;
      const upload = full ? bytes : hair;
      for (let i=0, k=0; i<upload.length; i+=4, k+=3) {
        bytes[i] = 128 + Math.round(2100*field[k]);
        bytes[i+1] = 128 + Math.round(2450*field[k+1]);
        bytes[i+2] = Math.round(3300*field[k+2]);
        bytes[i+3] = 255;
      }
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,stride,full ? stride : windRows,gl.RGBA,gl.UNSIGNED_BYTE,upload);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(flow);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}

// Canvas uses the same field and fewer blur samples on devices without WebGL.
function software(photo, canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let size, source, result, hair, wasActive;
  function read(field, k, fx, fy) {
    const b=k+stride*3;
    return (field[k]*(1-fx)+field[k+3]*fx)*(1-fy)
      +(field[b]*(1-fx)+field[b+3]*fx)*fy;
  }
  function sample(x,y,c) {
    x=Math.min(size-1.001,Math.max(0,x));
    y=Math.min(size-1.001,Math.max(0,y));
    const p=4*(Math.floor(y)*size+Math.floor(x))+c, q=p+4*size;
    const rx=x%1, ry=y%1;
    return (source[p]*(1-rx)+source[p+4]*rx)*(1-ry)
      +(source[q]*(1-rx)+source[q+4]*rx)*ry;
  }
  return {
    paint(field, active) {
      if (size !== canvas.width) {
        size=canvas.width;
        drawPortrait(ctx, photo, size);
        source=ctx.getImageData(0,0,size,size).data;
        result=ctx.createImageData(size,size);
        hair=source.subarray(0,4*size*Math.ceil(size*windRows/grid));
        wasActive=true;
      }
      const out=result.data;
      const dirty=active || wasActive ? source : hair;
      wasActive=active;
      out.set(dirty);
      const rows=active ? size : hair.length/(4*size);
      // Include a grid cell either side for bilinear interpolation.
      const left=active ? 0 : Math.floor(size*(.22-1/grid));
      const right=active ? size : Math.ceil(size*(.78+1/grid));
      for (let y=0;y<rows;y++) {
        const v=y*grid/size, fy=v%1;
        for (let x=left;x<right;x++) {
          const u=x*grid/size, fx=u%1;
          const a=3*(Math.floor(v)*stride+Math.floor(u));
          const dx=read(field,a,fx,fy)*size, dy=read(field,a+1,fx,fy)*size;
          const blur=active ? read(field,a+2,fx,fy)*size : 0;
          if (!dx && !dy && !blur) continue;
          const sx=x+dx, sy=y+dy, k=4*(y*size+x);
          for(let c=0;c<4;c++) {
            let color=sample(sx,sy,c);
            if (blur>.4) {
              for(let tap=1;tap<=3;tap++) {
                const f=tap/4;
                color+=(1-f)*(sample(sx-blur*f,sy-dy*.42*f,c)+sample(sx+blur*f,sy+dy*.42*f,c));
              }
              color/=4;
            }
            out[k+c]=color;
          }
        }
      }
      ctx.putImageData(result,0,0,0,0,size,dirty.length/(4*size));
    },
    dispose() {}
  };
}

export function attachWave(photo, canvas) {
  const stage = photo.closest(".composition");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const field = new Float32Array(stride * stride * 3);
  const strokes = [];
  let renderer, frame, previous, lastPaint = 0;
  let width = photo.clientWidth;
  const observer = new ResizeObserver(() => { width = photo.clientWidth; });
  observer.observe(photo);
  canvas.hidden = true;

  function restore() {
    canvas.hidden = true;
    photo.style.opacity = "";
  }
  function schedule() {
    if (!frame && !document.hidden && photo.complete && photo.naturalWidth)
      frame = requestAnimationFrame(render);
  }
  function render(now) {
    frame = 0;
    const breeze = previewWind || !motion.matches;
    while (strokes.length && now-strokes[0].time > lifetime*1000) strokes.shift();
    const idle = strokes.length === 0;
    if (idle && !breeze) return restore();
    if (stage.classList.contains("entering") || document.body.classList.contains("changing-page")
      || (idle && now - lastPaint < 32)) return schedule();
    if (!renderer) {
      try {
        renderer = gpu(photo, canvas) || software(photo, canvas);
      } catch (error) {
        console.warn("Portrait shader unavailable", error);
        restore();
        return;
      }
      if (!renderer) return restore();
    }
    // Match physical pixels on Retina displays and 3x phones while bounding GPU memory.
    const size = Math.min(2560, Math.max(1, Math.round(width * devicePixelRatio)));
    if (canvas.width !== size || canvas.height !== size) canvas.width = canvas.height = size;
    lastPaint = now;
    updateField(field, strokes, now, breeze ? wind(now/1000) : 0, !breeze);
    renderer.paint(field, !idle);
    canvas.hidden = false;
    photo.style.opacity = "0";
    schedule();
  }
  function move(event) {
    if (!width) return;
    const x = event.offsetX / width;
    const y = event.offsetY / width;
    const time = performance.now();
    if (previous) {
      const dx=x-previous.x, dy=y-previous.y;
      if (Math.hypot(dx,dy) > .0001) {
        strokes.push({x:x-dx*.5,y:y-dy*.5,dx,dy,time});
        if (strokes.length>96) strokes.shift();
        schedule();
      }
    }
    previous={x,y};
  }
  function leave() {
    previous=null;
  }
  function visibility() {
    if (document.hidden) {
      previous=null;
      strokes.length=0;
      cancelAnimationFrame(frame);
      frame = 0;
    } else schedule();
  }
  function lost(event) {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    renderer = null;
    restore();
  }
  const events = {pointerenter:move, pointermove:move, pointerleave:leave, pointercancel:leave, load:schedule};
  for (const [name,fn] of Object.entries(events)) photo.addEventListener(name,fn);
  motion.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", visibility);
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", schedule);
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    for (const [name,fn] of Object.entries(events)) photo.removeEventListener(name,fn);
    motion.removeEventListener("change", schedule);
    document.removeEventListener("visibilitychange", visibility);
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", schedule);
    renderer?.dispose();
    restore();
  };
}


