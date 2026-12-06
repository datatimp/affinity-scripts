/*
Rosette Halftone for Affinity: turns the selected object into a black halftone of true vector dots.

Version 1.5.0
Copyright (C) 2026 datatimp
https://github.com/datatimp/affinity-scripts
SPDX-License-Identifier: AGPL-3.0-or-later

Select one object and run the script. A dialog sets the cell size, screen angle, gamma and minimum
dot size, with a live preview; OK adds the dots above the object as one compound shape (or as
separate dots), in one undo step. The object itself is left as it was.

The dot math is Rosette's (src/rosette/halftone.py in https://github.com/datatimp/rosette-halftone):
Gaussian pre-blur at half a cell, a rotated square grid centered on the art, bilinear sampling at
each dot center, gamma, and an area-proportional radius capped at 0.47 of a cell. Partly
transparent art prints lighter, as it would over white paper. Outside the art there are no dots,
and near its edge the blur takes in the art's own ink only, so a black shape stays black right to
its edge (Affinity's Live Halftone treats the outside as dark and rings the shape with dots).

"Dots can touch" is this script's own option, not Rosette's: the dots grow past touching, up to
solid black at full ink, so dark areas print dark instead of stopping at about 69% coverage.

"Hybrid screening" is this script's own option too: below a drop-out size the dots stop shrinking
and drop out instead, in a 4 × 4 Bayer order, so light tones fade out as fewer dots rather than
ever smaller ones.

"Euclidean" dots are this script's own option too: the checkerboard dot of manga screentone. Black
dots grow from round to a diamond, meet their neighbours as a checkerboard at 50%, and past that
the white gaps close into round white dots that shrink away, so the dark half mirrors the light.

"Line" and "Circular" are this script's own options too, after the modes of Affinity's Live
Halftone: lines at the screen angle, or rings around the art's center, one cell apart, each as wide
as the ink calls for, so full ink prints solid.

"Clip to object" (on by default) puts the dots inside an invisible copy of the object's outline,
so the dots along the edge are cut cleanly along it instead of poking out past it. Only ink inside
the outline counts then, so a drop shadow or outer stroke can't change the dots along the edge.

Written against Affinity's scripting API (beta, Affinity 3.3).
*/

'use strict';

// The script version, shown in its dialog title. Keep it the same as the Version line at the top
// and the script name in Affinity.
const VERSION = "1.5.0";

// Maximum dot radius as a fraction of the cell, as in Rosette: below 0.5 so neighbouring dots
// never touch, which keeps a compound shape of dots from merging into blobs.
const MAX_R_FACTOR = 0.47;

// With "Dots can touch", the largest dot reaches the cell's corners (half its diagonal), so full
// ink is solid black. Not in Rosette: an option of this script only.
const TOUCH_MAX_R_FACTOR = Math.SQRT1_2;

// The share of a cell a dot of radius `r` (in cells) covers, counting only the part inside its own
// cell: past r = 0.5 the dot overlaps its four neighbours, and the overlap is already theirs.
function cellCoverage(r) {
    const area = Math.PI * r * r;
    if (r <= 0.5)
        return area;
    const segment = r * r * Math.acos(0.5 / r) - 0.5 * Math.sqrt(r * r - 0.25);
    return Math.min(1, area - 4 * segment);
}

// The radius (in cells, up to TOUCH_MAX_R_FACTOR) whose dot covers `coverage` (0–1) of its cell.
function radiusForCoverage(coverage) {
    let lo = 0, hi = TOUCH_MAX_R_FACTOR;
    for (let i = 0; i < 40; ++i) {
        const mid = (lo + hi) / 2;
        if (cellCoverage(mid) < coverage)
            lo = mid;
        else
            hi = mid;
    }
    return (lo + hi) / 2;
}

// Euclidean dots are drawn in cell units: the cell runs from -1 to 1 along the screen grid, with
// the dot at its center. The spot function cos(πu) + cos(πv) = k traces the dot's edge, from
// k = 2 (no dot) to k = 0 (the 50% dot: a diamond whose points touch the four neighbouring dots).
// Each quarter of the edge is one cubic Bezier from (a, 0) to (0, a) with handles (a, h) and
// (h, a), with h set so the curve passes through the spot function's own point on the diagonal:
// a circle while the dot is small, a sharp diamond at 50%.
function euclideanQuarter(k) {
    const a = Math.acos(k - 1) / Math.PI;
    const b = Math.acos(k / 2) / Math.PI;
    return { a, h: Math.max(0, (8 * b - 4 * a) / 3) };
}

// The share of its cell a Euclidean dot covers: the area inside one quarter of its edge, since
// that quarter of the dot sits in a quarter of the cell (1 × 1 in cell units).
function euclideanCoverage({ a, h }) {
    const steps = 64;
    let area = 0, px = a, py = 0;
    for (let i = 1; i <= steps; ++i) {
        const t = i / steps, s = 1 - t;
        const x = s * s * s * a + 3 * s * s * t * a + 3 * s * t * t * h;
        const y = 3 * s * s * t * h + 3 * s * t * t * a + t * t * t * a;
        area += px * y - x * py;
        px = x;
        py = y;
    }
    return area / 2;
}

// Quarters and their coverage for k from 2 down to 0, built on first use.
const EUCLIDEAN_STEPS = 512;
let euclideanTable = null;

// The quarter ({a, h}) of the Euclidean dot that covers `coverage` (0–0.5) of its cell.
function euclideanForCoverage(coverage) {
    if (!euclideanTable) {
        euclideanTable = [];
        for (let i = 0; i <= EUCLIDEAN_STEPS; ++i) {
            const q = euclideanQuarter(2 - 2 * i / EUCLIDEAN_STEPS);
            euclideanTable.push({ a: q.a, h: q.h, coverage: euclideanCoverage(q) });
        }
    }
    const c = Math.min(0.5, Math.max(0, coverage));
    let lo = 0, hi = EUCLIDEAN_STEPS;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (euclideanTable[mid].coverage < c)
            lo = mid;
        else
            hi = mid;
    }
    const p = euclideanTable[lo], q = euclideanTable[hi];
    const t = q.coverage > p.coverage ? Math.min(1, Math.max(0, (c - p.coverage) / (q.coverage - p.coverage))) : 0;
    return { a: p.a + t * (q.a - p.a), h: p.h + t * (q.h - p.h) };
}

// The outline of one Euclidean cell covering `coverage` (0–1) of it, as {start, segments} in cell
// units, each segment {line: point} or {c1, c2, end}. Up to 50% it is the black dot. Past 50% it is
// the whole cell with a quarter of a white dot bitten from each corner: the white dots sit where
// four cells meet, and each is the black dot's shape for the ink left over, so neighbouring cells
// at 50% meet in the same diamond from both sides. All outlines run the same way round.
// `corners` is the ink at the corners (1, 1), (-1, 1), (-1, -1) and (1, -1), each sizing the
// white dot centered there. The four cells around a white dot all read the same corner, so its
// quarters match and it comes out whole, even where the tone changes from cell to cell.
function euclideanOutline(coverage, corners = [coverage, coverage, coverage, coverage]) {
    if (coverage <= 0.5) {
        const { a, h } = euclideanForCoverage(coverage);
        return {
            start: [a, 0],
            segments: [
                { c1: [a, h], c2: [h, a], end: [0, a] },
                { c1: [-h, a], c2: [-a, h], end: [-a, 0] },
                { c1: [-a, -h], c2: [-h, -a], end: [0, -a] },
                { c1: [h, -a], c2: [a, -h], end: [a, 0] },
            ],
        };
    }
    // A corner inked to 50% or less gets the largest white dot, the 50% diamond.
    const [q1, q2, q3, q4] = corners.map((c) => euclideanForCoverage(1 - Math.max(0.5, c)));
    const segments = [];
    // A bite that has shrunk to nothing leaves the corner square.
    const bite = (q, c1, c2, end) => {
        if (q.a > 1e-6)
            segments.push({ c1, c2, end });
    };
    segments.push({ line: [1, 1 - q1.a] });
    bite(q1, [1 - q1.h, 1 - q1.a], [1 - q1.a, 1 - q1.h], [1 - q1.a, 1]);
    segments.push({ line: [-1 + q2.a, 1] });
    bite(q2, [-1 + q2.a, 1 - q2.h], [-1 + q2.h, 1 - q2.a], [-1, 1 - q2.a]);
    segments.push({ line: [-1, -1 + q3.a] });
    bite(q3, [-1 + q3.h, -1 + q3.a], [-1 + q3.a, -1 + q3.h], [-1 + q3.a, -1]);
    segments.push({ line: [1 - q4.a, -1] });
    bite(q4, [1 - q4.a, -1 + q4.h], [1 - q4.h, -1 + q4.a], [1, -1 + q4.a]);
    return { start: [1, -1 + q4.a], segments };
}

// Hybrid screening's order for dropping dots: a 4 × 4 Bayer matrix, 16 steps from one dot in
// every cell down to none. Its rows and columns follow the screen grid, so it turns with the angle.
const BAYER_4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5,
];

// With clipping, a dot on the edge with less than this share of it on the art is dropped: the
// clip would leave only a thin sliver of it, which looks harsh.
const MIN_VISIBLE_SHARE = 0.25;

// Ink below one 8-bit step counts as bare paper and gets no dot, even with a minimum dot size.
const WHITE_CUTOFF = 1 / 255;

// Blur and sample at about this many pixels per cell: halftoning a large print image at full
// resolution would take minutes, and one sample per cell gains nothing from more pixels.
const PIXELS_PER_CELL = 8;

// Ink density (0 = paper, 1 = full ink) of every pixel, as Float32Array of w * h.
// `format` is "RGBA8", "RGBA16" or "CMYKA8"; `data` the matching typed array. Each pixel is
// composited over white paper, so transparent pixels are no ink.
function densityFromPixels(data, w, h, format) {
    const out = new Float32Array(w * h);
    const max = format == "RGBA16" ? 65535 : 255;
    const premultiplied = format != "CMYKA8" && isPremultiplied(data, w * h);
    for (let i = 0; i < w * h; ++i) {
        if (format == "CMYKA8") {
            // Five channels: C, M, Y, K, alpha.
            const q = i * 5;
            const c = data[q] / max, m = data[q + 1] / max, y = data[q + 2] / max, k = data[q + 3] / max;
            const luma = (1 - k) * (0.2126 * (1 - c) + 0.7152 * (1 - m) + 0.0722 * (1 - y));
            out[i] = (data[q + 4] / max) * (1 - luma);
            continue;
        }
        const p = i * 4;
        const a = data[p + 3] / max;
        const luma = (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) / max;
        // Over white: straight color is a * color + (1 - a); premultiplied color already holds
        // the a * color part.
        out[i] = Math.max(0, premultiplied ? a - luma : a * (1 - luma));
    }
    return out;
}

// Where the art is, as Float32Array of w * h: 1 for every pixel with any opacity, 0 outside it.
// Faint pixels count fully, so a gradient that fades to transparent stays inside right to its end.
function maskFromPixels(data, w, h, format) {
    const out = new Float32Array(w * h);
    const step = format == "CMYKA8" ? 5 : 4;
    for (let i = 0; i < w * h; ++i)
        out[i] = data[i * step + step - 1] > 0 ? 1 : 0;
    return out;
}

// How much of each pixel the art covers, as Float32Array of w * h (0–1), for finding its edge to
// a fraction of a pixel: an edge pixel's opacity is the share of it inside the outline. Opacity is
// read against the most opaque pixel within two pixels, so art that is partly transparent all
// over still counts as covering its pixels fully, and only the edge's own fall-off counts.
function edgeFromPixels(data, w, h, format) {
    const step = format == "CMYKA8" ? 5 : 4;
    const max = format == "RGBA16" ? 65535 : 255;
    const alpha = new Float32Array(w * h);
    for (let i = 0; i < w * h; ++i)
        alpha[i] = data[i * step + step - 1] / max;
    // Largest opacity within two pixels, across then down.
    const R = 2;
    const across = new Float32Array(w * h), near = new Float32Array(w * h);
    for (let y = 0; y < h; ++y)
        for (let x = 0; x < w; ++x) {
            let m = 0;
            for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); ++k)
                m = Math.max(m, alpha[y * w + k]);
            across[y * w + x] = m;
        }
    for (let y = 0; y < h; ++y)
        for (let x = 0; x < w; ++x) {
            let m = 0;
            for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); ++k)
                m = Math.max(m, across[k * w + x]);
            near[y * w + x] = m;
        }
    const out = new Float32Array(w * h);
    for (let i = 0; i < w * h; ++i)
        out[i] = near[i] > 0 ? alpha[i] / near[i] : 0;
    return out;
}

// True when no pixel has a color channel above its alpha, which straight (unpremultiplied)
// color almost always has somewhere when any pixel is partly transparent. Fully opaque images
// read the same either way.
function isPremultiplied(data, count) {
    for (let p = 0; p < count * 4; p += 4) {
        const a = data[p + 3];
        if (data[p] > a || data[p + 1] > a || data[p + 2] > a)
            return false;
    }
    return true;
}

// Averages `factor` × `factor` blocks; the result is ceil(w / factor) × ceil(h / factor).
function downsample(src, w, h, factor) {
    if (factor <= 1)
        return { data: src, w, h };
    const dw = Math.ceil(w / factor), dh = Math.ceil(h / factor);
    const out = new Float32Array(dw * dh);
    for (let dy = 0; dy < dh; ++dy) {
        const y0 = dy * factor, y1 = Math.min(h, y0 + factor);
        for (let dx = 0; dx < dw; ++dx) {
            const x0 = dx * factor, x1 = Math.min(w, x0 + factor);
            let sum = 0;
            for (let y = y0; y < y1; ++y)
                for (let x = x0; x < x1; ++x)
                    sum += src[y * w + x];
            out[dy * dw + dx] = sum / ((x1 - x0) * (y1 - y0));
        }
    }
    return { data: out, w: dw, h: dh };
}

// Separable Gaussian blur with standard deviation `sigma`, edges extended.
function gaussianBlur(src, w, h, sigma) {
    if (sigma < 0.1)
        return src;
    const radius = Math.ceil(sigma * 3);
    const kernel = new Float32Array(2 * radius + 1);
    let total = 0;
    for (let i = -radius; i <= radius; ++i)
        total += kernel[i + radius] = Math.exp(-(i * i) / (2 * sigma * sigma));
    for (let i = 0; i < kernel.length; ++i)
        kernel[i] /= total;
    const clamp = (v, hi) => (v < 0 ? 0 : v > hi ? hi : v);
    const tmp = new Float32Array(w * h);
    for (let y = 0; y < h; ++y)
        for (let x = 0; x < w; ++x) {
            let sum = 0;
            for (let k = -radius; k <= radius; ++k)
                sum += kernel[k + radius] * src[y * w + clamp(x + k, w - 1)];
            tmp[y * w + x] = sum;
        }
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; ++y)
        for (let x = 0; x < w; ++x) {
            let sum = 0;
            for (let k = -radius; k <= radius; ++k)
                sum += kernel[k + radius] * tmp[clamp(y + k, h - 1) * w + x];
            out[y * w + x] = sum;
        }
    return out;
}

// Bilinear sample at (x, y), with pixel centers at whole numbers as in Rosette; edges extended.
function sampleBilinear(arr, w, h, x, y) {
    const cx = (v, hi) => (v < 0 ? 0 : v > hi ? hi : v);
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = x - x0, ty = y - y0;
    const get = (xi, yi) => arr[cx(yi, h - 1) * w + cx(xi, w - 1)];
    return get(x0, y0) * (1 - tx) * (1 - ty) + get(x0 + 1, y0) * tx * (1 - ty)
        + get(x0, y0 + 1) * (1 - tx) * ty + get(x0 + 1, y0 + 1) * tx * ty;
}

// Dots {x, y, r} in pixels of the density image: Rosette's rotated grid (halftone.py, _iter_dots)
// over the image's diagonal, centered on the image, keeping dots whose center lies on the image.
// `minRadius` is a fraction (0–1) of the largest dot, as Rosette's --min-radius. With `canTouch`,
// dots grow past touching until full ink is solid black, each covering as much of its cell as the
// ink calls for. `dropOut` (0–1 of the largest dot, 0 for off) turns on hybrid screening: a dot
// that would be smaller than that stays at that size, and BAYER_4 picks which cells keep one.
// `mask` (from maskFromPixels, optional) marks where the art is: a dot centered outside it gets
// none, and a dot near its edge is blurred from the ink inside it only, so the edge keeps its tone.
// With `euclidean`, dots are {x, y, c, corners} instead, c the share of the cell to ink and corners
// (past 50% only) the ink at its four corners (see euclideanOutline), and `canTouch` is ignored:
// the minimum and drop-out sizes are then a share of the 50% dot's width.
// With `reachEdges` (for dots that will be clipped to the art), a cell centered just outside the
// art still gets a dot when any of it lies on the art, inked from the art beside it, so the clip
// leaves no bare notches along the edge, and a separate dot with less than MIN_VISIBLE_SHARE of it
// on the art is dropped, so the clip leaves no slivers. `edge` (from edgeFromPixels, optional)
// measures that share against the art's edge to a fraction of a pixel.
function computeDots(density, w, h, opts) {
    const { cellPx, angleDeg, gamma, minRadius, canTouch, dropOut = 0, mask, edge = null, euclidean = false, reachEdges = false } = opts;
    const factor = Math.max(1, Math.floor(cellPx / PIXELS_PER_CELL));
    const sigma = cellPx / 2 / factor;
    const small = downsample(density, w, h, factor);
    const blurred = gaussianBlur(small.data, small.w, small.h, sigma);
    // Blurring the mask the same way gives the share of each blur that falls inside the art, and
    // dividing by it leaves the ink inside only, not ink averaged with the bare paper around it.
    const smallMask = mask ? downsample(mask, w, h, factor).data : null;
    const blurredMask = mask ? gaussianBlur(smallMask, small.w, small.h, sigma) : null;

    const maxR = cellPx * (canTouch ? TOUCH_MAX_R_FACTOR : MAX_R_FACTOR);
    const rMin = Math.min(1, Math.max(0, minRadius)) * maxR;
    const minCoverage = cellCoverage(rMin / cellPx);
    const rDrop = Math.min(1, Math.max(0, dropOut)) * maxR;
    const dropCoverage = cellCoverage(rDrop / cellPx);
    // A Euclidean dot's coverage goes with the square of its width, and the 50% dot covers half.
    const eMinCoverage = 0.5 * Math.min(1, Math.max(0, minRadius)) ** 2;
    const eDropCoverage = 0.5 * Math.min(1, Math.max(0, dropOut)) ** 2;
    const rad = angleDeg * Math.PI / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    const halfGrid = Math.hypot(w, h);
    const count = Math.ceil(2 * halfGrid / cellPx) + 2;
    // True when the point (u, v) of the cell centered at (px, py), in cell units along the grid
    // (the cell runs from -1 to 1), lies on the art.
    const half = cellPx / 2;
    const onArt = (px, py, u, v) => {
        const x = Math.round(px + (u * cosA - v * sinA) * half);
        const y = Math.round(py + (u * sinA + v * cosA) * half);
        return x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] > 0;
    };
    // True when the cell centered at (px, py) reaches the art at a corner or edge midpoint.
    const CELL_PROBES = [[1, 1], [-1, 1], [-1, -1], [1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const cellReachesArt = (px, py) => CELL_PROBES.some(([u, v]) => onArt(px, py, u, v));
    // As onArt, but placing the art's edge where its pixels are half covered, read between pixels,
    // so it lies within a fraction of a pixel of the outline the clip follows. onArt counts any
    // partly covered pixel, which puts the edge up to a pixel further out: generous for finding
    // cells to draw, but a large error on a dot only a few pixels wide. Falls back to onArt
    // without `edge`.
    const insideOutline = edge
        ? (px, py, u, v) => {
            const x = px + (u * cosA - v * sinA) * half;
            const y = py + (u * sinA + v * cosA) * half;
            // Pixel i covers i to i + 1, so its center is at i + 0.5.
            return x >= 0 && x <= w && y >= 0 && y <= h && sampleBilinear(edge, w, h, x - 0.5, y - 0.5) >= 0.5;
        }
        : onArt;
    // The share (0–1) of a dot that lands on the art. `extent` is how far the dot reaches from its
    // center and `inDot(u, v)` says whether a point is in it, both in cell units. A dot well inside
    // the art is all on it; one on the edge is checked at a grid of points over it.
    const visibleShare = (px, py, extent, inDot) => {
        if (insideOutline(px, py, 0, 0) && CELL_PROBES.every(([u, v]) => insideOutline(px, py, u * extent, v * extent)))
            return 1;
        const n = 8;
        let inside = 0, total = 0;
        for (let i = 0; i < n; ++i)
            for (let j = 0; j < n; ++j) {
                const u = extent * ((2 * i + 1) / n - 1), v = extent * ((2 * j + 1) / n - 1);
                if (!inDot(u, v))
                    continue;
                ++total;
                if (insideOutline(px, py, u, v))
                    ++inside;
            }
        return total > 0 ? inside / total : 1;
    };
    // A point of the art, or one just outside it when reaching edges, whose ink can be read.
    const readable = (sx, sy) => sampleBilinear(smallMask, small.w, small.h, sx, sy) >= 0.5
        || (reachEdges && sampleBilinear(blurredMask, small.w, small.h, sx, sy) > 1e-3);
    // The Euclidean ink (0–1) at grid corner (i, j), where four cells meet, or null outside the
    // art. Each corner is read once and shared by its four cells.
    const cornerCache = new Map();
    const cornerInk = (i, j) => {
        const key = i * (count + 1) + j;
        if (cornerCache.has(key))
            return cornerCache.get(key);
        const gx = -halfGrid + j * cellPx, gy = -halfGrid + i * cellPx;
        const px = w / 2 + gx * cosA - gy * sinA, py = h / 2 + gx * sinA + gy * cosA;
        const sx = (px - factor / 2) / factor, sy = (py - factor / 2) / factor;
        let ink = null;
        if (!mask || readable(sx, sy)) {
            let d = sampleBilinear(blurred, small.w, small.h, sx, sy);
            if (mask)
                d = Math.min(1, d / Math.max(1e-6, sampleBilinear(blurredMask, small.w, small.h, sx, sy)));
            const curved = gamma == 1 ? d : Math.pow(Math.max(0, d), gamma);
            ink = Math.min(1, curved * (1 - eMinCoverage) + eMinCoverage);
        }
        cornerCache.set(key, ink);
        return ink;
    };
    const dots = [];
    for (let row = 0; row < count; ++row) {
        const gy = -halfGrid + row * cellPx + cellPx * 0.5;
        for (let col = 0; col < count; ++col) {
            const gx = -halfGrid + col * cellPx + cellPx * 0.5;
            const px = w / 2 + gx * cosA - gy * sinA;
            const py = h / 2 + gx * sinA + gy * cosA;
            // The render's edge is the art's edge, so reaching edges takes in cells just past it.
            const margin = reachEdges ? half * Math.SQRT2 : 0;
            if (px < -margin || px > w + margin || py < -margin || py > h + margin)
                continue;
            // Pixel centers sit at whole numbers in the downsampled image's own pixels.
            const sx = (px - factor / 2) / factor, sy = (py - factor / 2) / factor;
            let d = sampleBilinear(blurred, small.w, small.h, sx, sy);
            if (mask) {
                if (sampleBilinear(smallMask, small.w, small.h, sx, sy) < 0.5
                    && !(reachEdges && readable(sx, sy) && cellReachesArt(px, py)))
                    continue;
                d = Math.min(1, d / Math.max(1e-6, sampleBilinear(blurredMask, small.w, small.h, sx, sy)));
            }
            if (d < WHITE_CUTOFF)
                continue;
            const curved = gamma == 1 ? d : Math.pow(d, gamma);
            if (euclidean) {
                let c = curved * (1 - eMinCoverage) + eMinCoverage;
                if (c < eDropCoverage) {
                    if (c / eDropCoverage <= (BAYER_4[(row % 4) * 4 + (col % 4)] + 0.5) / 16)
                        continue;
                    c = eDropCoverage;
                }
                // About as small as the smallest round dot kept below.
                if (c * cellPx * cellPx < 0.008)
                    continue;
                c = Math.min(1, c);
                // A sliver of a dot left by the clip is dropped. Past 50% the cells join into one
                // solid area, and dropping one would cut a notch into it, so those all stay.
                if (reachEdges && c <= 0.5) {
                    const { a } = euclideanForCoverage(c);
                    const k = Math.cos(Math.PI * a) + 1;
                    if (visibleShare(px, py, a, (u, v) => Math.cos(Math.PI * u) + Math.cos(Math.PI * v) >= k) < MIN_VISIBLE_SHARE)
                        continue;
                }
                // Past 50% the white dots at the cell's corners are sized from the ink there.
                const corners = c > 0.5
                    ? [[1, 1], [0, 1], [0, 0], [1, 0]].map(([dj, di]) => cornerInk(row + di, col + dj) ?? c)
                    : null;
                dots.push({ x: px, y: py, c, corners });
                continue;
            }
            let r = canTouch
                ? cellPx * radiusForCoverage(curved * (1 - minCoverage) + minCoverage)
                : Math.sqrt(Math.max(0, curved * (maxR * maxR - rMin * rMin) + rMin * rMin));
            // Hybrid screening: below the drop-out size, the ink this cell needs, as a share of a
            // drop-out dot, decides whether it gets one. Across each 4 × 4 block of cells the dots
            // kept cover the same ink the smaller dots would have.
            if (r < rDrop) {
                const share = cellCoverage(r / cellPx) / dropCoverage;
                if (share <= (BAYER_4[(row % 4) * 4 + (col % 4)] + 0.5) / 16)
                    continue;
                r = rDrop;
            }
            if (r < 0.05)
                continue;
            // A sliver of a dot left by the clip is dropped, unless the dot reaches its neighbours
            // and is part of a solid area, where dropping it would cut a notch.
            if (reachEdges && r <= half) {
                const e = r / half;
                if (visibleShare(px, py, e, (u, v) => u * u + v * v <= e * e) < MIN_VISIBLE_SHARE)
                    continue;
            }
            dots.push({ x: px, y: py, r });
        }
    }
    return dots;
}

// The dialog's patterns: two dot shapes, then two line screens.
const PATTERNS = ["Round", "Euclidean", "Line", "Circular"];

// Line and Circular screens draw lines of ink instead of dots, sampled this many times per cell
// along each line.
const LINE_SAMPLES_PER_CELL = 4;

// Line and Circular screens, as computeDots for dots: the lines of a line screen, or the rings of a
// circular one, in pixels of the density image. The lines run along the screen angle, one cell
// apart, on the same rows as the dots; the rings are centered on the image, one cell apart. Each
// line is as wide as the share of its band the ink calls for, so full ink is a whole cell wide, the
// lines meet, and dark areas print solid. A line breaks where the ink is white, tapering to a point,
// and ends square at the art's edge. `minRadius` is the minimum width as a share of a cell.
// Returns shapes, each a list of closed outlines, each a list of [x, y] points: one outline for a
// stretch of line, or two for a whole ring (its outer edge, and its inner edge the other way round,
// which cuts the hole). With `reachEdges` (for lines that will be clipped to the art), lines run on
// past the art's edge, inked from the art beside it, so the clip cuts them along the edge, and a
// stretch where less than MIN_VISIBLE_SHARE of the line's width is on the art is dropped, so the
// clip leaves no slivers.
function computeLines(density, w, h, opts) {
    const { cellPx, angleDeg, gamma, minRadius, circular = false, mask = null, edge = null, reachEdges = false } = opts;
    const factor = Math.max(1, Math.floor(cellPx / PIXELS_PER_CELL));
    const sigma = cellPx / 2 / factor;
    const small = downsample(density, w, h, factor);
    const blurred = gaussianBlur(small.data, small.w, small.h, sigma);
    const smallMask = mask ? downsample(mask, w, h, factor).data : null;
    const blurredMask = mask ? gaussianBlur(smallMask, small.w, small.h, sigma) : null;
    const minWidth = Math.min(1, Math.max(0, minRadius));
    const half = cellPx / 2;
    const margin = reachEdges ? cellPx : 0;

    // True when the point (x, y) lies on the art: against its edge to a fraction of a pixel when
    // `edge` is given (see computeDots' insideOutline), else any pixel of it.
    const onArt = edge
        ? (x, y) => x >= 0 && x <= w && y >= 0 && y <= h && sampleBilinear(edge, w, h, x - 0.5, y - 0.5) >= 0.5
        : (x, y) => {
            const xi = Math.floor(x), yi = Math.floor(y);
            return xi >= 0 && xi < w && yi >= 0 && yi < h && (!mask || mask[yi * w + xi] > 0);
        };
    // The share (0–1) of the line's width across (x, y) that lies on the art, along the normal
    // (nx, ny), the line being `hw` wide on either side.
    const visibleShare = (x, y, nx, ny, hw) => {
        if (onArt(x, y) && onArt(x + nx * hw, y + ny * hw) && onArt(x - nx * hw, y - ny * hw))
            return 1;
        const n = 8;
        let inside = 0;
        for (let i = 0; i < n; ++i) {
            const t = hw * ((2 * i + 1) / n - 1);
            if (onArt(x + nx * t, y + ny * t))
                ++inside;
        }
        return inside / n;
    };
    // The line's half width at (x, y), 0 where the ink is white, or OUT where there is no line:
    // off the art, or a sliver the clip would leave.
    const OUT = -1;
    const halfWidthAt = (x, y, nx, ny) => {
        if (x < -margin || x > w + margin || y < -margin || y > h + margin)
            return OUT;
        const sx = (x - factor / 2) / factor, sy = (y - factor / 2) / factor;
        let d = sampleBilinear(blurred, small.w, small.h, sx, sy);
        if (mask) {
            if (sampleBilinear(smallMask, small.w, small.h, sx, sy) < 0.5
                && !(reachEdges && sampleBilinear(blurredMask, small.w, small.h, sx, sy) > 1e-3))
                return OUT;
            d = Math.min(1, d / Math.max(1e-6, sampleBilinear(blurredMask, small.w, small.h, sx, sy)));
        }
        if (d < WHITE_CUTOFF)
            return 0;
        const curved = gamma == 1 ? d : Math.pow(d, gamma);
        const hw = half * (curved * (1 - minWidth) + minWidth);
        // Only a line partly on the art makes a sliver: one wholly off it is clipped away whole,
        // and keeping it lets a line run on past the edge instead of stopping short of it.
        if (reachEdges) {
            const share = visibleShare(x, y, nx, ny, hw);
            if (share > 0 && share < MIN_VISIBLE_SHARE)
                return OUT;
        }
        return hw;
    };

    // The outlines of one track: `pts` its points along the line, each {x, y, nx, ny, hw}, `closed`
    // for a ring. With `straight`, points whose width lies on a straight line between their
    // neighbours are left out, which keeps long even stretches to a few points.
    const shapes = [];
    const tolerance = 0.01 * cellPx;
    const side = (p, s) => [p.x + s * p.nx * p.hw, p.y + s * p.ny * p.hw];
    const addRun = (pts, idx, before, after, straight) => {
        let keep = idx;
        if (straight && idx.length > 2) {
            keep = [idx[0]];
            let a = 0;
            for (let c = 2; c < idx.length; ++c) {
                const ha = pts[idx[a]].hw, hc = pts[idx[c]].hw;
                let fits = c - a <= 64;
                for (let m = a + 1; m < c && fits; ++m)
                    fits = Math.abs(pts[idx[m]].hw - (ha + (hc - ha) * (m - a) / (c - a))) <= tolerance;
                if (!fits) {
                    keep.push(idx[c - 1]);
                    a = c - 1;
                }
            }
            keep.push(idx[idx.length - 1]);
        }
        const outline = [];
        // White beside the run: the line tapers to a point there.
        if (before && before.hw == 0)
            outline.push([before.x, before.y]);
        for (const i of keep)
            outline.push(side(pts[i], 1));
        if (after && after.hw == 0)
            outline.push([after.x, after.y]);
        for (let k = keep.length - 1; k >= 0; --k)
            outline.push(side(pts[keep[k]], -1));
        // A single point with square ends has no length.
        if (outline.length > 2)
            shapes.push([outline]);
    };
    const addTrack = (pts, closed) => {
        const n = pts.length;
        if (closed && pts.every((p) => p.hw > 0)) {
            const outer = pts.map((p) => side(p, 1));
            const inner = pts.map((p) => side(p, -1)).reverse();
            // The innermost ring at full ink is a solid disc, with no hole to cut.
            const hole = pts.some((p) => Math.hypot(p.x - w / 2, p.y - h / 2) - p.hw > 0.01);
            shapes.push(hole ? [outer, inner] : [outer]);
            return;
        }
        // A ring is read from just past a gap, so no stretch of it runs through its start.
        const start = closed ? pts.findIndex((p) => !(p.hw > 0)) : 0;
        let run = [];
        const flush = (next) => {
            if (run.length > 0) {
                const before = closed || run[0] > 0 ? pts[(run[0] - 1 + n) % n] : null;
                addRun(pts, run, before, next, !circular);
            }
            run = [];
        };
        for (let k = 0; k < n; ++k) {
            const i = (start + k) % n;
            if (pts[i].hw > 0)
                run.push(i);
            else
                flush(pts[i]);
        }
        flush(closed ? pts[start] : null);
    };

    const step = cellPx / LINE_SAMPLES_PER_CELL;
    const cx = w / 2, cy = h / 2;
    if (circular) {
        const reach = Math.hypot(w, h) / 2 + margin;
        for (let k = 0; (k + 0.5) * cellPx - half <= reach; ++k) {
            const r = (k + 0.5) * cellPx;
            const n = Math.max(12, Math.ceil(2 * Math.PI * r / step));
            const pts = [];
            for (let i = 0; i < n; ++i) {
                const t = 2 * Math.PI * i / n;
                const nx = Math.cos(t), ny = Math.sin(t);
                const x = cx + r * nx, y = cy + r * ny;
                pts.push({ x, y, nx, ny, hw: halfWidthAt(x, y, nx, ny) });
            }
            addTrack(pts, true);
        }
        return shapes;
    }
    const rad = angleDeg * Math.PI / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    // Along the line (cosA, sinA), across it (-sinA, cosA).
    const nx = -sinA, ny = cosA;
    const halfGrid = Math.hypot(w, h) / 2 + margin;
    const steps = Math.ceil(2 * halfGrid / step);
    // The rows of the dot grid (see computeDots), but only as far out as the art reaches.
    for (let row = 0; ; ++row) {
        const v = -Math.hypot(w, h) + (row + 0.5) * cellPx;
        if (v > halfGrid + half)
            break;
        if (v < -halfGrid - half)
            continue;
        const pts = [];
        for (let i = 0; i <= steps; ++i) {
            const u = -halfGrid + i * step;
            const x = cx + u * cosA + v * nx, y = cy + u * sinA + v * ny;
            pts.push({ x, y, nx, ny, hw: halfWidthAt(x, y, nx, ny) });
        }
        addTrack(pts, false);
    }
    return shapes;
}

// Renders the object to RGBA8 pixels, as it appears with its fills and effects, without changing
// the document. Returns {density, mask, w, h, box}: the ink of every pixel, where the art is, and
// the document rectangle the pixels cover.
function readPixels(node) {
    const { NodeRenderingEngine, NodeRenderingEngineOptions, RasterFormat } = require('/rasterobject.js');
    // The render covers the visible box, not the base box: text glyphs (swashes, slanted letters)
    // and effects like shadows reach past the base box, and mapping the pixels onto the smaller
    // base box pulled every dot toward its top-left corner.
    const box = node.spreadVisibleBox;
    // One pixel per document unit, or fewer for very large art: past a few million pixels the
    // blur only gets slower, since every dot is sampled from a blurred image anyway.
    const options = NodeRenderingEngineOptions.create();
    options.scale = Math.min(1, Math.sqrt(MAX_RENDER_PIXELS / (box.width * box.height)));
    const engine = NodeRenderingEngine.create(node, RasterFormat.RGBA8, options);
    const w = engine.width, h = engine.height;
    const data = new Uint8Array(engine.createCompatibleBuffer(true).buffer);
    return {
        density: densityFromPixels(data, w, h, "RGBA8"),
        mask: maskFromPixels(data, w, h, "RGBA8"),
        edge: edgeFromPixels(data, w, h, "RGBA8"),
        w, h, box,
    };
}

const MAX_RENDER_PIXELS = 4e6;

// The object's outline in spread coordinates, to clip the dots to: a shape's or text's own curves,
// the curves of everything in a group, or the frame of a placed image. Returns {poly, winding},
// winding the fill rule the outline needs, or null when there is no outline to read.
function readOutline(node) {
    const { PolyCurve, WindingOrder } = require('/geometry.js');
    try {
        const poly = PolyCurve.create();
        const add = (n) => {
            const ppc = n.curvesInterface?.polyPolyCurves;
            if (ppc && ppc.polyCurveCount > 0) {
                for (let i = 0; i < ppc.polyCurveCount; ++i) {
                    const part = ppc.getTransformedPolyCurve(i);
                    part.transform(n.baseToSpreadTransform);
                    for (const curve of part)
                        poly.addCurve(curve);
                }
                return;
            }
            const children = n.children ? [...n.children] : [];
            if (children.length > 0) {
                for (const child of children)
                    add(child);
                return;
            }
            const { CurveBuilder } = require('/geometry.js');
            const b = n.baseBox, xf = n.baseToSpreadTransform;
            const corner = (x, y) => xf.applyToPoint({ x, y });
            poly.addCurve(CurveBuilder.create()
                .begin(corner(b.x, b.y))
                .lineTo(corner(b.x + b.width, b.y))
                .lineTo(corner(b.x + b.width, b.y + b.height))
                .lineTo(corner(b.x, b.y + b.height))
                .close().createCurve());
        };
        add(node);
        if (poly.curveCount == 0)
            return null;
        // One shape keeps its own fill rule, so its holes stay holes. The parts of a group join
        // where they overlap, as they print.
        const winding = node.curvesInterface?.polyPolyCurves?.polyCurveCount > 0
            ? node.curvesInterface.windingOrder
            : WindingOrder.NonZero;
        return { poly, winding };
    }
    catch (err) {
        return null;
    }
}

// How much of each pixel of a render of `box` at w × h pixels lies inside `outline` ({poly,
// winding} from readOutline), as Float32Array of w * h (0–1): the art as its outline draws it,
// without the shadows, glows or outer strokes a render also shows. Each pixel row is scanned at
// four heights, and each run inside the outline is shared out over the pixels it crosses.
function coverageFromOutline(outline, box, w, h) {
    const { Polygon, WindingOrder } = require('/geometry.js');
    const sx = w / box.width, sy = h / box.height;
    const nonZero = (outline.winding?.value ?? outline.winding) == (WindingOrder.NonZero?.value ?? WindingOrder.NonZero);
    // The outline as straight edges in pixels, each listed under every row it crosses.
    const rows = Array.from({ length: h }, () => []);
    const tolerance = 0.2 / Math.max(sx, sy);
    for (const curve of outline.poly) {
        const pg = new Polygon(curve.generatePolygon(tolerance));
        const n = pg.pointCount;
        if (n < 2)
            continue;
        let p = pg.getPoint(n - 1);
        let px = (p.x - box.x) * sx, py = (p.y - box.y) * sy;
        for (let i = 0; i < n; ++i) {
            const q = pg.getPoint(i);
            const qx = (q.x - box.x) * sx, qy = (q.y - box.y) * sy;
            if (py != qy) {
                const e = { x0: px, y0: py, x1: qx, y1: qy, dir: qy > py ? 1 : -1 };
                const r0 = Math.max(0, Math.floor(Math.min(py, qy))), r1 = Math.min(h - 1, Math.floor(Math.max(py, qy)));
                for (let r = r0; r <= r1; ++r)
                    rows[r].push(e);
            }
            px = qx;
            py = qy;
        }
    }
    const S = 4;
    const out = new Float32Array(w * h);
    for (let r = 0; r < h; ++r) {
        const edges = rows[r];
        if (edges.length == 0)
            continue;
        for (let k = 0; k < S; ++k) {
            const y = r + (k + 0.5) / S;
            const hits = [];
            for (const e of edges)
                if ((e.y0 <= y) != (e.y1 <= y))
                    hits.push({ x: e.x0 + (y - e.y0) * (e.x1 - e.x0) / (e.y1 - e.y0), dir: e.dir });
            hits.sort((a, b) => a.x - b.x);
            let wind = 0, start = 0;
            for (const hit of hits) {
                const wasInside = nonZero ? wind != 0 : (wind & 1) == 1;
                wind += hit.dir;
                const isInside = nonZero ? wind != 0 : (wind & 1) == 1;
                if (!wasInside && isInside)
                    start = hit.x;
                else if (wasInside && !isInside) {
                    const a = Math.max(0, start), b = Math.min(w, hit.x);
                    if (b <= a)
                        continue;
                    const ia = Math.floor(a), ib = Math.floor(b), row = r * w;
                    if (ia == ib)
                        out[row + ia] += (b - a) / S;
                    else {
                        out[row + ia] += (ia + 1 - a) / S;
                        for (let i = ia + 1; i < ib; ++i)
                            out[row + i] += 1 / S;
                        if (ib < w)
                            out[row + ib] += (b - ib) / S;
                    }
                }
            }
        }
    }
    for (let i = 0; i < w * h; ++i)
        out[i] = Math.min(1, out[i]);
    return out;
}

// The render's ink, art map and edge as the outline draws them, for clipped dots: ink outside the
// outline (a drop shadow, a glow, an outer stroke) is left out, so it can't lighten or darken the
// dots along the edge the clip cuts. Null when the outline can't be read.
function clippedArt(source) {
    try {
        const coverage = coverageFromOutline(source.outline, source.box, source.w, source.h);
        const n = source.w * source.h;
        const density = new Float32Array(n), mask = new Float32Array(n);
        for (let i = 0; i < n; ++i) {
            mask[i] = coverage[i] > 0 ? 1 : 0;
            density[i] = coverage[i] > 0 ? source.density[i] : 0;
        }
        return { density, mask, edge: coverage };
    }
    catch (err) {
        return null;
    }
}

// The command that adds the dots for `settings` ({cell, angle, gamma, minDot, canTouch, dropOut,
// pattern, clip, separate}, cell in document units, minDot and dropOut in percent, dropOut 0 for
// off, pattern one of PATTERNS) above the selection, named "Rosette halftone", as one undo step.
// With `clip` and an outline in `source.outline`, "Rosette halftone" is the clipping outline, with
// the dots inside it. Null when there are no dots to draw. Line and Circular draw lines instead of
// dots, and ignore canTouch and dropOut.
function dotsCommand(source, settings) {
    const { BlendMode } = require('affinity:common');
    const { SVG11 } = require('/colours.js');
    const { InsertionMode } = require('affinity:commands');
    const { AddChildNodesCommandBuilder, CompoundCommandBuilder, DocumentCommand } = require('/commands.js');
    const { FillDescriptor } = require('/fills.js');
    const { Curve, CurveBuilder, PolyCurve, Rectangle, WindingOrder } = require('/geometry.js');
    const { LineStyleDescriptor } = require('/linestyle.js');
    const { PolyCurveNodeDefinition } = require('/nodes.js');

    const box = source.box;
    // Across and down separately: the render rounds each side up to whole pixels.
    const pxPerUnitX = source.w / box.width, pxPerUnitY = source.h / box.height;
    const pxPerUnit = (pxPerUnitX + pxPerUnitY) / 2;
    const cellPx = settings.cell * pxPerUnit;
    // Clipped dots read the art as its outline draws it (source.clipped, from clippedArt).
    const clipping = settings.clip && source.outline != null;
    const art = clipping && source.clipped ? source.clipped : source;
    const lines = settings.pattern == "Line" || settings.pattern == "Circular";
    const opts = {
        cellPx,
        angleDeg: settings.angle,
        gamma: settings.gamma,
        minRadius: settings.minDot / 100,
        canTouch: settings.canTouch,
        dropOut: settings.dropOut / 100,
        mask: art.mask,
        edge: art.edge,
        euclidean: settings.pattern == "Euclidean",
        circular: settings.pattern == "Circular",
        reachEdges: clipping,
    };
    const dots = lines ? computeLines(art.density, source.w, source.h, opts) : computeDots(art.density, source.w, source.h, opts);
    if (dots.length == 0)
        return null;

    const ink = FillDescriptor.createSolid(SVG11.black, BlendMode.Normal);
    const none = FillDescriptor.createNone();
    const noLine = LineStyleDescriptor.createDefault(0);
    // Pixels to document units: the rendered pixels cover `box` exactly.
    const ellipse = (d) => {
        const x = box.x + d.x / pxPerUnitX, y = box.y + d.y / pxPerUnitY, r = d.r / pxPerUnit;
        return Curve.createEllipse(new Rectangle(x - r, y - r, 2 * r, 2 * r));
    };
    // A Euclidean cell's outline, from cell units along the turned screen grid to the document.
    const rad = settings.angle * Math.PI / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad), half = cellPx / 2;
    const euclidean = (d) => {
        const at = ([u, v]) => ({
            x: box.x + (d.x + (u * cosA - v * sinA) * half) / pxPerUnitX,
            y: box.y + (d.y + (u * sinA + v * cosA) * half) / pxPerUnitY,
        });
        const outline = euclideanOutline(d.c, d.corners ?? undefined);
        const curve = CurveBuilder.create().begin(at(outline.start));
        for (const s of outline.segments) {
            if (s.line)
                curve.lineTo(at(s.line));
            else
                curve.addBezier(at(s.c1), at(s.c2), at(s.end));
        }
        return curve.close().createCurve();
    };
    // A line's outlines, from pixels to the document.
    const lineCurves = (outlines) => outlines.map((points) => {
        const at = ([x, y]) => ({ x: box.x + x / pxPerUnitX, y: box.y + y / pxPerUnitY });
        const curve = CurveBuilder.create().begin(at(points[0]));
        for (let i = 1; i < points.length; ++i)
            curve.lineTo(at(points[i]));
        return curve.close().createCurve();
    });
    // The curves of one dot or line.
    const curves = lines ? lineCurves : settings.pattern == "Euclidean" ? (d) => [euclidean(d)] : (d) => [ellipse(d)];
    const command = CompoundCommandBuilder.create();
    // Clipping: an invisible copy of the object's outline goes in first, selected, and the dots go
    // inside it, which clips them to it. Dots on the edge are cut along the outline, as screentone
    // is cut along the drawn line, instead of poking out past it.
    const clip = settings.clip ? source.outline : null;
    const name = clip ? (lines ? "Halftone lines" : "Halftone dots") : "Rosette halftone";
    if (clip) {
        const def = PolyCurveNodeDefinition.create(clip.poly.clone(), none, none, noLine, none);
        def.userDescription = "Rosette halftone";
        const clipBuilder = AddChildNodesCommandBuilder.create();
        clipBuilder.addNode(def);
        command.addCommand(clipBuilder.createCommand(true));
        command.addCommand(DocumentCommand.createSetWindingMode(null, clip.winding));
    }
    const builder = AddChildNodesCommandBuilder.create();
    if (clip)
        builder.setInsertionMode(InsertionMode.Inside_AtBack);
    if (!settings.separate) {
        const poly = PolyCurve.create();
        for (const d of dots)
            for (const c of curves(d))
                poly.addCurve(c);
        const def = PolyCurveNodeDefinition.create(poly, ink, none, noLine, none);
        def.userDescription = name;
        builder.addNode(def);
        // Affinity fills a compound shape odd-even by default, which cuts a hole wherever two dots
        // overlap. Non-zero fills the overlaps, so dots that touch merge into solid ink, and
        // Euclidean cells that meet edge to edge fill as one, with no seam between them. A whole
        // ring's inner edge runs the other way round from its outer one, so it still cuts a hole.
        return command
            .addCommand(builder.createCommand(true))
            .addCommand(DocumentCommand.createSetWindingMode(null, WindingOrder.NonZero))
            .createCommand();
    }
    // Separate dots: add them selected, then group the selection and name the group.
    for (const d of dots) {
        const poly = PolyCurve.create();
        for (const c of curves(d))
            poly.addCurve(c);
        builder.addNode(PolyCurveNodeDefinition.create(poly, ink, none, noLine, none));
    }
    return command
        .addCommand(builder.createCommand(true))
        .addCommand(DocumentCommand.createGroupNodes(null))
        .addCommand(DocumentCommand.createSetDescription(null, name))
        .createCommand();
}

function main() {
    const { CompoundCommandBuilder, DocumentCommand } = require('/commands.js');
    const { Dialog, DialogResult } = require('/dialog.js');
    const { Document } = require('/document.js');
    const { Selection } = require('/selections.js');
    const { UnitType } = require('/units.js');

    const doc = Document.current;
    if (!doc) {
        alert("Rosette needs an open document.");
        return;
    }
    const nodes = doc.selection.nodes.toArray();
    if (nodes.length != 1) {
        alert("Select one object to halftone. To halftone several, group them first.");
        return;
    }
    const source = readPixels(nodes[0]);
    source.outline = readOutline(nodes[0]);
    source.clipped = source.outline ? clippedArt(source) : null;

    const dlg = Dialog.create(`Rosette Halftone v${VERSION}`);
    const col = dlg.addColumn();
    const screen = col.addGroup("Screen");
    const cell = screen.addUnitValueEditor("Cell size", UnitType.Pixel, doc.units, Math.max(2, source.box.width / 60), 1)
        .setNoMaxValue();
    const angle = screen.addUnitValueEditor("Angle", UnitType.Number, UnitType.Number, 45, -90, 90)
        .setPrecision(1);
    // Full width: four buttons are cramped beside the label column.
    const pattern = screen.addButtonSet("Pattern", PATTERNS, 0).setIsFullWidth(true);
    const tone = col.addGroup("Tone");
    const gamma = tone.addUnitValueEditor("Gamma", UnitType.Number, UnitType.Number, 1.5, 0.5, 4)
        .setPrecision(2).setShowPopupSlider(true);
    const minDot = tone.addUnitValueEditor("Minimum dot (%)", UnitType.Number, UnitType.Number, 0, 0, 100)
        .setPrecision(0).setShowPopupSlider(true);
    const canTouch = tone.addCheckBox("Dots can touch", false);
    const hybrid = tone.addCheckBox("Hybrid screening", false);
    const dropSize = tone.addUnitValueEditor("Drop-out size (%)", UnitType.Number, UnitType.Number, 25, 1, 100)
        .setPrecision(0).setShowPopupSlider(true);
    const output = col.addGroup("Output");
    const shape = output.addButtonSet("Dots as", ["One compound shape", "Separate dots"], 0);
    const clip = output.addCheckBox("Clip to object", source.outline != null);
    clip.isEnabled = source.outline != null;
    dlg.initialWidth = 380;

    // A check box that doesn't apply to the chosen pattern is unticked as well as grayed out, so it
    // doesn't look on, and gets its last setting back when it applies again. It is only set when
    // that changes, and `locked` is updated first, so if setting it sets off the update again, that
    // update changes nothing.
    const lockable = (box) => {
        let locked = false, saved = box.value;
        return (lock) => {
            if (lock != locked) {
                locked = lock;
                if (lock) {
                    saved = box.value;
                    box.value = false;
                }
                else
                    box.value = saved;
            }
            box.isEnabled = !lock;
        };
    };
    const lockTouch = lockable(canTouch), lockHybrid = lockable(hybrid);
    const update = (preview) => {
        const chosen = PATTERNS[pattern.selectedIndex];
        const lines = chosen == "Line" || chosen == "Circular";
        // Euclidean dots always touch: they meet as a checkerboard at 50%. Lines always can: at full
        // ink they are a whole cell wide. Hybrid screening drops dots, so lines have no use for it,
        // and rings have no angle.
        lockTouch(chosen != "Round");
        lockHybrid(lines);
        dropSize.isEnabled = !lines;
        angle.isEnabled = chosen != "Circular";
        const clipped = clip.value && source.outline != null;
        const cmd = dotsCommand(source, {
            cell: cell.value, angle: angle.value, gamma: gamma.value, minDot: minDot.value,
            canTouch: canTouch.value, dropOut: hybrid.value ? dropSize.value : 0,
            pattern: chosen, clip: clipped, separate: shape.selectedIndex == 1,
        });
        if (!cmd) {
            doc.clearPreviews();
            return false;
        }
        // Affinity outlines every curve of a selected object inside a clip, which buries the dots
        // under thousands of outlines, so the preview, and a clipped result, end with nothing
        // selected. Deselecting inside the same command keeps the result one undo step.
        if (preview || clipped)
            doc.executeCommand(CompoundCommandBuilder.create()
                .addCommand(cmd)
                .addCommand(DocumentCommand.createSetSelection(Selection.createEmpty(doc)))
                .createCommand(), preview);
        else
            doc.executeCommand(cmd);
        return true;
    };
    dlg.onControlValueChangedHandler = () => update(true);
    update(true);
    const result = dlg.runModal();
    doc.clearPreviews();
    if ((result?.value ?? result) == DialogResult.Ok.value && !update(false))
        alert("The object is all white or transparent, so there are no dots to draw.");
}

main();
