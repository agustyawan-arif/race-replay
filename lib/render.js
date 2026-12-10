import { atTime, clock, metricUpdateInterval } from "./activity";
import { branding, isSummaryFrame, replayTitle, siteUrl, summaryDuration, titleFont } from "./design";

const number = new Intl.NumberFormat("en-US");
const kilometers = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const courseKilometers = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

const ink = "#171619";
const white = "#fff8ee";
const red = "#ff1300";
const redPanel = "#f20e07";
const panel = "#1a171b45";
const soft = "#e5dbd2";
const lime = "#d7fa3a";
const limeEdge = "#eaff927d";
const energyPanel = "#151d155c";
const orange = "#ff7816";
const orangeDim = "#ff86298c";
const amber = "#ffc18b";
const cyan = "#23f5d3";
const cyanDim = "#23f5d36b";
const cyanLabel = "#b2fff1";
const lightLogos = new WeakMap();

function loadVideo(url) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";

  return new Promise((resolve, reject) => {
    const retry = "Coba pilih ulang atau ekspor ulang sebagai MP4 (H.264).";
    let seekingDuration = false;
    const timeout = setTimeout(() => fail(`Video terlalu lama dibuka. ${retry}`), 12000);

    function cleanup() {
      clearTimeout(timeout);
      video.removeEventListener("loadedmetadata", checkMetadata);
      video.removeEventListener("durationchange", checkMetadata);
      video.removeEventListener("error", handleError);
    }
    function fail(message) {
      cleanup();
      video.removeAttribute("src");
      video.load();
      reject(new Error(message));
    }
    function handleError() {
      fail(`Browser tidak bisa membaca video ini. ${retry}`);
    }
    function checkMetadata() {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) return;
      if (video.duration === Infinity) {
        if (!seekingDuration) {
          // Some recorded WebM clips reveal their duration only after seeking to the end.
          seekingDuration = true;
          video.currentTime = Number.MAX_SAFE_INTEGER;
        }
        return;
      }
      if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) {
        fail(`Durasi atau gambar video tidak bisa dibaca. ${retry}`);
        return;
      }
      cleanup();
      if (seekingDuration) video.currentTime = 0;
      resolve(video);
    }

    video.addEventListener("loadedmetadata", checkMetadata);
    video.addEventListener("durationchange", checkMetadata);
    video.addEventListener("error", handleError);
    video.src = url;
  });
}

export function loadMedia(url, type) {
  if (type === "video") return loadVideo(url);
  return new Promise((resolve, reject) => {
    const asset = new Image();
    asset.onload = () => resolve(asset);
    asset.onerror = () => reject(new Error("Browser tidak bisa membuka foto ini. Coba JPG, PNG, atau WebP."));
    asset.src = url;
  });
}

export function previewVideoFrame(video, time, redraw) {
  const events = ["loadeddata", "canplay", "seeked"];
  const deadline = performance.now() + 4000;
  let frame;
  function drawWhenReady() {
    if (video.seeking || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    redraw();
    return true;
  }
  function checkFrame(now) {
    // A paused video can become drawable without another media event.
    if (!drawWhenReady() && !video.error && now < deadline) frame = requestAnimationFrame(checkFrame);
  }

  for (const event of events) video.addEventListener(event, drawWhenReady);
  const videoFrame = video.requestVideoFrameCallback?.(drawWhenReady);
  const needsFirstFrame = video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && time === 0;
  const target = needsFirstFrame ? Math.min(.001, video.duration / 2) : time;
  if (video.currentTime !== target) video.currentTime = target;
  frame = requestAnimationFrame(checkFrame);

  return () => {
    cancelAnimationFrame(frame);
    if (videoFrame != null) video.cancelVideoFrameCallback?.(videoFrame);
    for (const event of events) video.removeEventListener(event, drawWhenReady);
  };
}

function text(ctx, content, x, y, size, { color = white, weight = 700, align = "left", mono = false, italic = false, maxWidth } = {}) {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.font = `${italic ? "italic " : ""}${weight} ${size}px ${mono ? "monospace" : "Arial, sans-serif"}`;
  ctx.fillText(content, x, y, maxWidth);
}

function line(ctx, points, color, width) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

function dot(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function backdrop(ctx, width, height, source) {
  ctx.fillStyle = "#1c2820";
  ctx.fillRect(0, 0, width, height);
  const sw = source?.videoWidth || source?.naturalWidth;
  const sh = source?.videoHeight || source?.naturalHeight;
  if (sw && sh && (!(source instanceof HTMLVideoElement) || source.readyState >= 2)) {
    const size = Math.max(width / sw, height / sh);
    ctx.drawImage(source, (width - sw * size) / 2, (height - sh * size) / 2, sw * size, sh * size);
  } else {
    const glow = ctx.createRadialGradient(width * .74, height * .30, 20, width * .55, height * .42, width * .9);
    glow.addColorStop(0, "#4b5d42");
    glow.addColorStop(1, "#19231b");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    // Abstract contour lines give the route a visual background without suggesting a real basemap.
    for (let i = 0; i < 20; i++) {
      const contour = Array.from({ length: 55 }, (_, step) => {
        const x = step * width / 54;
        return [x, i * height / 16 + 37 * Math.sin(step / 8 + i * .24) + 17 * Math.cos(step / 4 - i * .42)];
      });
      line(ctx, contour, "#e4f4be21", 1.4);
    }
  }
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "#13111466");
  shade.addColorStop(.29, "#13111416");
  shade.addColorStop(.58, "#13111400");
  shade.addColorStop(1, "#13111483");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}

function polygon(ctx, vertices, fill) {
  ctx.beginPath();
  ctx.moveTo(...vertices[0]);
  for (const vertex of vertices.slice(1)) ctx.lineTo(...vertex);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function lightLogoFor(image) {
  const cached = lightLogos.get(image);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = white;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  lightLogos.set(image, canvas);
  return canvas;
}

function drawHeader(ctx, images, enabled, darkBackdrop) {
  const logos = branding.filter(({ id }) => enabled[id] && images[id]?.naturalWidth);
  ctx.save();
  for (const { id, width, x } of logos) {
    const image = images[id];
    const height = width * image.naturalHeight / image.naturalWidth;
    const lightLogo = id === "slu" && darkBackdrop;
    ctx.shadowColor = id === "slu" && !lightLogo ? "#fff8eeba" : "#171619a8";
    ctx.shadowBlur = 6;
    ctx.drawImage(lightLogo ? lightLogoFor(image) : image, x, 89 - height / 2, width, height);
  }
  if (enabled.title !== false) {
    ctx.shadowColor = "#171619bd";
    ctx.shadowBlur = 4;
    ctx.font = `${titleFont}, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = white;
    ctx.fillText(replayTitle, 360, 105, 390);
  }
  ctx.restore();
}

function drawFooter(ctx) {
  line(ctx, [[42, 1168], [678, 1168]], "#fff8ee55", 1.3);
  ctx.save();
  ctx.shadowColor = "#171619b0";
  ctx.shadowBlur = 4;
  text(ctx, "Created by @nomadiction___", 42, 1198, 18, { color: "#fff8eeb3" });
  text(ctx, siteUrl, 678, 1198, 18, { align: "right", color: "#fff8eeb3", maxWidth: 326 });
  ctx.restore();
}

function route(ctx, track, position, box, accent = red) {
  const { points, highlights, active, elapsed } = track;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const fit = Math.min(
    maxX > minX ? box.width / (maxX - minX) : Infinity,
    maxY > minY ? box.height / (maxY - minY) : Infinity,
  );
  const units = Number.isFinite(fit) ? fit : 1;
  const project = point => [
    box.x + box.width / 2 + (point.x - (minX + maxX) / 2) * units,
    box.y + box.height / 2 + (point.y - (minY + maxY) / 2) * units,
  ];
  const path = points.map(project);
  const [x, y] = project(position);
  line(ctx, path, "#17161965", 6);
  line(ctx, path, "#fff8eeb8", 3);
  line(ctx, [...path.slice(0, position.index + 1), [x, y]], accent, 4);
  dot(ctx, ...path[0], 4.5, white);
  for (const highlight of highlights) {
    if (!highlight.marker) continue;
    const [mx, my] = project(highlight);
    polygon(ctx, [[mx, my - 6], [mx + 6, my], [mx, my + 6], [mx - 6, my]], ink);
    polygon(ctx, [[mx, my - 4], [mx + 4, my], [mx, my + 4], [mx - 4, my]], elapsed >= highlight.elapsed ? accent : white);
  }
  const marker = active && project(active);
  if (marker) {
    const [mx, my] = marker;
    dot(ctx, mx, my, 16, `${accent}3d`);
    ctx.beginPath();
    ctx.arc(mx, my, 13, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    dot(ctx, mx, my, 4, accent);
  }
  dot(ctx, x, y, 12, `${accent}52`);
  dot(ctx, x, y, 7, accent);
  dot(ctx, x, y, 3, white);
  return marker;
}

function drawRouteHighlight(ctx, highlight, marker, template) {
  if (!marker) return;
  const badges = {
    racing: { x: 348, y: 849, width: 330, accent: red },
    energy: { x: 348, y: 367, width: 330, accent: lime },
    futuristic: { x: 321, y: 932, width: 330, accent: orange },
    cyber: { x: 348, y: 875, width: 330, accent: cyan },
  };
  const { x, y, width, accent } = badges[template] ?? badges.racing;
  const right = x + width;
  const bottom = y + 60;
  const [mx, my] = marker;
  let leader;
  if (template === "energy") {
    leader = [marker, [463, my], [445, my + 18], [445, y]];
  } else if (template === "cyber") {
    const joint = Math.max(516, Math.min(right - 19, mx + 20));
    leader = [marker, [mx, 990], [joint, 970], [joint, bottom]];
  } else {
    const edge = template === "racing" ? 284 : 270;
    leader = [marker, [edge, my], [x - 15, y + 30], [x, y + 30]];
  }
  line(ctx, leader, "#151519c9", 4.5);
  line(ctx, leader, template === "racing" ? white : accent, 1.7);
  dot(ctx, mx, my, 5, accent);
  dot(ctx, mx, my, 2, white);

  const shape = [[x, y], [right - 14, y], [right, y + 14], [right, bottom], [x, bottom]];
  polygon(ctx, shape, "#161a18d4");
  if (template === "energy") {
    line(ctx, [...shape, shape[0]], lime, 1.5);
  } else if (template === "futuristic") {
    orangeTrace(ctx, [[x, y + 18], [x, y + 5], [x + 14, y]]);
    orangeTrace(ctx, [[x, bottom], [right - 21, bottom], [right - 9, bottom - 8], [right, bottom - 8]]);
  } else if (template === "cyber") {
    line(ctx, [[x, y + 9], [x, y], [x + 13, y]], cyan, 1.8);
    line(ctx, [[right - 13, bottom], [right, bottom], [right, bottom - 9]], cyan, 1.8);
  } else {
    line(ctx, [[x + 2, y + 1], [x + 2, bottom - 1]], red, 4);
  }
  const distance = highlight.courseKm == null
    ? `${kilometers.format(highlight.meters / 1000)} KM`
    : `COURSE KM ${courseKilometers.format(highlight.courseKm)}`;
  text(ctx, highlight.label, x + 14, y + 25, 24, {
    mono: template === "cyber", weight: 800, color: template === "racing" ? white : accent, maxWidth: width - 30,
  });
  text(ctx, `${distance} · ${highlight.localTime ?? clock(highlight.elapsed)}`,
    x + 14, y + 47, 16, { mono: true, color: soft, maxWidth: width - 30 });
}

function gradeAt(points, point) {
  if (Number.isFinite(point.grade)) return point.grade;
  const startDistance = point.meters - 18;
  const endDistance = point.meters + 18;
  let left = point.index;
  let right = left + 1;
  while (left > 0 && points[left].meters > startDistance) left--;
  while (right < points.length - 1 && points[right].meters < endDistance) right++;
  const start = points[left];
  const end = points[right];
  const distance = end.meters - start.meters;
  return start.altitude == null || end.altitude == null || distance < 15 || distance > 120
    ? null : (end.altitude - start.altitude) / distance * 100;
}

function pace(speed) {
  if (speed == null || speed < .15) return "—";
  const seconds = Math.round(1000 / speed);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function metric(value) {
  return Number.isFinite(value) ? number.format(Math.round(value)) : "—";
}

function topTelemetry(ctx, point, grade, demoMode) {
  polygon(ctx, [[42, 101], [314, 101], [295, 162], [42, 162]], panel);
  polygon(ctx, [[42, 101], [164, 101], [148, 162], [42, 162]], redPanel);
  text(ctx, pace(point.speed), 54, 145, 39, { weight: 900, italic: true, maxWidth: 95 });
  text(ctx, "PACE", 177, 130, 18, { mono: true });
  text(ctx, "MIN/KM", 177, 151, 14, { mono: true, color: soft });

  ctx.fillStyle = panel;
  ctx.fillRect(42, 172, 177, 119);
  const last = point.steps == null ? [point.cadence, "CAD"] : [point.steps, "STEPS"];
  const rows = [[point.heartRate, "BPM"], [point.calories, "KCAL"], last];
  for (const [index, [value, label]] of rows.entries()) {
    const top = 179 + 36 * index;
    ctx.fillStyle = index === 1 ? white : red;
    ctx.fillRect(42, top + 1, 4, 26);
    text(ctx, metric(value), 56, top + 23, 24, { italic: true, maxWidth: 89 });
    text(ctx, label, 152, top + 21, 15, { mono: true, color: soft });
  }
  if (demoMode) text(ctx, "DEMO DATA", 43, 320, 13, { mono: true, color: soft });

  const panels = [
    { y: 101, label: "SLOPE", value: grade == null ? "—" : metric(grade), unit: "%", color: redPanel, labelColor: white },
    { y: 199, label: "ELEVATION", value: metric(point.altitude), unit: "M", color: "#fff8eea3", labelColor: ink },
  ];
  for (const { y, label, value, unit, color, labelColor } of panels) {
    polygon(ctx, [[542, y], [678, y], [678, y + 83], [527, y + 83], [527, y + 26]], panel);
    polygon(ctx, [[542, y], [678, y], [678, y + 26], [527, y + 26]], color);
    text(ctx, label, 668, y + 19, 16, { color: labelColor, mono: true, align: "right" });
    text(ctx, value, 642, y + 67, 40, { align: "right", italic: true, weight: 900, maxWidth: 103 });
    text(ctx, unit, 669, y + 55, 14, { color: soft, align: "right", mono: true });
  }
}

function miniMap(ctx, track, point, elapsed) {
  polygon(ctx, [[42, 894], [248, 894], [280, 926], [280, 1085], [42, 1085]], panel);
  line(ctx, [[42, 1055], [42, 894], [248, 894], [280, 926], [280, 1055]], red, 2);
  polygon(ctx, [[220, 894], [248, 894], [280, 926], [261, 926]], red);
  text(ctx, "GPS", 56, 925, 17, { mono: true });
  polygon(ctx, [[225, 925], [231, 913], [237, 925], [231, 922]], white);
  const marker = route(ctx, track, point, { x: 58, y: 937, width: 199, height: 102 });
  ctx.fillStyle = redPanel;
  ctx.fillRect(42, 1053, 238, 32);
  polygon(ctx, [[42, 1053], [152, 1053], [164, 1085], [42, 1085]], "#fff8eea8");
  text(ctx, `${kilometers.format(point.meters / 1000)} KM`, 53, 1076, 18, { color: ink, italic: true, maxWidth: 96 });
  text(ctx, clock(elapsed), 174, 1075, 17, { mono: true, maxWidth: 96 });
  return marker;
}

function speedometer(ctx, speed) {
  const x = 548;
  const y = 981;
  const radius = 113;
  const start = Math.PI * .78;
  const span = Math.PI * 1.44;
  const segments = 32;
  const kmh = speed == null ? null : Math.max(0, speed * 3.6);
  const fraction = Math.min(1, (kmh ?? 0) / 24);

  dot(ctx, x, y, 99, panel);
  for (let index = 0; index < segments; index++) {
    const position = index / segments;
    const angle = start + position * span;
    const outer = radius + (index % 4 === 0 ? 3 : 0);
    const color = kmh != null && position <= fraction ? red : (index % 4 === 0 ? "#fff8eec9" : "#fff8ee78");
    line(ctx, [
      [x + Math.cos(angle) * (radius - 12), y + Math.sin(angle) * (radius - 12)],
      [x + Math.cos(angle) * outer, y + Math.sin(angle) * outer],
    ], color, index % 4 === 0 ? 4 : 2);
  }

  if (kmh != null) {
    const angle = start + fraction * span;
    const pointer = (offset, distance) => [x + Math.cos(angle + offset) * distance, y + Math.sin(angle + offset) * distance];
    polygon(ctx, [pointer(0, radius - 2), pointer(-.065, radius - 23), pointer(.065, radius - 23)], red);
  }

  text(ctx, "KM/H", x, y - 27, 16, { mono: true, align: "center", color: soft });
  text(ctx, kmh == null ? "—" : Math.round(kmh).toString().padStart(2, "0"), x - 5, y + 52, 85,
    { italic: true, weight: 900, align: "center", maxWidth: 140 });
  line(ctx, [[x - 26, y + 68], [x + 26, y + 68]], red, 4);
  text(ctx, "0", x - 71, y + 93, 14, { mono: true, color: soft, align: "center" });
  text(ctx, "24+", x + 71, y + 93, 14, { mono: true, color: soft, align: "center" });
}

function energyTelemetry(ctx, point, grade, demoMode) {
  const movement = point.steps == null ? [point.cadence, "CADENCE"] : [point.steps, "STEPS"];
  const primary = [[metric(movement[0]), movement[1]], [pace(point.speed), "PACE · MIN/KM"]];
  for (const [index, [value, label]] of primary.entries()) {
    const y = 148 + index * 50;
    const outline = [[42, y], [391, y], [405, y + 14], [405, y + 40], [42, y + 40]];
    polygon(ctx, outline, energyPanel);
    line(ctx, [...outline, outline[0]], limeEdge, 1.6);
    polygon(ctx, [[42, y], [56, y], [50, y + 40], [42, y + 40]], lime);
    text(ctx, value, 67, y + 29, 27, { mono: true, maxWidth: 128 });
    text(ctx, label, 387, y + 26, 17, { color: lime, mono: true, align: "right" });
  }

  const details = [
    ["HR", point.heartRate, "BPM", true],
    ["CAL", point.calories, "KCAL", true],
    ["ELEV", point.altitude, "M", false],
    ["SLOPE", grade, "%", false],
  ];
  for (const [index, [label, value, unit, highlighted]] of details.entries()) {
    const y = 256 + index * 42;
    const shape = [[42, y], [209, y], [198, y + 34], [42, y + 34]];
    polygon(ctx, shape, energyPanel);
    line(ctx, [...shape, shape[0]], "#fff8ee72", 1.2);
    polygon(ctx, [[108, y + 3], [204, y + 3], [195, y + 31], [108, y + 31]], highlighted ? lime : "#fff8eedb");
    text(ctx, label, 53, y + 22, 15, { mono: true });
    text(ctx, metric(value), 151, y + 23, 20, { mono: true, align: "right", color: ink, maxWidth: 43 });
    text(ctx, unit, 191, y + 22, 13, { mono: true, align: "right", color: ink });
  }
  if (demoMode) text(ctx, "DEMO DATA", 42, 436, 13, { mono: true, color: soft });
}

function energyMap(ctx, track, point, elapsed) {
  const left = 469;
  const right = 678;
  const top = 148;
  const bottom = 346;
  ctx.fillStyle = energyPanel;
  ctx.fillRect(left, top, right - left, bottom - top);
  for (const [x, y, dx, dy] of [
    [left, top, 1, 1], [right, top, -1, 1], [left, bottom, 1, -1], [right, bottom, -1, -1],
  ]) {
    line(ctx, [[x, y + 14 * dy], [x, y], [x + 21 * dx, y]], lime, 2);
  }
  text(ctx, "GPS", 484, 173, 15, { mono: true, color: lime });
  text(ctx, `${kilometers.format(point.meters / 1000)} KM`, 663, 174, 21,
    { mono: true, align: "right", maxWidth: 132 });
  const marker = route(ctx, track, point, { x: 488, y: 200, width: 171, height: 97 }, lime);
  line(ctx, [[484, 312], [663, 312]], "#fff8ee55", 1);
  text(ctx, clock(elapsed), 663, 333, 18, { mono: true, align: "right" });
  return marker;
}

function energySpeed(ctx, speed) {
  const kmh = Number.isFinite(speed) ? Math.max(0, speed * 3.6) : null;
  const steps = 24;
  const fraction = Math.min(1, (kmh ?? 0) / 24);
  const track = [[42, 1085], [678, 1085], [641, 1136], [42, 1136]];
  polygon(ctx, track, energyPanel);
  line(ctx, [...track, track[0]], "#fff8eeaa", 1.6);
  text(ctx, "SPEED", 44, 988, 18, { mono: true, color: lime });
  text(ctx, kmh == null ? "—" : Math.round(kmh).toString().padStart(3, "0"), 38, 1067, 86,
    { mono: true, italic: true, weight: 900, maxWidth: 194 });
  text(ctx, "KM/H", 224, 1059, 24, { mono: true, color: lime });

  for (let index = 0; index < steps; index++) {
    const x = 48 + index * 24;
    const lit = index < Math.ceil(fraction * steps);
    polygon(ctx, [[x + 26, 1092], [x + 46, 1092], [x + 19, 1129], [x, 1129]],
      lit ? lime : "#fff8ee36");
  }
  for (const [index, value] of ["0", "6", "12", "18", "24+"].entries()) {
    const x = 55 + index * 148;
    line(ctx, [[x, 1074], [x, 1085]], "#fff8eebb", 1.3);
    text(ctx, value, x + 8, 1078, 15, { color: soft, mono: true });
  }
}

function futuristicGlow(ctx) {
  const lights = [
    [360, 183, 354, 105, .23],
    [52, 699, 128, 251, .26],
    [668, 699, 128, 251, .26],
    [127, 1060, 177, 100, .20],
    [643, 1081, 150, 78, .16],
  ];
  for (const [x, y, radiusX, radiusY, opacity] of lights) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radiusX, radiusY);
    ctx.shadowBlur = 0;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, `rgba(255, 119, 25, ${opacity})`);
    glow.addColorStop(.48, `rgba(255, 106, 21, ${opacity * .46})`);
    glow.addColorStop(1, "#ff681500");
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}

function orangeTrace(ctx, points) {
  ctx.save();
  ctx.shadowColor = orange;
  ctx.shadowBlur = 8;
  line(ctx, points, orange, 2.4);
  ctx.restore();
}

function futuristicSummary(ctx, point, grade, elapsed, progress, demoMode) {
  text(ctx, "ELAPSED TIME", 360, 163, 14, { align: "center", mono: true, color: amber });
  text(ctx, clock(elapsed), 360, 199, 36, { align: "center", mono: true });
  for (const side of [-1, 1]) {
    const xAt = offset => 360 + side * offset;
    orangeTrace(ctx, [[xAt(109), 161], [xAt(130), 144], [xAt(191), 144], [xAt(213), 154], [xAt(311), 154]]);
    line(ctx, [[xAt(117), 201], [xAt(194), 189], [xAt(269), 189], [xAt(308), 176]], orangeDim, 1.4);
    for (let index = 0; index < 13; index++) {
      const offset = 124 + index * 14;
      const y = 182 - index * .8;
      const height = 17 - index * .8;
      line(ctx, [[xAt(offset + 4), y - height], [xAt(offset), y]],
        index < progress * 13 ? orange : orangeDim, 4);
    }
  }

  const metrics = [
    [kilometers.format(point.meters / 1000), "DISTANCE · KM"],
    [metric(point.calories), "CALORIES · KCAL"],
    [metric(grade), "SLOPE · %"],
    [metric(point.altitude), "ELEVATION · M"],
  ];
  for (const [index, [value, label]] of metrics.entries()) {
    const x = 121 + index * 159;
    text(ctx, label, x, 230, 14, { align: "center", mono: true, color: amber });
    text(ctx, value, x, 258, 26, { align: "center", mono: true, maxWidth: 133 });
    line(ctx, [[x - 30, 271], [x + 23, 271], [x + 31, 264]], orangeDim, 1.4);
  }
  if (demoMode) text(ctx, "DEMO DATA", 43, 295, 13, { mono: true, color: soft });
}

function futuristicRail(ctx, x, direction, value, max, label, unit) {
  const proportion = Number.isFinite(value) ? Math.max(0, Math.min(1, value / max)) : 0;
  const inside = offset => x + offset * direction;
  orangeTrace(ctx, [[inside(29), 459], [inside(16), 489], [x, 626], [inside(20), 651], [inside(106), 651]]);
  orangeTrace(ctx, [[inside(98), 770], [inside(24), 770], [inside(4), 793], [inside(22), 906], [inside(38), 930]]);
  line(ctx, [[inside(36), 475], [inside(11), 626], [inside(27), 641], [inside(67), 641]], orangeDim, 1.2);
  line(ctx, [[inside(61), 782], [inside(32), 782], [inside(15), 798], [inside(33), 905]], orangeDim, 1.2);
  for (let index = 0; index < 22; index++) {
    const step = index % 11;
    const y = index < 11 ? 894 - step * 9 : 612 - step * 11;
    const offset = index < 11 ? 31 - step * 1.4 : 16 + step * 1.4;
    const width = index % 4 === 0 ? 17 : 11;
    line(ctx, [[inside(offset), y], [inside(offset + width), y - 3]],
      index < proportion * 22 ? orange : orangeDim, 4);
  }

  const align = direction === 1 ? "left" : "right";
  text(ctx, label, inside(4), 682, 16, { align, mono: true, color: amber });
  text(ctx, metric(value), inside(2), 731, 54, { align, mono: true, maxWidth: 126 });
  text(ctx, unit, inside(5), 755, 15, { align, mono: true, color: amber });
}

function futuristicBottom(ctx, track, point) {
  text(ctx, "GPS", 42, 978, 14, { mono: true, color: amber });
  const marker = route(ctx, track, point, { x: 50, y: 990, width: 216, height: 60 }, orange);
  orangeTrace(ctx, [[42, 1067], [204, 1067], [220, 1056], [276, 1056]]);
  line(ctx, [[508, 1060], [592, 1060], [607, 1068], [678, 1068]], orangeDim, 1.7);

  text(ctx, "PACE · MIN/KM", 42, 1090, 15, { mono: true, color: amber });
  text(ctx, pace(point.speed), 42, 1130, 40, { mono: true, maxWidth: 222 });
  const hasSteps = Number.isFinite(point.steps);
  text(ctx, hasSteps ? "STEPS" : "CADENCE", 678, 1090, 15, { mono: true, align: "right", color: amber });
  text(ctx, metric(hasSteps ? point.steps : point.cadence), 678, 1130, 40,
    { mono: true, align: "right", maxWidth: 220 });
  return marker;
}

function cyberUpper(ctx, point, grade, progress, demoMode) {
  const rail = [[42, 149], [176, 149], [198, 166], [266, 166]];
  line(ctx, rail, cyan, 1.7);
  line(ctx, rail.map(([x, y]) => [720 - x, y]), cyan, 1.7);
  for (const x of [42, 678]) {
    line(ctx, [[x, 141], [x, 157]], cyan, 1.6);
    line(ctx, [[x - 7, 149], [x + 7, 149]], cyan, 1.6);
  }
  for (let tick = 0; tick < 23; tick++) {
    const x = 281 + tick * 7.15;
    const height = tick % 4 === 0 ? 12 : 6;
    line(ctx, [[x, 166 - height], [x, 166]], tick / 22 <= progress ? cyan : cyanDim, 1.6);
  }
  const marker = 281 + progress * 157.3;
  polygon(ctx, [[marker - 4, 146], [marker + 4, 146], [marker, 152]], cyan);

  const topStats = [
    { x: 42, label: "SLOPE · %", value: metric(grade), align: "left" },
    { x: 360, label: "DISTANCE · KM", value: kilometers.format(point.meters / 1000), align: "center" },
    { x: 678, label: "ELEVATION · M", value: metric(point.altitude), align: "right" },
  ];
  for (const { x, label, value, align } of topStats) {
    text(ctx, value, x, 216, 43, { mono: true, align, color: cyan, maxWidth: 191 });
    text(ctx, label, x, 240, 15, { mono: true, align, color: cyanLabel });
  }

  const hasSteps = Number.isFinite(point.steps);
  const stack = [
    ["CALORIES · KCAL", metric(point.calories)],
    [hasSteps ? "STEPS" : "CADENCE", metric(hasSteps ? point.steps : point.cadence)],
    ["PACE · MIN/KM", pace(point.speed)],
  ];
  for (const [index, [label, value]] of stack.entries()) {
    const y = 332 + index * 89;
    line(ctx, [[42, y], [150, y], [162, y + 6], [207, y + 6]], cyanDim, 1.7);
    line(ctx, [[42, y], [106, y]], cyan, 2.5);
    text(ctx, label, 42, y + 24, 14, { mono: true, color: cyanLabel });
    text(ctx, value, 42, y + 62, 36, { mono: true, color: cyan, maxWidth: 164 });
  }
  if (demoMode) text(ctx, "DEMO DATA", 42, 887, 13, { mono: true, color: cyanLabel });
}

function cyberHeart(ctx, heartRate) {
  const top = 470;
  const right = 678;
  const bars = 19;
  const proportion = Number.isFinite(heartRate) ? Math.max(0, Math.min(1, heartRate / 200)) : 0;
  text(ctx, "BPM", right, top, 20, { mono: true, align: "right", color: cyanLabel });
  for (let index = 0; index < bars; index++) {
    const y = top + 20 + index * 12;
    const width = 35 + 40 * Math.sin(Math.PI * (1 - index / (bars - 1)) / 2) ** 2;
    const left = right - width;
    const color = index >= bars - Math.round(proportion * bars) ? cyan : "#23f5d32b";
    polygon(ctx, [[left + 4, y], [right, y], [right - 4, y + 7], [left, y + 7]], color);
  }
  line(ctx, [[right - 72, top + 249], [right - 11, top + 249], [right, top + 237]], cyanDim, 1.4);
  text(ctx, metric(heartRate), right, top + 294, 44, { mono: true, align: "right", color: cyan });
}

function cyberSpeed(ctx, speed, elapsed) {
  const x = 185;
  const y = 1008;
  const kmh = Number.isFinite(speed) ? Math.max(0, speed * 3.6) : null;
  const fraction = Math.min(1, (kmh ?? 0) / 24);
  const aura = ctx.createRadialGradient(x, y, 26, x, y, 127);
  aura.addColorStop(0, "#092f2eca");
  aura.addColorStop(.63, "#08383255");
  aura.addColorStop(1, "#08383200");
  dot(ctx, x, y, 127, aura);

  ctx.save();
  ctx.shadowColor = "#23f5d39c";
  ctx.shadowBlur = 7;
  for (const [radius, start, end, color, width] of [
    [105, .14, 1.86, cyanDim, 1.7],
    [115, .18, .62, cyan, 2],
    [115, .83, 1.21, cyan, 2],
    [115, 1.42, 1.86, cyan, 2],
    [98, .67, 2.33, cyanDim, 3],
    [98, .67, .67 + 1.66 * fraction, cyan, 3.5],
  ]) {
    if (end === start) continue;
    ctx.beginPath();
    ctx.arc(x, y, radius, start * Math.PI, end * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (const side of [-1, 1]) {
    const edge = x + side * 129;
    line(ctx, [[edge - side * 11, y - 10], [edge, y], [edge - side * 11, y + 10]], cyan, 3);
  }
  ctx.restore();
  text(ctx, clock(elapsed), x, 871, 21, { mono: true, align: "center", color: cyanLabel });
  text(ctx, kmh == null ? "—" : Math.round(kmh).toString().padStart(2, "0"), x, y + 28, 79,
    { mono: true, align: "center", color: cyan });
  text(ctx, "KM/H", x, y + 61, 19, { mono: true, align: "center", color: cyanLabel });
}

function cyberRoute(ctx, track, point) {
  const corners = [
    [[443, 980], [443, 952], [470, 952]],
    [[653, 1091], [678, 1091], [678, 1064]],
  ];
  for (const corner of corners) line(ctx, corner, cyan, 1.8);
  text(ctx, "GPS", 463, 980, 16, { mono: true, color: cyanLabel });
  return route(ctx, track, point, { x: 463, y: 995, width: 195, height: 78 }, cyan);
}

function drawSummary(ctx, activity, template, demoMode) {
  const gradient = ctx.createLinearGradient(0, 252, 0, 1056);
  gradient.addColorStop(0, "#12181300");
  gradient.addColorStop(.18, "#121813d1");
  gradient.addColorStop(.82, "#121813d1");
  gradient.addColorStop(1, "#12181300");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 252, 720, 804);

  const accent = { racing: red, energy: lime, futuristic: orange, cyber: cyan }[template] ?? white;
  const rows = [
    ["DISTANCE", `${kilometers.format(activity.meters / 1000)} km`],
    ["DURATION", clock(activity.seconds)],
    ["ELEVATION GAIN", Number.isFinite(activity.climb) ? `+${number.format(Math.round(activity.climb))} m` : "—"],
  ];
  text(ctx, "ACTIVITY SUMMARY", 360, 405, 22, { mono: true, align: "center", color: soft });
  line(ctx, [[321, 428], [399, 428]], accent, 4);
  for (const [index, [label, value]] of rows.entries()) {
    const y = 504 + index * 135;
    text(ctx, label, 360, y, 22, { mono: true, align: "center", color: soft });
    text(ctx, value, 360, y + 62, 59, { align: "center", weight: 800, maxWidth: 540 });
  }
  if (demoMode) text(ctx, "DEMO DATA", 360, 925, 15, { mono: true, align: "center", color: soft });
}

export function drawReplay(canvas, { activity, media, logos: images, enabled, demoMode, template, duration, routeTimeline, smoothedMetrics }, progress) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(canvas.width / 720, 0, 0, canvas.height / 1280, 0, 0);
  backdrop(ctx, 720, 1280, media);
  if (isSummaryFrame(duration, progress)) {
    drawSummary(ctx, activity, template, demoMode);
    drawHeader(ctx, images, enabled, !media);
    drawFooter(ctx);
    return;
  }

  const videoSeconds = duration * progress;
  const { motionSeconds, highlights } = routeTimeline;
  const routeProgress = motionSeconds > 0 ? Math.min(1, videoSeconds / motionSeconds) : progress;
  const elapsed = activity.seconds * routeProgress;
  const point = atTime(activity.points, elapsed);
  const metricIndex = Math.min(smoothedMetrics.length - 1, Math.floor(videoSeconds / metricUpdateInterval));
  const smoothed = smoothedMetrics[metricIndex];
  if (smoothed) Object.assign(point, smoothed);
  const highlightTime = Math.min(1.15, motionSeconds / 4);
  const active = highlights.findLast(highlight => videoSeconds >= highlight.showAt
    && videoSeconds - highlight.showAt < highlightTime);
  const track = { points: activity.points, highlights, active, elapsed };
  if (template === "futuristic") futuristicGlow(ctx);
  drawHeader(ctx, images, enabled, !media);
  // A narrow shadow keeps light telemetry readable over bright footage.
  ctx.shadowColor = "#171619a8";
  ctx.shadowBlur = 3;
  const grade = gradeAt(activity.points, point);
  let marker;
  if (template === "energy") {
    energyTelemetry(ctx, point, grade, demoMode);
    marker = energyMap(ctx, track, point, elapsed);
    energySpeed(ctx, point.speed);
  } else if (template === "futuristic") {
    ctx.shadowBlur = 6;
    futuristicSummary(ctx, point, grade, elapsed, routeProgress, demoMode);
    futuristicRail(ctx, 42, 1, Number.isFinite(point.speed) ? point.speed * 3.6 : null, 24, "SPEED", "KM/H");
    futuristicRail(ctx, 678, -1, point.heartRate, 200, "HEART RATE", "BPM");
    marker = futuristicBottom(ctx, track, point);
  } else if (template === "cyber") {
    ctx.shadowColor = "#071a18";
    ctx.shadowBlur = 5;
    cyberUpper(ctx, point, grade, routeProgress, demoMode);
    cyberHeart(ctx, point.heartRate);
    cyberSpeed(ctx, point.speed, elapsed);
    marker = cyberRoute(ctx, track, point);
  } else {
    ctx.save();
    ctx.translate(0, 47);
    topTelemetry(ctx, point, grade, demoMode);
    ctx.restore();
    const mapOffset = 66;
    ctx.save();
    ctx.translate(0, mapOffset);
    const mapMarker = miniMap(ctx, track, point, elapsed);
    if (mapMarker) marker = [mapMarker[0], mapMarker[1] + mapOffset];
    speedometer(ctx, point.speed);
    ctx.restore();
  }
  drawRouteHighlight(ctx, active, marker, template);
  ctx.shadowBlur = 0;
  drawFooter(ctx);
}

function mp4Box(view, parent, name) {
  if (!parent) return null;
  const type = [...name].reduce((value, character) => value * 256 + character.charCodeAt(0), 0);
  for (let offset = parent.start; offset + 8 <= parent.end;) {
    let size = view.getUint32(offset);
    let headerSize = 8;
    if (size === 1 && offset + 16 <= parent.end) {
      size = Number(view.getBigUint64(offset + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = parent.end - offset;
    }
    if (size < headerSize || offset + size > parent.end) break;
    if (view.getUint32(offset + 4) === type) {
      return { start: offset + headerSize, end: offset + size };
    }
    offset += size;
  }
  return null;
}

async function normalizeMp4Duration(blob) {
  if (!blob.type.startsWith("video/mp4")) return blob;
  const view = new DataView(await blob.arrayBuffer());
  const root = { start: 0, end: view.byteLength };
  const movie = mp4Box(view, root, "moov");
  if (!mp4Box(view, movie, "mvex") || !mp4Box(view, root, "moof")) return blob;
  const track = mp4Box(view, movie, "trak");
  const media = mp4Box(view, track, "mdia");
  const header = mp4Box(view, media, "mdhd");
  const info = mp4Box(view, media, "minf");
  const samples = mp4Box(view, info, "stbl");
  const times = mp4Box(view, samples, "stts");
  if (!header || header.end <= header.start || !times || times.end - times.start < 8
      || view.getUint32(times.start + 4) !== 0) return blob;

  // The initial sample table is empty. Some MediaRecorders still declare a
  // duration for it, which QuickTime adds on top of the fragment durations.
  const version = view.getUint8(header.start);
  const byteCount = version === 1 ? 8 : 4;
  const offset = header.start + (version === 1 ? 24 : 16);
  if (version > 1 || offset + byteCount > header.end) return blob;
  return new Blob([blob.slice(0, offset), new Uint8Array(byteCount), blob.slice(offset + byteCount)], { type: blob.type });
}

export function exportReplay(canvas, duration, render, onProgress) {
  if (!canvas.captureStream || typeof MediaRecorder === "undefined") {
    throw new Error("Browser ini belum mendukung ekspor video. Coba versi terbaru Chrome atau Edge.");
  }
  const mimeType = ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("Browser ini tidak menyediakan format rekaman video yang didukung.");

  const stream = canvas.captureStream(30);
  return new Promise((resolve, reject) => {
    let frame;
    let recorder;
    const chunks = [];
    function cleanup() {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach(track => track.stop());
    }
    function fail(error) {
      cleanup();
      reject(error);
    }
    let started;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 7500000 });
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => fail(new Error("Perekaman gagal. Coba kembali setelah menutup tab yang tidak diperlukan."));
      recorder.onstop = async () => {
        cleanup();
        if (!chunks.length) {
          reject(new Error("Browser tidak menghasilkan video. Coba ekspor lagi."));
          return;
        }
        try {
          resolve(await normalizeMp4Duration(new Blob(chunks, { type: mimeType })));
        } catch (error) {
          reject(error);
        }
      };
      started = performance.now();
      recorder.start();
    } catch (error) {
      fail(error);
      return;
    }
    let lastFrame = -Infinity;
    function capture(now) {
      const progress = Math.min(1, Math.max(0, (now - started) / (duration * 1000)));
      if (progress < 1 && now - lastFrame < 1000 / 30 - 1) {
        frame = requestAnimationFrame(capture);
        return;
      }
      lastFrame = now;
      try {
        render(progress);
        onProgress(progress);
        if (progress >= 1) recorder.stop();
        else frame = requestAnimationFrame(capture);
      } catch (error) {
        if (recorder.state !== "inactive") recorder.stop();
        fail(error);
      }
    }
    frame = requestAnimationFrame(capture);
  });
}
