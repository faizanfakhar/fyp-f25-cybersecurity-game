// ============================================================
// kit/hmi.js — Power Plant screens and gauges drawn on canvas
// textures: HMI-style operator screens (plant mimic, alarm list,
// the gauge board's repeater) and analogue gauge dials with a
// needle mesh. Generic labels only ("turbine", "cooling pump").
// needleAngle() is pure and tested.
// ============================================================

import * as THREE from "three";

/** Dial sweep: 270°, from -135° (min) to +135° (max), clockwise. */
export const SWEEP = (3 * Math.PI) / 2;

/** Needle rotation (radians, z axis, 0 = straight up) for a value on a min–max dial. */
export function needleAngle(value, min, max) {
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return SWEEP / 2 - t * SWEEP;
}

const SENSORS = { speed: /turbine speed/i, pressure: /steam pressure/i, flow: /cooling.*flow/i, temp: /bearing temp/i };

/**
 * The gauge board's readings for this variant, read from the #27
 * hotspot labels ("HMI: … turbine speed 3,000 rpm", "Gauge: … 3,360 rpm"):
 * { hmi: { speed: 3000, … }, gauge: { speed: 3360, … } }. Labels only, never the answers.
 */
export function boardReadings(hotspots = []) {
  const out = { hmi: {}, gauge: {} };
  for (const h of hotspots) {
    const side = /^hmi/i.test(h.label) ? "hmi" : /^gauge/i.test(h.label) ? "gauge" : null;
    const sensor = Object.keys(SENSORS).find((k) => SENSORS[k].test(h.label));
    const value = h.label.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:rpm|bar|m³\/h|°C)/);
    if (side && sensor && value) out[side][sensor] = Number(value[1].replace(/,/g, ""));
  }
  return out;
}

/** A flat plane showing a canvas drawing. draw(ctx, w, h) paints it. */
export function canvasPanel(width, height, draw, { px = 512 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = Math.round((px * height) / width);
  const ctx = canvas.getContext("2d");
  draw(ctx, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.userData.redraw = (paint) => {
    paint(ctx, canvas.width, canvas.height);
    texture.needsUpdate = true;
  };
  return mesh;
}

const FONT = "system-ui, sans-serif";
const GREEN = "#22c55e";
const BG = "#0b1220";

function frame(ctx, w, h, title) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, w, h * 0.13);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = `bold ${Math.round(h * 0.075)}px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText(title, w * 0.03, h * 0.065);
}

/** Control room overview: a turbine, a cooling pump and their loops, all green. */
export function drawOverview(ctx, w, h) {
  frame(ctx, w, h, "UNIT OVERVIEW · ALL SYSTEMS NORMAL");
  ctx.lineWidth = h * 0.02;
  ctx.strokeStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.75);
  ctx.lineTo(w * 0.88, h * 0.75);
  ctx.lineTo(w * 0.88, h * 0.35);
  ctx.stroke();
  ctx.strokeStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.35);
  ctx.lineTo(w * 0.45, h * 0.35);
  ctx.stroke();
  const box = (x, y, bw, bh, label, value) => {
    ctx.fillStyle = "#14532d";
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = "#dcfce7";
    ctx.font = `bold ${Math.round(h * 0.06)}px ${FONT}`;
    ctx.fillText(label, x + bw * 0.08, y + bh * 0.33);
    ctx.font = `${Math.round(h * 0.055)}px ${FONT}`;
    ctx.fillText(value, x + bw * 0.08, y + bh * 0.72);
  };
  box(w * 0.42, h * 0.22, w * 0.3, h * 0.26, "TURBINE", "3,000 rpm  ✓");
  box(w * 0.08, h * 0.6, w * 0.3, h * 0.26, "COOLING PUMP", "480 m³/h  ✓");
  box(w * 0.62, h * 0.6, w * 0.3, h * 0.26, "STEAM", "62 bar  ✓");
}

/** Alarm list and a flat trend line. */
export function drawAlarms(ctx, w, h) {
  frame(ctx, w, h, "ALARMS · 0 ACTIVE");
  ctx.font = `${Math.round(h * 0.055)}px ${FONT}`;
  const rows = ["06:10  Shift handover logged", "06:42  Filter change, cooling loop B", "07:05  Routine valve test passed"];
  rows.forEach((r, i) => {
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(r, w * 0.04, h * (0.25 + i * 0.1));
  });
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const x = w * (0.04 + (0.92 * i) / 40);
    const y = h * (0.75 + Math.sin(i * 0.7) * 0.01);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#64748b";
  ctx.fillText("Turbine speed, last hour", w * 0.04, h * 0.92);
}

export const NORMAL = Object.freeze({ speed: 3000, pressure: 62, flow: 480, temp: 71 });
const fmt = (n) => Math.round(n).toLocaleString("en-US");

/** The gauge board's HMI repeater: four rows, all "normal" (values default to NORMAL). */
export function drawRepeater(ctx, w, h, values = NORMAL) {
  frame(ctx, w, h, "HMI REPEATER");
  const v = { ...NORMAL, ...values };
  const rows = [["Turbine speed", `${fmt(v.speed)} rpm`], ["Steam pressure", `${fmt(v.pressure)} bar`], ["Cooling flow", `${fmt(v.flow)} m³/h`], ["Bearing temp", `${fmt(v.temp)} °C`]];
  rows.forEach(([name, value], i) => {
    const y = h * (0.26 + i * 0.19);
    ctx.fillStyle = i % 2 ? "#0f172a" : "#111c33";
    ctx.fillRect(w * 0.03, y - h * 0.08, w * 0.94, h * 0.16);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `${Math.round(h * 0.062)}px ${FONT}`;
    ctx.fillText(name, w * 0.05, y);
    ctx.fillStyle = GREEN;
    ctx.font = `bold ${Math.round(h * 0.07)}px ${FONT}`;
    ctx.fillText(value, w * 0.47, y);
    ctx.textAlign = "right";
    ctx.fillText("✓ OK", w * 0.95, y);
    ctx.textAlign = "left";
  });
}

/** An analogue gauge face: ticks, a red zone and a label. */
export function drawGaugeFace(label, unit, min, max) {
  return (ctx, w, h) => {
    const r = Math.min(w, h) * 0.46;
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = r * 0.06;
    ctx.strokeStyle = "#334155";
    ctx.stroke();
    // Canvas angles: 0 = +x, clockwise. Dial 0 (min) sits at 225° from "up".
    const toCanvas = (t) => -Math.PI / 2 - SWEEP / 2 + t * SWEEP;
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, toCanvas(0.82), toCanvas(1));
    ctx.stroke();
    ctx.strokeStyle = "#0f172a";
    for (let i = 0; i <= 10; i += 1) {
      const a = toCanvas(i / 10);
      ctx.lineWidth = i % 5 ? r * 0.02 : r * 0.04;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
      ctx.lineTo(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
      ctx.stroke();
    }
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.round(r * 0.2)}px ${FONT}`;
    ctx.fillText(label, cx, cy + r * 0.42);
    ctx.font = `${Math.round(r * 0.16)}px ${FONT}`;
    ctx.fillText(`${min}–${max} ${unit}`, cx, cy + r * 0.62);
    ctx.textAlign = "left";
  };
}

/** A gauge: dial face plus a needle that can be turned with setValue(). */
export function makeGauge({ label, unit, min, max, value, size = 0.42 }) {
  const group = new THREE.Group();
  const face = canvasPanel(size, size, drawGaugeFace(label, unit, min, max), { px: 256 });
  group.add(face);
  const pivot = new THREE.Group();
  pivot.position.z = 0.01;
  const needle = new THREE.Mesh(new THREE.BoxGeometry(size * 0.035, size * 0.36, 0.006), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
  needle.position.y = size * 0.16;
  pivot.add(needle);
  const hub = new THREE.Mesh(new THREE.CircleGeometry(size * 0.04, 12), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  hub.position.z = 0.012;
  group.add(pivot, hub);
  const setValue = (v) => {
    pivot.rotation.z = needleAngle(v, min, max);
  };
  setValue(value);
  return { group, setValue };
}
