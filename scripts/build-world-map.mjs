// One-off generator for Pulse's world map (public/maps/world-110m.json). You don't need to run it:
// the result is already in the project. It's kept so the map can be rebuilt the same way.
//
// Reads Natural Earth 110m countries (world-atlas 2.0.2, public domain data), projects them with
// Equal Earth (d3-geo), drops Antarctica, and writes compact SVG paths plus a marker point inside
// each country. The app itself needs none of these packages.
//
// To rebuild, in an empty folder outside the project:
//   npm install --ignore-scripts world-atlas@2.0.2 d3-geo@3.1.1 topojson-client@3.1.0 polylabel@2.0.1
//   node /path/to/Pulse/scripts/build-world-map.mjs ./node_modules /path/to/Pulse/public/maps/world-110m.json
// If the size or position changes, copy the printed "projection" numbers into src/lib/geo/locate.ts.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [depsDir, outPath] = process.argv.slice(2);
const load = (rel) => import(pathToFileURL(join(depsDir, rel)).href);

const d3 = await load("d3-geo/src/index.js");
const topojson = await load("topojson-client/src/index.js");
const polylabel = (await load("polylabel/polylabel.js")).default;

const topo = JSON.parse(readFileSync(join(depsDir, "world-atlas/countries-110m.json"), "utf8"));
const all = topojson.feature(topo, topo.objects.countries).features;

const SKIP = new Set(["010", "260"]); // Antarctica, French Southern and Antarctic Lands
const NO_ID = { Kosovo: "XK", "N. Cyprus": "NCY", Somaliland: "SOL" };
const features = all
  .filter((f) => !SKIP.has(f.id))
  .map((f) => ({ ...f, id: f.id ?? NO_ID[f.properties.name] }));
const fc = { type: "FeatureCollection", features };

const W = 1000;
const PAD = 6;
const projection = d3.geoEqualEarth();
projection.fitWidth(W - PAD * 2, fc);
let [[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds(fc);
const [tx, ty] = projection.translate();
projection.translate([tx + PAD - x0, ty + PAD - y0]);
[[x0, y0], [x1, y1]] = d3.geoPath(projection).bounds(fc);
const H = Math.ceil(y1 + PAD);

const path = d3.geoPath(projection).digits(1);

/** Absolute "M1.2,3.4L5.6,7.8Z" -> relative "m1.2 3.4l4.4 4.4z", rounded to 1 decimal. Much smaller. */
function compact(d) {
  const out = [];
  let cx = 0;
  let cy = 0;
  const r = (n) => {
    const v = Math.round(n * 10) / 10;
    return (Object.is(v, -0) ? 0 : v).toString().replace(/^(-?)0\./, "$1.");
  };
  const pair = (dx, dy) => {
    const a = r(dx);
    const b = r(dy);
    return `${a}${b.startsWith("-") ? "" : " "}${b}`;
  };
  for (const seg of d.match(/[MLZ][^MLZ]*/g) ?? []) {
    const cmd = seg[0];
    if (cmd === "Z") {
      out.push("z");
      continue;
    }
    const nums = seg.slice(1).split(",").map(Number);
    const [x, y] = nums;
    // Round the running position the same way so errors don't build up along a coastline.
    const nx = Math.round(x * 10) / 10;
    const ny = Math.round(y * 10) / 10;
    if (cmd === "M") out.push(`m${pair(nx - cx, ny - cy)}`);
    else {
      const p = pair(nx - cx, ny - cy);
      if (p === "0 0") continue;
      out.push(`l${p}`);
    }
    cx = nx;
    cy = ny;
  }
  // Collapse runs of "l": "l1 2l3 4" -> "l1 2 3 4" (implicit repeats are valid SVG).
  return out
    .join("")
    .replace(/l([^mlz]+)(?=l)/g, "l$1 ")
    .replace(/ l/g, " ")
    .replace(/ -/g, "-");
}

/** A point well inside the country's largest piece (in map pixels), for its marker. */
function anchor(f) {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let best = null;
  let bestArea = -1;
  for (const poly of polys) {
    const a = d3.geoArea({ type: "Polygon", coordinates: poly });
    if (a > bestArea) {
      bestArea = a;
      best = poly;
    }
  }
  const rings = best.map((ring) => ring.map((p) => projection(p)));
  const p = polylabel(rings, 0.5);
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}

const countries = features.map((f) => ({ id: f.id, n: f.properties.name, d: compact(path(f)), c: anchor(f) }));
const grid = compact(d3.geoPath(projection).digits(1)(d3.geoGraticule().step([30, 30]).extent([[-180, -60], [180, 85]])()));

const out = {
  source: "Natural Earth 1:110m countries (public domain), via world-atlas 2.0.2. Equal Earth projection, Antarctica removed.",
  w: W,
  h: H,
  projection: { k: +projection.scale().toFixed(4), tx: +projection.translate()[0].toFixed(4), ty: +projection.translate()[1].toFixed(4) },
  grid,
  countries,
};
writeFileSync(outPath, JSON.stringify(out));

// Self-check numbers for the hand-written projection in the app.
const probes = [[0, 0], [-74, 40.7], [139.7, 35.7], [-58.4, -34.6], [37.6, 55.8], [151.2, -33.9], [-150, 61]];
console.log(JSON.stringify({ w: W, h: H, projection: out.projection, probes: probes.map((p) => [p, projection(p).map((v) => +v.toFixed(3))]) }));
console.log("bytes", JSON.stringify(out).length, "countries", countries.length);
