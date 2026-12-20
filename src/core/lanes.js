// Lane layout for overlapping blocks in a day column.

/**
 * Assign side-by-side lanes to overlapping time blocks (cluster + greedy).
 * @param {Array<{id: string, start: number, duration: number}>} items
 * @returns {Map<string, {lane: number, lanes: number}>}
 */
export function layoutLanes(items) {
  // Overlapping blocks in a column split the width equally (cluster + greedy lanes).
  const out = new Map();
  let cluster = [], clusterEnd = -1;
  const flush = () => {
    const lanes = [];
    for (const a of cluster) {
      let lane = lanes.findIndex((end) => end <= a.start);
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = a.start + a.duration;
      out.set(a.id, { lane, lanes: 0 });
    }
    for (const a of cluster) out.get(a.id).lanes = lanes.length;
    cluster = []; clusterEnd = -1;
  };
  for (const a of items.slice().sort((x, y) => x.start - y.start || (y.start + y.duration) - (x.start + x.duration))) {
    if (cluster.length && a.start >= clusterEnd) flush();
    cluster.push(a); clusterEnd = Math.max(clusterEnd, a.start + a.duration);
  }
  if (cluster.length) flush();
  return out;
}
