/* Built-in 2D video studio: turns a post's scenes into an animated MP4/WebM in the browser.
   No server, no API: canvas animation + MediaRecorder (+ a soft generated music pad). */
window.Studio = (() => {
  const THEMES = {
    midnight: { name: "Midnight", bg: ["#0f1830", "#24346a"], accent: "#ff4d4d", accent2: "#ffb547", ink: "#ffffff", sub: "#c8d1ea" },
    sunrise: { name: "Sunrise", bg: ["#ff7a59", "#ffc65c"], accent: "#2a1b5e", accent2: "#ffffff", ink: "#22123f", sub: "#3d2a6b" },
    mint: { name: "Mint", bg: ["#0b3a37", "#138571"], accent: "#9cf2c9", accent2: "#ffe27a", ink: "#ffffff", sub: "#d2f1e6" },
    paper: { name: "Paper", bg: ["#f6f7fb", "#dbe3f5"], accent: "#2443d6", accent2: "#e3342b", ink: "#121a2c", sub: "#46516d" },
    neon: { name: "Neon", bg: ["#13002a", "#3b0b6e"], accent: "#00e5ff", accent2: "#ff3df2", ink: "#ffffff", sub: "#dccbff" },
    ember: { name: "Ember", bg: ["#1a0f0a", "#5a1f10"], accent: "#ff8a3d", accent2: "#ffd166", ink: "#fff6ec", sub: "#f2d3bd" }
  };
  const SIZES = { short: [1080, 1920], reel: [1080, 1920], post: [1080, 1350], video: [1920, 1080] };
  const FONT = '"Bricolage Grotesque","Onest",system-ui,sans-serif';

  // Build the slide list: title card, scenes, call-to-action card.
  function slides(post, account = {}) {
    let scenes = Array.isArray(post.scenes) && post.scenes.length ? post.scenes : null;
    if (!scenes) { // fall back to splitting the script or description into slides
      const src = (post.script || post.description || post.title || "").replace(/\[[^\]]*\]/g, " ");
      scenes = src.split(/(?<=[.!?])\s+/).filter(x => x.trim().length > 3).slice(0, 7).map(t => ({ heading: t.split(" ").slice(0, 7).join(" "), body: t.split(" ").slice(7, 28).join(" ") }));
    }
    const out = [{ kind: "title", heading: post.thumbnail_text || post.title || "Watch this", body: post.thumbnail_text ? post.title : "" }];
    scenes.forEach(s => out.push({ kind: "scene", heading: s.heading, body: s.body || "" }));
    out.push({ kind: "end", heading: post.cta || (account.platform === "instagram" ? "Follow for more" : "Subscribe for more"), body: account.handle || account.name || "" });
    let t = 0;
    out.forEach(s => {
      const words = (s.heading + " " + s.body).split(/\s+/).length;
      s.dur = s.kind === "title" ? 2.2 : s.kind === "end" ? 2.4 : Math.min(6, Math.max(2.8, 1.3 + words * 0.24));
      s.start = t; t += s.dur;
    });
    return { list: out, total: t };
  }

  const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const back = x => { x = Math.min(1, Math.max(0, x)); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  function rand(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let line = [];
    for (const w of words) {
      const test = [...line, w].join(" ");
      if (ctx.measureText(test).width > maxW && line.length) { lines.push(line); line = [w]; } else line.push(w);
    }
    if (line.length) lines.push(line);
    return lines;
  }

  function draw(ctx, W, H, t, show, theme, account) {
    const th = THEMES[theme] || THEMES.midnight, unit = Math.min(W, H) / 100, vertical = H > W;
    const cur = show.list.find(s => t >= s.start && t < s.start + s.dur) || show.list[show.list.length - 1];
    const idx = show.list.indexOf(cur), lt = t - cur.start;
    // background
    const g = ctx.createLinearGradient(0, 0, W * (0.6 + 0.4 * Math.sin(t / 6)), H);
    g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // drifting shapes
    const r = rand(7);
    for (let i = 0; i < 9; i++) {
      const x = r() * W + Math.sin(t * 0.4 + i) * unit * 6, y = r() * H + Math.cos(t * 0.3 + i * 2) * unit * 6, rad = unit * (4 + r() * 16);
      ctx.globalAlpha = 0.08 + r() * 0.08; ctx.fillStyle = i % 2 ? th.accent : th.accent2;
      ctx.beginPath(); i % 3 === 0 ? ctx.rect(x, y, rad * 1.4, rad * 1.4) : ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // slide transition
    const inP = ease(lt / 0.45), outP = ease((lt - (cur.dur - 0.35)) / 0.35);
    ctx.save();
    ctx.globalAlpha = Math.min(inP, 1 - outP);
    ctx.translate((1 - inP) * W * 0.08 - outP * W * 0.05, 0);
    const padX = W * (vertical ? 0.09 : 0.1), maxW = W - padX * 2;
    // accent bar
    ctx.fillStyle = th.accent;
    ctx.fillRect(padX, H * (vertical ? 0.3 : 0.3), unit * 14 * ease(lt / 0.6), unit * 1.6);
    // scene number
    if (cur.kind === "scene") {
      ctx.fillStyle = th.accent2; ctx.font = `700 ${unit * 4.2}px ${FONT}`;
      ctx.fillText(String(idx).padStart(2, "0"), padX, H * 0.3 - unit * 3);
    }
    // heading, word by word
    const hSize = unit * (cur.kind === "scene" ? (vertical ? 10.5 : 9.4) : (vertical ? 13.5 : 11.5));
    ctx.font = `700 ${hSize}px ${FONT}`; ctx.textBaseline = "top";
    const lines = wrap(ctx, cur.heading, maxW);
    let y = H * (vertical ? 0.34 : 0.36), n = 0;
    for (const line of lines) {
      let x = padX;
      for (const w of line) {
        const p = back((lt - 0.2 - n * 0.09) / 0.35);
        if (p > 0) {
          ctx.save(); ctx.translate(x, y + hSize * (1 - p) * 0.4); ctx.globalAlpha *= Math.min(1, p);
          ctx.fillStyle = n === 0 && cur.kind !== "end" ? th.accent : th.ink; ctx.fillText(w, 0, 0); ctx.restore();
        }
        x += ctx.measureText(w + " ").width; n++;
      }
      y += hSize * 1.12;
    }
    // body
    if (cur.body) {
      const bSize = unit * (vertical ? 5.8 : 4.8), bp = ease((lt - 0.35 - n * 0.09) / 0.5);
      ctx.font = `500 ${bSize}px "Onest",system-ui,sans-serif`; ctx.fillStyle = th.sub; ctx.globalAlpha *= bp;
      y += unit * 3;
      for (const line of wrap(ctx, cur.body, maxW)) { ctx.fillText(line.join(" "), padX, y + (1 - bp) * unit * 3); y += bSize * 1.4; }
    }
    ctx.restore();
    // progress dots
    const dots = show.list.length, dw = unit * 2.2, gap = unit * 1.2, totalW = dots * dw + (dots - 1) * gap;
    for (let i = 0; i < dots; i++) {
      ctx.fillStyle = i <= idx ? th.accent : th.sub; ctx.globalAlpha = i <= idx ? 1 : 0.35;
      ctx.fillRect((W - totalW) / 2 + i * (dw + gap), H * 0.06, dw, unit * 0.9);
    }
    ctx.globalAlpha = 1;
    // handle watermark
    ctx.font = `600 ${unit * (vertical ? 4 : 3)}px "Onest",system-ui,sans-serif`; ctx.fillStyle = th.sub; ctx.textBaseline = "alphabetic";
    ctx.fillText(account.handle || account.name || "", padX, H - H * (vertical ? 0.1 : 0.08));
    // overall progress bar
    ctx.fillStyle = th.accent; ctx.fillRect(0, H - unit * 0.8, W * Math.min(1, t / show.total), unit * 0.8);
  }

  // Soft chord pad that changes with each slide.
  // Soft chord pad that changes with each slide. Works on a live or an offline audio context.
  function musicInto(ac, destination, show, startAt) {
    const master = ac.createGain();
    master.gain.value = 0.11; master.connect(destination);
    const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]];
    show.list.forEach((sl, i) => chords[i % 4].forEach(f => {
      const o = ac.createOscillator(), gn = ac.createGain();
      o.type = "sine"; o.frequency.value = f; o.connect(gn); gn.connect(master);
      const t0 = startAt + sl.start, t1 = t0 + sl.dur;
      gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(0.33, t0 + 0.4); gn.gain.linearRampToValueAtTime(0.25, t1 - 0.3); gn.gain.linearRampToValueAtTime(0, t1 + 0.2);
      o.start(t0); o.stop(t1 + 0.3);
    }));
  }
  function music(ac, show, startAt) {
    const dest = ac.createMediaStreamDestination();
    musicInto(ac, dest, show, startAt);
    return dest.stream.getAudioTracks()[0];
  }
  const yieldNow = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }); // not throttled in background tabs

  function pickMime(withAudio) {
    const opts = withAudio
      ? ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]
      : ["video/mp4;codecs=avc1.42E01F", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    return opts.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
  }
  const supportsMp4 = () => pickMime(true).startsWith("video/mp4");

  // Live looping preview (no recording).
  function preview(canvas, post, account, theme, scale = 1) {
    const [W0, H0] = SIZES[post.format] || SIZES.short, W = Math.round(W0 * scale), H = Math.round(H0 * scale);
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d"), show = slides(post, account), t0 = performance.now();
    let raf, on = true;
    const loop = () => { if (!on) return; draw(ctx, W, H, ((performance.now() - t0) / 1000) % show.total, show, theme, account); raf = requestAnimationFrame(loop); };
    loop();
    return { stop: () => { on = false; cancelAnimationFrame(raf); }, total: show.total };
  }

  // Record the video in real time. Resolves to {blob, mime, ext, seconds}.
  async function renderRealtime(post, account, { canvas, theme = "midnight", withMusic = true, onProgress, onStage } = {}) {
    onStage && onStage("realtime");
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("This browser can't record video. Use Chrome or Edge on a computer.");
    const [W, H] = SIZES[post.format] || SIZES.short;
    canvas = canvas || document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d"), show = slides(post, account);
    draw(ctx, W, H, 0, show, theme, account);
    const stream = canvas.captureStream(30);
    let ac;
    if (withMusic) {
      try { ac = new AudioContext(); await ac.resume(); stream.addTrack(music(ac, show, ac.currentTime + 0.05)); } catch (_) { ac = null; }
    }
    const mime = pickMime(!!ac);
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: H > W ? 3000000 : 2200000 });
    const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise(res => rec.onstop = res);
    rec.start(1000);
    const t0 = performance.now();
    await new Promise(resolve => {
      const step = () => {
        const t = (performance.now() - t0) / 1000;
        draw(ctx, W, H, Math.min(t, show.total - 0.001), show, theme, account);
        onProgress && onProgress(Math.min(1, t / show.total));
        if (t >= show.total) return resolve();
        document.hidden ? setTimeout(step, 33) : requestAnimationFrame(step);
      };
      step();
    });
    rec.stop(); await done;
    stream.getTracks().forEach(tr => tr.stop()); ac && ac.close();
    const type = (mime || "video/webm").split(";")[0];
    return { blob: new Blob(chunks, { type }), mime: type, ext: type === "video/mp4" ? "mp4" : "webm", seconds: show.total, fast: false, music: !!ac };
  }

  // Fast path: draw each frame ourselves and hand it to the hardware encoder. Often several times faster than the video's length.
  // Returns null when this browser can't do it (no H.264 encoder, or music wanted but no AAC encoder).
  async function renderFast(post, account, { canvas, theme = "midnight", withMusic = true, onProgress, onStage } = {}) {
    if (!(window.VideoEncoder && window.VideoFrame && window.Mp4Muxer)) return null;
    const [W, H] = SIZES[post.format] || SIZES.short, FPS = 24;
    let codec = null;
    for (const c of ["avc1.640032", "avc1.640028", "avc1.4d0028"]) {
      try { if ((await VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: 3e6, framerate: FPS })).supported) { codec = c; break; } } catch (_) {}
    }
    if (!codec) return null;
    let SR = 44100, acodec = "mp4a.40.2", mcodec = "aac", audio = false;
    if (withMusic) {
      // AAC plays everywhere. If this browser can't encode it, Opus in MP4 still plays in Chrome/Edge/Firefox and keeps the music fast.
      for (const [ac, mc, sr] of [["mp4a.40.2", "aac", 44100], ["opus", "opus", 48000]]) {
        try { if (window.AudioEncoder && window.OfflineAudioContext && (await AudioEncoder.isConfigSupported({ codec: ac, sampleRate: sr, numberOfChannels: 2, bitrate: 96000 })).supported) { acodec = ac; mcodec = mc; SR = sr; audio = true; break; } } catch (_) {}
      }
      if (!audio) return null; // keep the music: record in real time instead
    }
    canvas = canvas || document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d"), show = slides(post, account);
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({ target, video: { codec: "avc", width: W, height: H }, audio: audio ? { codec: mcodec, sampleRate: SR, numberOfChannels: 2 } : undefined, fastStart: "in-memory", firstTimestampBehavior: "offset" });
    let err = null;
    if (audio) {
      onStage && onStage("music");
      const oac = new OfflineAudioContext(2, Math.ceil(SR * (show.total + 0.5)), SR);
      musicInto(oac, oac.destination, show, 0.05);
      const buf = await oac.startRendering();
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { err = e; } });
      aenc.configure({ codec: acodec, sampleRate: SR, numberOfChannels: 2, bitrate: 96000 });
      const L = buf.getChannelData(0), R = buf.getChannelData(1), CH = 4096, total = Math.min(buf.length, Math.ceil(SR * show.total));
      for (let o = 0; o < total; o += CH) {
        const n = Math.min(CH, total - o), data = new Float32Array(n * 2);
        data.set(L.subarray(o, o + n), 0); data.set(R.subarray(o, o + n), n);
        aenc.encode(new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o / SR * 1e6), data }));
      }
      await aenc.flush(); aenc.close();
      if (err) throw err;
    }
    onStage && onStage("frames");
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
    venc.configure({ codec, width: W, height: H, bitrate: H > W ? 3e6 : 2.4e6, framerate: FPS });
    const N = Math.ceil(show.total * FPS);
    for (let i = 0; i < N; i++) {
      if (err) throw err;
      draw(ctx, W, H, Math.min(i / FPS, show.total - 0.001), show, theme, account);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      venc.encode(frame, { keyFrame: i % 60 === 0 }); frame.close();
      while (venc.encodeQueueSize > 6) await yieldNow();
      if (i % 5 === 0) { onProgress && onProgress(i / N); await yieldNow(); }
    }
    onStage && onStage("finish");
    await venc.flush(); venc.close();
    if (err) throw err;
    muxer.finalize();
    return { blob: new Blob([target.buffer], { type: "video/mp4" }), mime: "video/mp4", ext: "mp4", seconds: show.total, fast: true, music: audio };
  }

  async function render(post, account, opts = {}) {
    opts.onStage && opts.onStage("prepare");
    await document.fonts?.ready;
    try { const fast = await renderFast(post, account, opts); if (fast) return fast; }
    catch (e) { console.warn("Fast render failed, recording in real time instead:", e); }
    return renderRealtime(post, account, opts);
  }

  return { THEMES, SIZES, slides, preview, render, supportsMp4 };
})();
