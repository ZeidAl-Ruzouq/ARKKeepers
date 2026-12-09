import { SCENERY_CLEARANCE } from './trail.js?v=7';
const TYPES = ['canyon', 'oasis', 'terraces', 'wadi'];
export const REGION_THEMES = {
  canyon: { name: 'Limestone pass', sky: 0xc7d2ce, ground: 0xc9a776, trail: 0xdcb985 },
  oasis: { name: 'Palm oasis', sky: 0xb3cdd0, ground: 0xc8ba8b, trail: 0xdac694 },
  terraces: { name: 'Stone terraces', sky: 0xd1c9bd, ground: 0xbca47d, trail: 0xd3bc95 },
  wadi: { name: 'Dry wadi', sky: 0xbacbd0, ground: 0xb3a487, trail: 0xcbbb98 },
  camp: { name: 'Israelite camp', sky: 0xcbd2bf, ground: 0xcbb88f, trail: 0xe0c79b },
};
function generator(seed) {
  let v = seed >>> 0;
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) >>> 0;
    return v / 4294967296;
  };
}
export function buildLandscape(seed) {
  const random = generator(seed ^ 0x395aa2e1),
    order = [...TYPES];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.push('camp');
  const regions = order.map((kind, i) => ({
    kind,
    start: i * 400,
    end: (i + 1) * 400,
    ...REGION_THEMES[kind],
  }));
  const entities = [];
  const regionFor = (d) => regions[Math.min(4, Math.floor(Math.max(0, d) / 400))];
  for (let d = 25; d < 2140; d += 78) {
    const region = regionFor(d);
    for (const side of [-1, 1]) {
      const radius = region.kind === 'oasis' ? 3.5 + random() * 2 : 4.2 + random() * 3;
      entities.push({
        type: 'cliff',
        distance: d + random() * 14,
        x: side * (region.kind === 'oasis' ? 28 + random() * 10 : 12 + radius + random() * 7),
        radius,
        height: region.kind === 'wadi' ? radius * 0.65 : radius * (1.2 + random()),
        variant: random(),
        region: region.kind,
      });
    }
  }
  const footprint = {
    palm: 3.3,
    acacia: 3.5,
    tent: 3,
    ruin: 2.5,
    wall: 2.8,
    pond: 3.4,
    reeds: 1.4,
    jars: 1.1,
    goat: 1.1,
    person: 0.65,
    bush: 1.2,
    rock: 1.4,
  };
  const choices = {
    canyon: ['rock', 'acacia', 'jars', 'person', 'bush'],
    oasis: ['palm', 'palm', 'pond', 'reeds', 'goat', 'person'],
    terraces: ['ruin', 'wall', 'acacia', 'jars', 'person'],
    wadi: ['rock', 'reeds', 'acacia', 'goat', 'person'],
    camp: ['tent', 'tent', 'jars', 'person', 'goat', 'palm'],
  };
  for (let d = 8; d < 2100; d += 17 + random() * 12) {
    for (const side of [-1, 1]) {
      const region = regionFor(d),
        list = choices[region.kind],
        type = list[Math.floor(random() * list.length)],
        radius = footprint[type];
      for (let attempt = 0; attempt < 12; attempt++) {
        const distance = d + (random() - 0.5) * 12;
        const x = side * (SCENERY_CLEARANCE + radius + random() * 10);
        const clear = entities.every(
          (other) =>
            Math.hypot(x - other.x, (distance - other.distance) / 3) > radius + other.radius + 0.75,
        );
        if (!clear) continue;
        entities.push({
          type,
          distance,
          x,
          radius,
          height: 1,
          variant: random(),
          region: region.kind,
        });
        break;
      }
    }
  }
  return { regions, entities };
}
