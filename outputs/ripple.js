const vertex = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = vec2(position.x, -position.y) * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D portrait;
uniform sampler2D flow;
void main() {
  vec2 pull = (texture2D(flow, uv).rg * 255. - 128.) / 3200.;
  vec2 source = uv - pull;
  vec4 pixel = texture2D(portrait, source);
  vec2 fringe = pull * (.22 / (1. + 22. * length(pull)));
  pixel.r = texture2D(portrait, source - fringe).r;
  pixel.b = texture2D(portrait, source + fringe).b;
  gl_FragColor = vec4(pixel.rgb * pixel.a, pixel.a);
}`;

const side = 96;
function gpu(photo, canvas) {
  canvas.hidden = true;
  const gl = canvas.getContext("webgl", { antialias: false, alpha: true });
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
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
  const flow = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, flow);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program,"flow"),1);
  return {
    resize(size) { gl.viewport(0,0,size,size); },
    paint(map) {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,side,side,0,gl.RGBA,gl.UNSIGNED_BYTE,map);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose() {
      gl.deleteTexture(flow);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}

// The embedded browser may lack WebGL. Use the same displacement field
// and interpolate the original pixels, including the cutout's alpha.
function software(photo,canvas) {
  const ctx=canvas.getContext("2d");
  let input,output;
  function sample(index, fraction, channel) {
    return input[index+channel]*(1-fraction)+input[index+4+channel]*fraction;
  }
  return {
    resize(size) {
      ctx.drawImage(photo,0,0,size,size);
      input=ctx.getImageData(0,0,size,size).data;
      output=ctx.createImageData(size,size);
    },
    paint(map) {
      const size=canvas.width, out=output.data;
      out.set(input);
      const pitch=size/side;
      for(let j=0;j<side-1;j++) for(let i=0;i<side-1;i++) {
        const a=4*(j*side+i), b=a+4*side;
        if(!map[a+2]&&!map[a+6]&&!map[b+2]&&!map[b+6]) continue;
        for(let y=Math.ceil((j+.5)*pitch-.5);y<(j+1.5)*pitch-.5;y++) {
          const v=(y+.5)/pitch-j-.5;
          const left=map[a]*(1-v)+map[b]*v-128;
          const right=map[a+4]*(1-v)+map[b+4]*v-128;
          const top=map[a+1]*(1-v)+map[b+1]*v-128;
          const bottom=map[a+5]*(1-v)+map[b+5]*v-128;
          for(let x=Math.ceil((i+.5)*pitch-.5);x<(i+1.5)*pitch-.5;x++) {
            const u=(x+.5)/pitch-i-.5;
            const dx=(left+(right-left)*u)*size/3200;
            const dy=(top+(bottom-top)*u)*size/3200;
            const k=4*(y*size+x);
            const fringe=.22/(1+22*Math.sqrt(dx*dx+dy*dy)/size);
            for(let c=0;c<4;c++) {
              const gain=c===0 ? 1+fringe : c===2 ? 1-fringe : 1;
              const sx=Math.max(0,Math.min(size-1.001,x-dx*gain));
              const sy=Math.max(0,Math.min(size-1.001,y-dy*gain));
              const index=4*(Math.floor(sy)*size+Math.floor(sx));
              const fx=sx%1, fy=sy%1;
              out[k+c]=sample(index,fx,c)*(1-fy)+sample(index+size*4,fx,c)*fy;
            }
          }
        }
      }
      ctx.putImageData(output,0,0);
    },
    dispose() {}
  };
}

// Each short piece of the stroke pulls the photo along its tangent.
// A damped spring gives the pull a delayed peak and a small recoil.
function displacement(strokes,now,map,field,drift,reduced) {
  field.fill(0);
  drift.fill(0);
  for(const stroke of strokes) {
    const {x,y,dx,dy,time}=stroke;
    const t=reduced ? .13 : (now-time-48)/1000;
    if(t<=0) continue;
    const impulse=Math.sin(12*t)*Math.exp(-6*t)*.63;
    // Pieces keep moving briefly after the continuous surface springs back.
    const age = Math.min(1,t/.72);
    const travel = (reduced ? 11 : 4.7)*age*(1-age)**2.5;
    const radius=.132+Math.min(.045,Math.hypot(dx,dy)*.6);
    const cx=x-dx*.45, cy=y-dy*.45;
    const range=radius*1.5;
    for(let j=Math.max(0,Math.floor((cy-range)*side));j<Math.min(side,(cy+range)*side);j++){
      const v=(j+.5)/side;
      const band=.012*Math.sin(v*73+t*5)+.006*Math.cos(v*146-t*7);
      for(let i=Math.max(0,Math.floor((cx-range)*side));i<Math.min(side,(cx+range)*side);i++){
        const u=(i+.5)/side;
        const px=(u-cx+band)*.92, py=(v-cy+.012*Math.sin(u*55-t*4))*1.1;
        const d=(px*px+py*py)/(radius*radius);
        if(d>=1) continue;
        const w=impulse*(1-d)**2*(1+.10*Math.sin(v*163+t*9));
        const k=2*(j*side+i);
        field[k]+=dx*w;
        field[k+1]+=dy*w;
        const push = travel*(1-d)**1.6;
        drift[k]+=dx*push;
        drift[k+1]+=dy*push;
      }
    }
  }
  for(let k=0;k<side*side;k++) {
    const x=field[k*2], y=field[k*2+1];
    const scale=3200/Math.sqrt(1+(x*x+y*y)/.0011);
    const a=Math.round(x*scale), b=Math.round(y*scale);
    map[4*k]=128+a;
    map[4*k+1]=128+b;
    map[4*k+2]=a||b?255:0;
  }
}

// A piece keeps its original color and its own trajectory throughout the
// stroke. Sampling once prevents the fragments from flickering as they move.
function pixelPieces(photo,canvas) {
  const ctx = canvas.getContext("2d");
  const tile = document.createElement("canvas");
  tile.width = tile.height = side;
  const source = tile.getContext("2d");
  source.drawImage(photo,0,0,side,side);
  const pixels = source.getImageData(0,0,side,side).data;
  const pieces = [];
  let seed = 173;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }
  for (let i=0; i<side*side; i++) {
    if (pixels[i*4+3]<100 || random()>.46) continue;
    const speed = .25+random()**2*1.2;
    pieces.push({
      i, x:i%side, y:Math.floor(i/side),
      speed, scatter:(random()-.5)*.64,
      scale:.46+random()*.61, threshold:.001+random()*.009,
      width:random()<.16 && i%side<side-1 ? 2 : 1,
    });
  }
  return function paint(drift) {
    const size=canvas.width, pitch=size/side;
    ctx.clearRect(0,0,size,size);
    ctx.imageSmoothingEnabled=false;
    for (const {i,x,y,speed,scatter,scale,threshold,width} of pieces) {
      const dx=drift[2*i], dy=drift[2*i+1];
      const distance=Math.hypot(dx,dy);
      if(distance<=threshold) continue;
      const amount=Math.min(1,(distance-threshold)/.019);
      const gain=size/Math.sqrt(1+(distance/.062)**2);
      const tx=gain*(dx*speed-dy*scatter);
      const ty=gain*(dy*speed+dx*scatter);
      const edge=Math.max(1,Math.round(pitch*scale*(.6+.4*amount)));
      const left=Math.round((x+.5)*pitch+tx-edge*.5);
      const top=Math.round((y+.5)*pitch+ty-edge*.5);
      // Separate the two color edges as a fragment accelerates outwards.
      const split = Math.min(edge*.32, Math.abs(tx)*.11 + Math.abs(ty)*.07);
      ctx.globalAlpha = amount*(.15 + .36*scale);
      ctx.fillStyle = "#ff3458";
      ctx.fillRect(left-split,top,split,edge);
      ctx.fillStyle = "#00c6e0";
      ctx.fillRect(left+edge*width,top,split,edge);
      ctx.globalAlpha=amount*.94;
      ctx.drawImage(tile,x,y,width,1,left,top,edge*width,edge);
    }
  };
}

export function attachRipple(photo,canvas,pieces) {
  const strokes=[];
  const map=new Uint8Array(side*side*4);
  const field=new Float32Array(side*side*2);
  const drift=new Float32Array(side*side*2);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let renderer,paintPieces,prev,frame=0;
  let headingX=0, headingY=0;
  pieces.hidden=true;
  canvas.hidden=true;
  function restore() {
    pieces.hidden=true;
    canvas.hidden=true;
    photo.style.opacity="";
  }
  function animate(now) {
    frame=0;
    while(strokes.length && now-strokes[0].time>830) strokes.shift();
    if(!strokes.length) return restore();
    displacement(strokes,now,map,field,drift,reduced.matches);
    renderer.paint(map);
    paintPieces(drift);
    pieces.hidden=false;
    canvas.hidden=false;
    photo.style.opacity="0";
    if(!reduced.matches) frame=requestAnimationFrame(animate);
  }
  function move(event) {
    if(!photo.naturalWidth) return;
    const box=photo.getBoundingClientRect();
    const x=(event.clientX-box.left)/box.width, y=(event.clientY-box.top)/box.height;
    const time=performance.now();
    const last=prev;
    prev={x,y,time};
    if(!last) return;
    const dx=x-last.x, dy=y-last.y;
    if(!dx&&!dy) return;
    if(!renderer) {
      renderer=gpu(photo,canvas)||software(photo,canvas);
      paintPieces=pixelPieces(photo,pieces);
    }
    const size=Math.min(1254,Math.round(box.width*devicePixelRatio));
    if(canvas.width!==size||canvas.height!==size) {
      canvas.width=canvas.height=size;
      pieces.width=pieces.height=size;
      renderer.resize(size);
    }
    const length=Math.hypot(dx,dy);
    if(reduced.matches) {
      // Direct manipulation only: retain a small pull even for one-pixel
      // pointer events. No autonomous animation or recoil between events.
      const mix=1-Math.exp(-length/.025);
      headingX += mix*(dx/length-headingX);
      headingY += mix*(dy/length-headingY);
      strokes.length=0;
      strokes.push({x,y,dx:headingX*.018,dy:headingY*.018,time});
      for(let i=1;i<=3;i++) {
        strokes.push({x:x-headingX*i*.033,y:y-headingY*i*.033,
          dx:headingX*.013,dy:headingY*.013,time});
      }
    } else {
      const count=Math.min(24,Math.ceil(length/.035));
      for(let i=1;i<=count;i++) {
        strokes.push({x:last.x+dx*i/count,y:last.y+dy*i/count,
          dx:dx/count,dy:dy/count,time});
      }
    }
    if(strokes.length>160) strokes.splice(0,strokes.length-160);
    if(!frame) frame=requestAnimationFrame(animate);
  }
  function leave() {
    prev=null;
    headingX=headingY=0;
    if(reduced.matches) { strokes.length=0; restore(); }
  }
  photo.addEventListener("pointerenter",move);
  photo.addEventListener("pointermove",move);
  photo.addEventListener("pointerleave",leave);
  return ()=>{
    cancelAnimationFrame(frame);
    photo.removeEventListener("pointerenter",move);
    photo.removeEventListener("pointermove",move);
    photo.removeEventListener("pointerleave",leave);
    renderer?.dispose();
    restore();
  };
}


