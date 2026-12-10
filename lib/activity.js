const radians = Math.PI / 180;

function distanceBetween(a, b) {
  const latitude = (b.lat - a.lat) * radians / 2;
  const longitude = (b.lon - a.lon) * radians / 2;
  const h = Math.sin(latitude) ** 2
    + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(longitude) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function hasCoordinates(lat, lon) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90
    && Number.isFinite(lon) && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);
}

function projectCoordinates(origin, lat, lon, longitudeScale = Math.cos(origin.lat * radians)) {
  const wrappedLongitude = (lon - origin.lon + 540) % 360 - 180;
  return { x: wrappedLongitude * longitudeScale, y: origin.lat - lat };
}

export async function readActivity(file) {
  const { default: FitParser } = await import("fit-file-parser");
  const parser = new FitParser({ mode: "list", speedUnit: "m/s", lengthUnit: "m", force: false });
  const buffer = await file.arrayBuffer();
  let data;
  try {
    data = await parser.parseAsync(buffer);
  } catch {
    throw new Error("File FIT tidak bisa dibaca. Ekspor ulang aktivitas dari aplikasi perangkatmu.");
  }

  const records = (data.records ?? []).filter(record =>
    record.timestamp instanceof Date && Number.isFinite(+record.timestamp)
    && hasCoordinates(record.position_lat, record.position_long)
  ).sort((a, b) => a.timestamp - b.timestamp);

  if (records.length < 2 || +records[0].timestamp === +records.at(-1).timestamp) {
    throw new Error("File FIT perlu memuat rute GPS dengan setidaknya dua waktu perekaman.");
  }

  const sessions = data.sessions ?? [];
  const session = sessions.length === 1 ? sessions[0] : undefined;
  const start = Math.min(+records[0].timestamp, +(session?.start_time ?? records[0].timestamp));
  const origin = { lat: records[0].position_lat, lon: records[0].position_long };
  const longitudeScale = Math.cos(origin.lat * radians);
  let meters = 0;
  let climb = 0;
  let elevation;
  let previousDeviceDistance;
  const points = [];
  for (const record of records) {
    const lat = record.position_lat;
    const lon = record.position_long;
    const altitude = record.enhanced_altitude ?? record.altitude;
    const previous = points.at(-1);
    const deviceDistance = record.distance;
    if (previous) {
      meters += Number.isFinite(deviceDistance) && Number.isFinite(previousDeviceDistance)
        && deviceDistance >= previousDeviceDistance
        ? deviceDistance - previousDeviceDistance
        : distanceBetween(previous, { lat, lon });
    }
    previousDeviceDistance = deviceDistance;
    if (Number.isFinite(altitude)) {
      if (Number.isFinite(elevation)) climb += Math.max(0, altitude - elevation);
      elevation = altitude;
    }
    const point = {
      seconds: (+record.timestamp - start) / 1000,
      ...projectCoordinates(origin, lat, lon, longitudeScale),
      lat,
      lon,
      meters,
      altitude: Number.isFinite(altitude) ? altitude : null,
      heartRate: Number.isFinite(record.heart_rate) ? record.heart_rate : null,
      speed: record.enhanced_speed ?? record.speed ?? null,
      grade: record.grade ?? null,
      calories: record.calories ?? null,
      steps: record.total_steps ?? null,
      cadence: record.cadence ?? null,
    };
    if (previous?.seconds === point.seconds) points[points.length - 1] = point;
    else points.push(point);
  }

  const last = points.at(-1);
  const seconds = Math.max(last.seconds, session?.total_elapsed_time ?? 0);
  const totalMeters = session?.total_distance > 0 ? session.total_distance : meters;
  if (meters > 0 && totalMeters !== meters) {
    for (const point of points) point.meters *= totalMeters / meters;
  }
  if (points[0].seconds > 0) points.unshift({ ...points[0], seconds: 0, meters: 0 });
  if (seconds > last.seconds) points.push({ ...last, seconds, meters: totalMeters });

  // Keep the preview and each exported video frame responsive on long recordings.
  const stride = Math.ceil(points.length / 2200);
  return {
    points: points.filter((_, index) => index % stride === 0 || index === points.length - 1),
    seconds,
    startTimestamp: start,
    coursePoints: data.course_points ?? [],
    meters: totalMeters,
    climb: session?.total_ascent ?? (Number.isFinite(elevation) ? Math.round(climb) : null),
  };
}

export function atTime(points, seconds) {
  let left = 0;
  let right = points.length - 1;
  while (right - left > 1) {
    const mid = (left + right) >> 1;
    if (points[mid].seconds <= seconds) left = mid;
    else right = mid;
  }
  const a = points[left];
  const b = points[right];
  const t = Math.max(0, Math.min(1, (seconds - a.seconds) / (b.seconds - a.seconds || 1)));
  const between = (x, y) => x + (y - x) * t;
  const metric = (x, y) => x == null || y == null ? (t < .5 ? x : y) : between(x, y);
  return {
    x: between(a.x, b.x), y: between(a.y, b.y), meters: between(a.meters, b.meters),
    altitude: metric(a.altitude, b.altitude), heartRate: metric(a.heartRate, b.heartRate),
    speed: metric(a.speed, b.speed),
    grade: metric(a.grade, b.grade),
    calories: metric(a.calories, b.calories),
    steps: metric(a.steps, b.steps),
    cadence: metric(a.cadence, b.cadence),
    index: left,
  };
}

// Landmarks from the SLU 30K feed replay. Coordinates are approximate and are
// only used to match the course and project each landmark onto this runner's GPS.
const sluLandmarks = [
  { label: "Cemoro Wayang", lat: -7.6812, lon: 111.1458, courseKm: 7.6, observedKm: 7.6 },
  { label: "Pipa Laverpool", lat: -7.6773, lon: 111.1606, courseKm: 9.8, observedKm: 9.8 },
  { label: "Tlogodringo", lat: -7.6674, lon: 111.1813, observedKm: 15.3 },
  { label: "Blumbang", lat: -7.6595, lon: 111.1594, courseKm: 19.5, observedKm: 20.1 },
  { label: "Puncak Pancot", lat: -7.6495, lon: 111.1462, courseKm: 23.6, observedKm: 24.3 },
  { label: "WS Pancot", lat: -7.6591, lon: 111.1423, courseKm: 27, observedKm: 28.4 },
];
const sluClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function elapsedAtDistance(points, meters) {
  const index = points.findIndex(point => point.meters >= meters);
  if (index <= 0) return index === 0 ? points[0].seconds : undefined;
  const a = points[index - 1];
  const b = points[index];
  const share = (meters - a.meters) / (b.meters - a.meters);
  return a.seconds + (b.seconds - a.seconds) * share;
}

function matchLocation(points, lat, lon, { expectedMeters, distanceWindow = Infinity, radius }) {
  const target = projectCoordinates(points[0], lat, lon);
  let bestScore = Infinity;
  let elapsed;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (expectedMeters != null && (b.meters < expectedMeters - distanceWindow
      || a.meters > expectedMeters + distanceWindow)) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const share = Math.max(0, Math.min(1, ((target.x - a.x) * dx + (target.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const offset = Math.hypot(target.x - (a.x + share * dx), target.y - (a.y + share * dy)) * 111195;
    if (offset > radius) continue;
    const meters = a.meters + (b.meters - a.meters) * share;
    if (expectedMeters != null && Math.abs(meters - expectedMeters) > distanceWindow) continue;
    // Distance breaks ties when the uploaded route crosses the same location twice.
    const score = offset + (expectedMeters == null ? 0 : .01 * Math.abs(meters - expectedMeters));
    if (score >= bestScore) continue;
    bestScore = score;
    elapsed = a.seconds + (b.seconds - a.seconds) * share;
  }
  return elapsed;
}

function matchSluCourse({ points, meters, startTimestamp }) {
  if (!Number.isFinite(startTimestamp) || meters < 26000 || meters > 35500) return [];
  const venue = { lat: -7.674, lon: 111.148 };
  if (distanceBetween(points[0], venue) > 900 || distanceBetween(points.at(-1), venue) > 900) return [];
  const checkpoints = sluLandmarks.map(({ label, lat, lon, courseKm, observedKm }) => ({
    label, courseKm,
    elapsed: matchLocation(points, lat, lon, {
      expectedMeters: observedKm / 30.7 * meters, distanceWindow: 2500, radius: 210,
    }),
  })).filter(({ elapsed }) => Number.isFinite(elapsed));
  if (checkpoints.length < 5 || checkpoints.some((point, i) => i > 0 && point.elapsed <= checkpoints[i - 1].elapsed)) {
    return [];
  }
  return checkpoints.map(point => ({
    ...point,
    localTime: `${sluClock.format(startTimestamp + point.elapsed * 1000)} WIB`,
  }));
}

function fitCheckpoints({ points, meters, seconds, startTimestamp, coursePoints = [] }) {
  const checkpoints = [];
  for (const coursePoint of coursePoints) {
    const label = coursePoint.name?.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").trim();
    if (!label) continue;
    const { position_lat: lat, position_long: lon, distance } = coursePoint;
    const hasDistance = Number.isFinite(distance) && distance > 0 && distance < meters;
    const timestamp = (Number(coursePoint.timestamp ?? NaN) - startTimestamp) / 1000;
    const elapsed = hasCoordinates(lat, lon)
      ? matchLocation(points, lat, lon, { expectedMeters: hasDistance ? distance : undefined, radius: 250 })
      : hasDistance ? elapsedAtDistance(points, distance) : timestamp;
    if (elapsed > 0 && elapsed < seconds) checkpoints.push({ label, elapsed });
  }
  return checkpoints.sort((a, b) => a.elapsed - b.elapsed);
}

export function buildRouteHighlights(activity, replaySeconds) {
  const { points, seconds, meters } = activity;
  const motionSeconds = Math.max(0, replaySeconds - Math.min(1, replaySeconds / 6));
  if (!motionSeconds) return { motionSeconds, highlights: [] };

  const start = { ...points[0], label: "START", elapsed: 0, showAt: 0 };
  const finish = { ...points.at(-1), label: "FINISH", elapsed: seconds, showAt: motionSeconds };
  const shares = motionSeconds >= 14 ? [.25, .5, .75] : motionSeconds >= 6 ? [.5] : [];
  const slu = matchSluCourse(activity);
  const recorded = slu.length ? slu : fitCheckpoints(activity);
  const milestones = recorded.length ? recorded : shares.map(share => ({
    label: `${share * 100}%`, elapsed: elapsedAtDistance(points, meters * share),
  })).filter(({ elapsed }) => elapsed > 0 && elapsed < seconds);
  const highlights = [start];
  const spacing = Math.min(.65, motionSeconds / 10);
  for (const milestone of milestones) {
    const showAt = milestone.elapsed / seconds * motionSeconds;
    if (showAt - highlights.at(-1).showAt < spacing || motionSeconds - showAt < spacing) continue;
    highlights.push({ ...atTime(points, milestone.elapsed), ...milestone, marker: true, showAt });
  }
  highlights.push(finish);
  return { motionSeconds, highlights };
}

export const metricUpdateInterval = .5;

export function buildSmoothedMetrics(activity, replaySeconds) {
  if (replaySeconds <= 0) return [];
  const { points, seconds } = activity;
  // Use a wider activity window when a long run is compressed into a short clip.
  const halfWindow = Math.max(12, seconds * metricUpdateInterval / replaySeconds) / 2;
  const count = Math.ceil(replaySeconds / metricUpdateInterval);
  return Array.from({ length: count }, (_, index) => {
    const center = seconds * index * metricUpdateInterval / replaySeconds;
    const start = Math.max(0, center - halfWindow);
    const end = Math.min(seconds, center + halfWindow);
    const distance = atTime(points, end).meters - atTime(points, start).meters;
    const speed = Math.max(0, distance) / (end - start);
    const sampleCount = 9;
    let sum = 0;
    let measured = 0;
    for (let i = 0; i < sampleCount; i++) {
      const time = start + (end - start) * (i + .5) / sampleCount;
      const { heartRate } = atTime(points, time);
      if (Number.isFinite(heartRate) && heartRate > 0) {
        sum += heartRate;
        measured++;
      }
    }
    return { speed, heartRate: measured ? sum / measured : null };
  });
}

export function clock(seconds) {
  const s = Math.floor(seconds);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map(part => String(part).padStart(2, "0")).join(":");
}

export const number = new Intl.NumberFormat("id-ID");
export const kilometers = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const course = [[0,18],[4,16],[5,13],[9,12],[10,8],[16,9],[21,6],[21,3],[26,2],[26,5],[31,6],[36,3],[40,4],[43,7],[49,6],[51,9],[50,14],[55,15],[56,20],[61,25],[59,29],[55,30],[49,27],[45,28],[44,24],[38,23],[38,19],[33,18],[31,14],[25,15],[24,19],[21,22],[17,20],[14,23],[11,23],[9,20],[5,22],[0,18]];
const seconds = 27448;

export const demo = {
  seconds,
  meters: 30240,
  climb: 1548,
  points: course.map(([x, y], index) => {
    const progress = index / (course.length - 1);
    return {
      x, y, seconds: progress * seconds, meters: progress * 30240,
      altitude: 1130 + 905 * Math.sin(Math.PI * progress) ** 1.3 + 50 * Math.sin(progress * 68),
      heartRate: 111 + 29 * Math.sin(progress * 2.6),
      speed: 1.94 + .15 * Math.cos(progress * 22),
      grade: -5.4 * Math.sin(progress * 2.1),
      calories: 680 * progress,
      steps: 71000 * progress,
    };
  }),
};
