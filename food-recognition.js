// Run inference off the main thread. Only the public weights are downloaded.
function foodWorker() {
  function classify(bytes, pixels) {
    const length = new DataView(bytes).getUint32(0, true);
    const { labels, layers } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
    let offset = 4 + length;
    let size = 192, channels = 3;
    let input = new Float32Array(size * size * channels);
    for (let i = 0; i < input.length; i++) input[i] = (pixels[i + Math.floor(i / 3)] - 128) / 128;
    for (const [layer, [outputs, step, depthwise]] of layers.entries()) {
      const final = layer === layers.length - 1;
      if (final) {
        const pooled = new Float32Array(channels);
        for (let i = 0; i < input.length; i++) pooled[i % channels] += input[i] / (size * size);
        input = pooled;
        size = 1;
      }
      const kernel = depthwise || layer === 0 ? 3 : 1;
      const scale = new Float32Array(bytes, offset, outputs);
      const bias = new Float32Array(bytes, offset + outputs * 4, outputs);
      offset += outputs * 8;
      const weights = new Int8Array(bytes, offset, kernel * kernel * (depthwise ? 1 : channels) * outputs);
      offset += weights.length;
      const width = Math.ceil(size / step);
      const pad = Math.floor(((width - 1) * step + kernel - size) / 2);
      const result = new Float32Array(width * width * outputs);
      for (let y = 0; y < width; y++) {
        for (let x = 0; x < width; x++) {
          const dest = (y * width + x) * outputs;
          for (let ky = 0; ky < kernel; ky++) {
            const iy = y * step + ky - pad;
            if (iy < 0 || iy >= size) continue;
            for (let kx = 0; kx < kernel; kx++) {
              const ix = x * step + kx - pad;
              if (ix < 0 || ix >= size) continue;
              const src = (iy * size + ix) * channels;
              const base = (ky * kernel + kx) * outputs;
              if (depthwise) {
                for (let j = 0; j < outputs; j++) result[dest+j] += input[src+j] * weights[base+j];
              } else {
                for (let k = 0; k < channels; k++) {
                  const value = input[src+k];
                  if (!value) continue;
                  const start = base * channels + k * outputs;
                  for (let j = 0; j < outputs; j++) result[dest+j] += value * weights[start+j];
                }
              }
            }
          }
          for (let j = 0; j < outputs; j++) {
            const v = result[dest+j] * scale[j] + bias[j];
            result[dest+j] = final ? v : Math.min(6, Math.max(0, v));
          }
        }
      }
      input = result;
      size = width;
      channels = outputs;
    }
    const max = Math.max(...input);
    const scores = input.map(v => Math.exp(v - max));
    const sum = scores.reduce((a,b) => a+b, 0);
    return labels.map((name,i) => ({name, score:scores[i]/sum})).sort((a,b) => b.score-a.score).slice(0,5);
  }
  self.onmessage = async function (event) {
    try {
      const response = await fetch(event.data.url, {credentials:"omit", referrerPolicy:"no-referrer", cache:"force-cache"});
      if (!response.ok) throw Error();
      const bytes = await response.arrayBuffer();
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const hex = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,"0")).join("");
      if (hex !== "1bf349271c55c5892740ff6dbc4f19e33f8782da5e505f1ee86b31400587c789") throw Error();
      // Blend two views when the central crop is inconclusive. These are
      // competing labels for the same meal, never separate ingredients.
      const main=classify(bytes,event.data.pixels);
      if(main[0].score>=.85) {self.postMessage(main);return;}
      const context=classify(bytes,event.data.context);
      const scores=new Map(main.map(({name,score})=>[name,.6*score]));
      for(const {name,score} of context) scores.set(name,(scores.get(name)||0)+.4*score);
      self.postMessage(Array.from(scores,([name,score])=>({name,score})).sort((a,b)=>b.score-a.score).slice(0,5));
    } catch { self.postMessage(null); }
  };
}

function recognizeFood(source) {
  const square = document.createElement("canvas");
  square.width = square.height = 192;
  const ctx = square.getContext("2d");
  const w=source.width, h=source.height, side=Math.min(w,h);
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(source,(w-side)/2,(h-side)/2,side,side,0,0,192,192);
  const pixels = ctx.getImageData(0,0,192,192).data;
  // Preserve aspect ratio for portrait shots. For a square photo, zoom in
  // slightly instead of evaluating the very same pixels twice.
  const scale=192/Math.max(w,h)*(Math.max(w,h)/side<1.1?1.22:1);
  ctx.fillStyle="#808080";
  ctx.fillRect(0,0,192,192);
  ctx.drawImage(source,(192-w*scale)/2,(192-h*scale)/2,w*scale,h*scale);
  const context=ctx.getImageData(0,0,192,192).data;
  const script = URL.createObjectURL(new Blob(["(",foodWorker.toString(),")()"], {type:"text/javascript"}));
  return new Promise(resolve => {
    let worker;
    const timeout = setTimeout(() => finish(null), 25000);
    function finish(result) {
      clearTimeout(timeout);
      if (worker) worker.terminate();
      URL.revokeObjectURL(script);
      resolve(result);
    }
    try {
      worker = new Worker(script);
      worker.onmessage = event => finish(event.data);
      worker.onerror = () => finish(null);
      const url = new URL("assets/food/aiy-v1.bin",cloudMode ? BOOK_GUEST_URL : document.baseURI).href;
      worker.postMessage({url,pixels,context},[pixels.buffer,context.buffer]);
    } catch { finish(null); }
  });
}
