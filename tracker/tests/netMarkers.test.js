const test = require("node:test");
const assert = require("node:assert/strict");
const { layoutPins } = require("../electron/modules/netMarkerLayout");

test("dated medal targets remain separated and inside the plot across widths, slopes and clusters", () => {
	let seed = 17;
	function rand() {
		seed = seed * 16807 % 2147483647;
		return seed / 2147483647;
	}
	for (const width of [345, 380, 479, 480, 560, 890, 1300, 2000]) {
		for (const height of [94, 148, 189, 190, 360, 600]) {
			const area = { left: 37, right: 37 + width, width, top: 6, bottom: 6 + height, height };
			for (let n = 0; n <= 10; n++) {
				for (let run = 0; run < 12; run++) {
					const line = Array.from({ length: n }, () => ({
						x: area.left + width * (run === 0 ? 0 : run === 1 ? 1 : run === 2 ? .5 : rand()),
						y: area.top + height * (run < 3 ? 1 : rand()),
					})).sort((a, b) => a.x - b.x);
					const boxes = layoutPins(line, area, line);
					assert.equal(boxes.length, n);
					for (const [i, box] of boxes.entries()) {
						assert.ok(box.width >= 30 && box.height >= 40);
						assert.ok(box.left >= area.left && box.left + box.width <= area.right);
						assert.ok(box.top >= area.top && box.top + box.height <= area.bottom);
						if (i) assert.ok(box.left >= boxes[i-1].left + boxes[i-1].width + 3);
					}
				}
			}
		}
	}
});

test("a free-standing medal stays centered on its date, above a trough or below a peak", () => {
	const area = { left: 40, right: 840, top: 5, bottom: 305, height: 300, width: 800 };
	const line = [{ x: 140, y: 260 }, { x: 730, y: 15 }];
	const [first, last] = layoutPins(line, area, line);
	assert.equal(first.cx, 140);
	assert.equal(last.cx, 730);
	assert.ok(first.top + first.height < 260);
	assert.ok(last.top > 15);
});
