import React, { useEffect, useRef } from "react";

const vertex = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
uniform float frame;

// Decorrelate film exposures as well as neighboring grains.
float grain(vec2 cell, float exposure) {
  vec3 p = fract(vec3(cell, exposure) * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec2 p = floor(gl_FragCoord.xy);
  float fine = grain(p, frame) + grain(p.yx + 79., frame + 91.) - 1.;
  float coarse = grain(floor(p * .5), frame + 231.) - .5;
  // Overlay blending keeps neutral gray transparent and protects deep blacks.
  float density = clamp(.5 + .53 * fine + .23 * coarse, 0., 1.);
  gl_FragColor = vec4(vec3(density), 1.);
}`;

function webGLGrain(gl) {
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
  const exposure = gl.getUniformLocation(program, "frame");
  return {
    draw(frame) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(exposure, frame);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// Some embedded browsers disable WebGL. Synthesize fresh grain there too.
function softwareGrain(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const tile = document.createElement("canvas");
  tile.width = 353;
  tile.height = 317;
  const source = tile.getContext("2d");
  const pixels = source.createImageData(tile.width, tile.height);
  const colors = new Uint32Array(pixels.data.buffer);
  return {
    draw() {
      for (let i = 0; i < colors.length; i++) {
        const gray = Math.round(127.5 * (Math.random() + Math.random()));
        colors[i] = 0xff000000 | gray * 0x010101;
      }
      source.putImageData(pixels, 0, 0);
      ctx.fillStyle = ctx.createPattern(tile, "repeat");
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    },
    dispose() {},
  };
}

export default function FilmGrain() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
    let renderer = gl ? webGLGrain(gl) : softwareGrain(canvas);
    let timer, frame = 0;
    function resize() {
      const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(2600000 / (innerWidth * innerHeight)));
      canvas.width = Math.max(1, Math.round(innerWidth * scale));
      canvas.height = Math.max(1, Math.round(innerHeight * scale));
    }
    function expose() {
      renderer.draw(frame++ % 4096);
    }
    function sync() {
      clearInterval(timer);
      if (document.hidden || gl?.isContextLost()) return;
      expose();
      timer = setInterval(expose, 1000 / 24);
    }
    function lost(event) {
      event.preventDefault();
      clearInterval(timer);
    }
    function restored() {
      renderer = webGLGrain(gl);
      sync();
    }
    resize();
    sync();
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      renderer.dispose();
    };
  }, []);
  return <canvas className="film-grain" ref={ref} aria-hidden="true" />;
}
