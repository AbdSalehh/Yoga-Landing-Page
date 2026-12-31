/*!
 * Liquid glass, ported to plain DOM from the Glass component of Glisse 1.0.2.
 * https://github.com/0kzh/glisse
 *
 * MIT License. Copyright (c) 2026 Kelvin Zhang
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

interface Shape {
  width: number;
  height: number;
  radius: number;
}

type Pixel = [red: number, green: number, blue: number, alpha: number];

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

// The bending band is this share of the shorter side, up to a maximum in px,
// and shows content from up to BEND times its width further in.
const BAND_SHARE = 0.3;
const BAND_MAX = 36;
const BEND = 2;
// How far the refracted colours split: red bends furthest, blue least.
const DISPERSION = [1.06, 1, 0.94];

const RIM_WIDTH = 1.22;
const RIM_SHINE = 0.75;
const EDGE_WIDTH = 0.5;
const EDGE_ALPHA = 0.1;

const RESIZE_DELAY = 120;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Only Chromium applies SVG filters to the live backdrop. */
const refractsBackdrop = () => /Chrom(?:e|ium)\//.test(navigator.userAgent);

/** Distance inside a rounded rectangle's edge, and that edge's outward normal. */
function edgeAt(x: number, y: number, shape: Shape, radius = shape.radius) {
  const cornerX = Math.abs(x) - shape.width / 2 + radius;
  const cornerY = Math.abs(y) - shape.height / 2 + radius;
  if (cornerX > 0 && cornerY > 0) {
    const length = Math.hypot(cornerX, cornerY);
    return {
      depth: radius - length,
      normalX: (Math.sign(x) * cornerX) / length,
      normalY: (Math.sign(y) * cornerY) / length,
    };
  }
  return cornerX > cornerY
    ? { depth: radius - cornerX, normalX: Math.sign(x), normalY: 0 }
    : { depth: radius - cornerY, normalX: 0, normalY: Math.sign(y) };
}

/** Snell's law through a squircle bezel, `t` being the way in from its rim. */
function refractionAt(t: number) {
  const position = Math.max(0.004, t);
  const surface = (1 - (1 - position) ** 4) ** 0.25;
  const incident = Math.atan((1 - position) ** 3 / surface ** 3);
  const refracted = Math.asin(Math.sin(incident) / 1.5);
  return Math.tan(incident - refracted) * (0.6 + surface);
}

const STRONGEST_REFRACTION = Math.max(
  ...Array.from({ length: 256 }, (_, index) => refractionAt(index / 255)),
);

/**
 * Draws one image per pixel that `pixelsAt` returns. Nothing changes along a
 * straight side or deeper in than `margin`, so only the corners are worked out
 * and the rest is copied from the middle row and column.
 */
function drawMaps(
  shape: Shape,
  density: number,
  margin: number,
  count: number,
  pixelsAt: (x: number, y: number) => (Pixel | null)[],
) {
  const canvas = document.createElement("canvas");
  const columns = (canvas.width = Math.max(
    1,
    Math.round(shape.width * density),
  ));
  const rows = (canvas.height = Math.max(
    1,
    Math.round(shape.height * density),
  ));
  // Kept off the GPU, as reading each image back from it is slow.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return Array.from({ length: count }, () => "");

  const images = Array.from({ length: count }, () =>
    context.createImageData(columns, rows),
  );
  const words = images.map((image) => new Uint32Array(image.data.buffer));
  const corner = Math.ceil(margin * density) + 1;
  const middleColumn = columns >> 1;
  const middleRow = rows >> 1;
  const isMiddle = (index: number, middle: number, length: number) =>
    index !== middle && index >= corner && index < length - corner;

  const drawRow = (row: number) => {
    const y = ((row + 0.5) / rows - 0.5) * shape.height;
    for (let column = 0; column < columns; column++) {
      if (isMiddle(column, middleColumn, columns)) continue;
      const x = ((column + 0.5) / columns - 0.5) * shape.width;
      pixelsAt(x, y).forEach((pixel, index) => {
        if (pixel) images[index].data.set(pixel, (row * columns + column) * 4);
      });
    }
    if (columns > 2 * corner)
      for (const image of words)
        image.fill(
          image[row * columns + middleColumn],
          row * columns + corner,
          (row + 1) * columns - corner,
        );
  };

  drawRow(middleRow);
  for (let row = 0; row < rows; row++) {
    if (row === middleRow) continue;
    if (isMiddle(row, middleRow, rows))
      for (const image of words)
        image.copyWithin(
          row * columns,
          middleRow * columns,
          (middleRow + 1) * columns,
        );
    else drawRow(row);
  }

  return images.map((image) => {
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  });
}

/** The light on the rim, from the top left and reflected at the bottom right. */
function drawRim(shape: Shape) {
  const density = Math.min(devicePixelRatio || 1, 3);
  const half = 0.5 / density;
  const margin = Math.max(shape.radius, 2 * RIM_WIDTH + half);
  const [rim] = drawMaps(shape, density, margin, 1, (x, y) => {
    const { depth, normalX, normalY } = edgeAt(x, y, shape);
    if (depth < -half || depth > 2 * RIM_WIDTH) return [null];
    const facing = Math.abs(normalX + normalY);
    const along =
      Math.max(0, depth) / (RIM_WIDTH * Math.sqrt(Math.max(1, facing)));
    const cover = clamp((depth + half) * density, 0, 1);
    const lined = clamp(
      (Math.min(EDGE_WIDTH, depth + half) - Math.max(0, depth - half)) *
        density,
      0,
      1,
    );
    const light =
      along < 1
        ? RIM_SHINE * Math.min(1, facing) ** 1.5 * (1 - along ** 1.5) * cover
        : 0;
    const alpha = light + EDGE_ALPHA * lined * (1 - light);
    if (alpha <= 0) return [null];
    const grey = (255 * light) / alpha;
    return [[grey, grey, grey, 255 * alpha]];
  });
  return rim;
}

function svgElement(
  name: string,
  attributes: Record<string, string | number>,
  ...children: SVGElement[]
) {
  const element = document.createElementNS(SVG_NAMESPACE, name);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

/**
 * A filter that bends the backdrop at the glass's rim. Each direction has a
 * grey map of its own, as wide-gamut displays convert coloured maps and would
 * bend them askew.
 */
function buildFilter(id: string, shape: Shape) {
  const { width, height } = shape;
  const band = Math.min(BAND_SHARE * Math.min(width, height), BAND_MAX);
  const round = clamp(
    Math.max(shape.radius, band),
    0,
    Math.min(width, height) / 2,
  );
  const pullAt = (x: number, y: number) => {
    const { depth } = edgeAt(x, y, shape);
    if (depth <= 0 || depth >= band) return null;
    const { normalX, normalY } = edgeAt(x, y, shape, round);
    const amount = refractionAt(depth / band) / STRONGEST_REFRACTION;
    return {
      x: normalX * amount,
      y: normalY * amount,
      cover: Math.min(1, amount * 20, depth),
    };
  };
  const grey = (value: number, alpha = 255): Pixel => [
    value,
    value,
    value,
    alpha,
  ];
  const [acrossMap, downMap, bandMap] = drawMaps(
    shape,
    Math.min(devicePixelRatio || 1, 2),
    Math.max(shape.radius, round),
    3,
    (x, y) => {
      const pull = pullAt(x, y);
      return [
        grey(Math.round((0.5 - 0.5 * (pull?.x ?? 0)) * 255)),
        grey(Math.round((0.5 - 0.5 * (pull?.y ?? 0)) * 255)),
        pull && grey(255, 255 * pull.cover),
      ];
    },
  );
  const image = (href: string, result: string) =>
    svgElement("feImage", {
      href,
      x: 0,
      y: 0,
      width,
      height,
      preserveAspectRatio: "none",
      result,
    });
  // An alpha of one half is no pull, for the direction a pass leaves alone.
  const halveAlpha = (input: string, result: string) =>
    svgElement(
      "feComponentTransfer",
      { in: input, result },
      svgElement("feFuncA", { type: "linear", slope: 0, intercept: 0.5 }),
    );

  const filter = svgElement(
    "filter",
    {
      id,
      x: 0,
      y: 0,
      width,
      height,
      filterUnits: "userSpaceOnUse",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB",
    },
    image(acrossMap, "across-map"),
    image(downMap, "down-map"),
    image(bandMap, "band"),
    halveAlpha("across-map", "across"),
    halveAlpha("down-map", "down"),
  );

  DISPERSION.forEach((share, channel) => {
    const scale = 2 * BEND * band * share;
    const row = (index: number) =>
      [0, 1, 2, 3, 4].map((at) => (index === channel && at === index ? 1 : 0));
    filter.append(
      svgElement("feDisplacementMap", {
        in: "SourceGraphic",
        in2: "across",
        scale,
        xChannelSelector: "R",
        yChannelSelector: "A",
        result: `across-${channel}`,
      }),
      svgElement("feDisplacementMap", {
        in: `across-${channel}`,
        in2: "down",
        scale,
        xChannelSelector: "A",
        yChannelSelector: "R",
        result: `ray-${channel}`,
      }),
      svgElement("feColorMatrix", {
        in: `ray-${channel}`,
        type: "matrix",
        values: [...row(0), ...row(1), ...row(2), 0, 0, 0, 1, 0].join(" "),
        result: `colour-${channel}`,
      }),
    );
  });

  filter.append(
    svgElement("feBlend", {
      in: "colour-0",
      in2: "colour-1",
      mode: "screen",
      result: "red-green",
    }),
    svgElement("feBlend", {
      in: "red-green",
      in2: "colour-2",
      mode: "screen",
      result: "bent",
    }),
    svgElement("feComposite", {
      in: "bent",
      in2: "band",
      operator: "in",
      result: "inside",
    }),
    svgElement("feComposite", {
      in: "SourceGraphic",
      in2: "band",
      operator: "out",
      result: "outside",
    }),
    svgElement("feComposite", {
      in: "inside",
      in2: "outside",
      operator: "arithmetic",
      k2: 1,
      k3: 1,
    }),
  );
  return filter;
}

let createdCount = 0;

/**
 * Turns a `.liquid-glass` element into glass that bends and lights what's
 * behind it, redrawn whenever it changes size. Browsers other than Chromium
 * keep the frost and the lit rim, without the bend. Returns a cleanup function.
 */
export function createLiquidGlass(element: HTMLElement): () => void {
  const name = `liquid-glass-${createdCount++}`;
  const definitions = svgElement("svg", {
    width: 0,
    height: 0,
    "aria-hidden": "true",
    style: "position:absolute;pointer-events:none",
  });
  document.body.append(definitions);

  let version = 0;
  let drawnSize = "";
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;

  const draw = () => {
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (!width || !height) return;
    drawnSize = `${width}x${height}`;

    const cornerRadius =
      parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
    const shape = {
      width,
      height,
      radius: clamp(cornerRadius, 0, Math.min(width, height) / 2),
    };
    element.style.setProperty("--glass-rim", `url("${drawRim(shape)}")`);

    if (refractsBackdrop()) {
      const id = `${name}-${++version}`;
      definitions.replaceChildren(buildFilter(id, shape));
      element.style.setProperty("--glass-bend", `url("#${id}")`);
    }
  };

  const observer = new ResizeObserver(() => {
    const size = `${element.offsetWidth}x${element.offsetHeight}`;
    if (size === drawnSize) return;
    clearTimeout(resizeTimer);
    if (!drawnSize) {
      // A task of its own, so several glasses don't hold up the page together.
      resizeTimer = setTimeout(draw);
      return;
    }
    // A filter only covers the size it was drawn for, so the glass just
    // frosts until its size settles.
    element.style.removeProperty("--glass-bend");
    element.style.removeProperty("--glass-rim");
    resizeTimer = setTimeout(draw, RESIZE_DELAY);
  });
  observer.observe(element);

  return () => {
    clearTimeout(resizeTimer);
    observer.disconnect();
    definitions.remove();
    element.style.removeProperty("--glass-bend");
    element.style.removeProperty("--glass-rim");
  };
}
