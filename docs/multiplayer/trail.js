// Shared by the host and both renderers: a lane never vanishes only on one device.
export const LANE_WIDTH = 2.35;
export const LANE_COUNT = 7;
export const CENTER_LANE = (LANE_COUNT - 1) / 2;
export const TRAIL_EDGE = (LANE_COUNT * LANE_WIDTH) / 2;
export const SCENERY_CLEARANCE = TRAIL_EDGE + 0.8;
const smooth = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
const KINDS = ['ridge', 'riverbed', 'hillside', 'olive-grove', 'gorge', 'terraces', 'hill'];
export function trailAt(seed, distance) {
  const d = Math.max(0, distance),
    index = Math.floor((d - 180) / 240);
  const active = index >= 0 && index < 7;
  const kind = active ? KINDS[(index + ((seed >>> 0) % 7)) % 7] : d < 180 ? 'plain' : 'camp';
  const t = active ? (d - 180 - index * 240) / 240 : 0;
  const taper = active ? smooth(t / 0.18) * smooth((1 - t) / 0.18) : 0;
  const side = (index + (seed >>> 0)) & 1 ? 1 : -1;
  const narrow = ['ridge', 'gorge', 'riverbed'].includes(kind);
  const closing = ['ridge', 'gorge'].includes(kind) ? 2 : 1;
  const left = narrow || (kind === 'hillside' && side < 0) ? taper * closing : 0;
  const right = narrow || (kind === 'hillside' && side > 0) ? taper * closing : 0;
  const hill = ['ridge', 'hill', 'terraces', 'hillside'].includes(kind)
    ? 4.8
    : kind === 'gorge'
      ? 2.5
      : kind === 'riverbed'
        ? -1.6
        : 0.7;
  const height = active ? hill * Math.sin(Math.PI * t) ** 2 : 0;
  const bend =
    2.4 * Math.sin(d / 145 + (seed % 19)) * smooth(d / 100) * (1 - smooth((d - 1800) / 190));
  return {
    kind,
    height,
    bend,
    left,
    right,
    taper,
    minLane: Math.floor(left + 0.28),
    maxLane: LANE_COUNT - 1 - Math.floor(right + 0.28),
    leftEdge: (-LANE_COUNT / 2 + left) * LANE_WIDTH,
    rightEdge: (LANE_COUNT / 2 - right) * LANE_WIDTH,
  };
}
export function laneOpen(seed, distance, lane) {
  const p = trailAt(seed, distance);
  return lane >= p.minLane && lane <= p.maxLane;
}
export function groundHeight(seed, distance, x = 0) {
  const p = trailAt(seed, distance);
  const outside = Math.max(0, p.leftEdge - x, x - p.rightEdge);
  const drop = ['ridge', 'gorge', 'riverbed'].includes(p.kind) ? 2.8 : 1.2;
  return p.height - drop * p.taper * smooth(outside / 1.4);
}
