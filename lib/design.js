export const branding = [
  { id: "slu", name: "Siksorogo Lawu Ultra", url: "/brand/slu.png", width: 105, x: 42 },
  { id: "capek", name: "Capek Itu Apa", url: "/brand/capek.png", width: 96, x: 582 },
];

export const titleFont = '400 48px "Knewave"';
export const replayTitle = "Race Replay";
export const siteUrl = "https://nomadiction-replay.vercel.app";
export const sourceUrl = "https://github.com/agustyawan-arif/race-replay";

export const story = { width: 1080, height: 1920 };
export const maxReplayDuration = 30;
export const summaryDuration = 2;

export function isSummaryFrame(duration, progress) {
  return duration > 0 && duration * progress >= duration - summaryDuration;
}

export function replayDuration(mode, videoDuration) {
  if (mode === "video") {
    return Number.isFinite(videoDuration) && videoDuration > 0
      ? Math.min(videoDuration, maxReplayDuration) : 0;
  }
  return maxReplayDuration;
}
