import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { formatPayload, parsePayload } from "./qrscan";

/** QR'ı piksel dizisine çizer (kod ekranının gösterdiği görüntünün küçük hali). */
function rasterize(text: string, scale = 4, margin = 4) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const size = (n + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.modules.get(y, x))
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const p = (((y + margin) * scale + dy) * size + (x + margin) * scale + dx) * 4;
            data[p] = data[p + 1] = data[p + 2] = 0;
          }
  return { data, size };
}

describe("kod ekranı ↔ doğrulayıcı", () => {
  const hash = "0x2DBD71a663072896aabbccddeeff00112233445566778899aabbccddeeff0011";

  it("kod ekranının ürettiği QR, doğrulayıcının okuduğu biçimde çözülür", () => {
    const payload = formatPayload(89454840n, hash);
    expect(payload).toBe("89454840:2dbd71a663072896");
    const { data, size } = rasterize(payload);
    const code = jsQR(data, size, size);
    expect(parsePayload(code!.data)).toEqual({ block: 89454840n, prefix: "2dbd71a663072896" });
  });

  it("başka QR'ları yok sayar", () => {
    expect(parsePayload("https://example.com")).toBeNull();
    expect(parsePayload("123:xyz")).toBeNull();
  });
});
