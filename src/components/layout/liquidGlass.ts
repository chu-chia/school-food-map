/**
 * 邊緣折射的位移圖：中間是中性灰（不位移），越靠近圓角邊框，背景越往內側彎，像透鏡的邊緣。
 * R 是 x 位移、G 是 y 位移，交給 SVG feDisplacementMap 使用。
 */
export function buildEdgeMap(w: number, h: number, radius: number, bezel: number): string {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const hw = w / 2, hh = h / 2, r = Math.min(radius, hw, hh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw, py = y + 0.5 - hh;
      const qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
      let nx = 0, ny = 0, d: number;
      if (qx > 0 && qy > 0) {
        // 圓角
        const len = Math.hypot(qx, qy) || 1;
        nx = (Math.sign(px) * qx) / len;
        ny = (Math.sign(py) * qy) / len;
        d = r - len;
      } else if (qx >= qy) {
        // 左右邊
        nx = Math.sign(px);
        d = hw - Math.abs(px);
      } else {
        // 上下邊
        ny = Math.sign(py);
        d = hh - Math.abs(py);
      }
      let m = 0;
      if (d < bezel) {
        const t = Math.min(1, Math.max(0, 1 - d / bezel));
        m = 1 - Math.sqrt(1 - t * t);
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 - nx * m * 127;
      img.data[i + 1] = 128 - ny * m * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}
