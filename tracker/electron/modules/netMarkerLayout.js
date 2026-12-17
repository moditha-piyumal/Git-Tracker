// Match chronological order while keeping a full button for each medal.
// Subtracting one pitch per index turns minimum spacing into a nondecreasing
// sequence. Pool adjacent collisions so a cluster stays centred on its dates.
function spread(positions, left, right, pitch) {
	const blocks = [];
	for (const [i, x] of positions.entries()) {
		blocks.push({ sum: x - i * pitch, n: 1 });
		while (blocks.length > 1) {
			const a = blocks.at(-2), b = blocks.at(-1);
			if (a.sum / a.n <= b.sum / b.n) break;
			a.sum += b.sum;
			a.n += b.n;
			blocks.pop();
		}
	}
	const last = right - (positions.length - 1) * pitch;
	const centers = [];
	for (const { sum, n } of blocks) {
		const base = Math.max(left, Math.min(last, sum / n));
		for (let j = 0; j < n; j++) centers.push(base + pitch * centers.length);
	}
	return centers;
}

function layoutPins(anchors, area, line, band = false) {
	if (!anchors.length) return [];
	const small = band || area.height < 190 || area.width < 480;
	const pitch = Math.min(small ? 44 : 56, (area.width - 2) / anchors.length);
	const width = Math.min(small ? 38 : 46, Math.floor(pitch) - 4);
	const height = small ? 42 : 54;
	const pad = width / 2 + 2;
	const centers = spread(anchors.map(p => p.x), area.left + pad, area.right - pad, pitch);
	if (band) {
		return centers.map((cx,i) => {
			const shared = anchors[i].x === anchors[i-1]?.x || anchors[i].x === anchors[i+1]?.x;
			return { left: cx - width / 2, top: 2, width, height, cx, join: height + 2, bend: height + 7, shared };
		});
	}
	// A crowded run shares an edge so no leader has to pass through the
	// preceding shield. Split it when the curve reaches the other half.
	const boxes = [];
	const lowerHalf = i => anchors[i].y > (area.top + area.bottom) / 2;
	for (let start = 0; start < anchors.length;) {
		let end = start;
		while (end + 1 < anchors.length && centers[end+1] - centers[end] <= pitch + 1 &&
			lowerHalf(end+1) === lowerHalf(start)) end++;
		const anchor = anchors[start];
		const shared = end > start && anchors[end].x === anchor.x;
		const left = centers[start] - width / 2;
		const right = centers[end] + width / 2;
		let low = anchor.y, high = anchor.y;
		for (const point of line) {
			if (point.skip || point.x < left - 2 || point.x > right + 2) continue;
			low = Math.min(low, point.y);
			high = Math.max(high, point.y);
		}
		const above = lowerHalf(start);
		const gap = (small ? 12 : 21) + Math.min(13, (end - start) * 3);
		const edge = above ? low - gap - height : high + gap;
		const fits = edge >= area.top && edge + height <= area.bottom;
		// A near-vertical jump can span the whole plot within one pixel.
		// In that case offset from the award instead of the opposite extreme.
		const desired = fits ? edge : above ? anchor.y - gap - height : anchor.y + gap;
		const top = Math.max(area.top, Math.min(area.bottom - height, desired));
		for (let i = start; i <= end; i++) {
			const cx = centers[i];
			const join = above ? top + height : top;
			boxes.push({ left: cx - width / 2, top, width, height, cx, join,
				bend: join + (above ? 1 : -1) * (shared ? 10 : 6), shared });
		}
		start = end + 1;
	}
	return boxes;
}

module.exports = { layoutPins };
