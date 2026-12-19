// QA: eşleştirme + hüküm uçtan uca senaryoları.
// İki test başlangıçta `it.fails` ile açık hataları belgeliyordu (#1 ve parmak izi uyuşmazlığı);
// hatalar düzeltilince `.fails` kaldırıldı.
import { describe, expect, it } from "vitest";
import { collectHead, fingerprint, FINGERPRINT_BYTES, hash20, lateSeals, matchChunks, type Seal } from "./match";
import { verdict } from "./verdict";

function makeChunks(count: number, seed = 777): Uint8Array[] {
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  return Array.from({ length: count }, (_, i) => {
    const bytes = new Uint8Array(900 + ((i * 211) % 400));
    for (let k = 0; k < bytes.length; k++) bytes[k] = next() & 0xff;
    return bytes;
  });
}

async function sealAll(chunks: Uint8Array[]): Promise<Seal[]> {
  return Promise.all(
    chunks.map(async (c, i) => ({
      chunkHash: await hash20(c),
      length: c.length,
      sealedBlock: 5000 + i * 3,
      seenBlock: 4999 + i * 3,
    })),
  );
}

function join(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function judge(file: Uint8Array, seals: (Seal | null)[]) {
  const result = await matchChunks(file, seals);
  return { result, v: verdict(result, lateSeals(seals)) };
}

describe("QA: hüküm senaryoları", () => {
  it("sağlam dosya → yeşil Kesintisiz", async () => {
    const c = makeChunks(6);
    const { v } = await judge(join(c), await sealAll(c));
    expect(v.tone).toBe("ok");
    expect(v.text).toContain("Kesintisiz");
  });

  it("ortadan 1 parça kesilmiş → kırmızı, doğru saniye", async () => {
    const c = makeChunks(6);
    const { v } = await judge(join(c.filter((_, i) => i !== 3)), await sealAll(c));
    expect(v.tone).toBe("bad");
    expect(v.text).toContain("4. saniyede 1 sn kesilmiş");
  });

  it("ilk parça (dosya başlığı) kesilmiş → kırmızı", async () => {
    const c = makeChunks(6);
    const { v } = await judge(join(c.slice(1)), await sealAll(c));
    expect(v.tone).toBe("bad");
    expect(v.text).toContain("1. saniyede");
  });

  it("birbirinden uzak iki parça kesilmiş → kırmızı, 2 sn", async () => {
    const c = makeChunks(8);
    const { result, v } = await judge(join(c.filter((_, i) => i !== 2 && i !== 5)), await sealAll(c));
    expect(v.tone).toBe("bad");
    expect(result.chunks.filter((x) => x.status === "cut").map((x) => x.index)).toEqual([2, 5]);
  });

  it("sonu kırpılmış → kırmızı", async () => {
    const c = makeChunks(6);
    const { v } = await judge(join(c.slice(0, 4)), await sealAll(c));
    expect(v.tone).toBe("bad");
  });

  it("sona mühürsüz bayt eklenmiş → kırmızı", async () => {
    const c = makeChunks(5);
    const { v } = await judge(join([...c, new Uint8Array(500).fill(7)]), await sealAll(c));
    expect(v.tone).toBe("bad");
    expect(v.text).toContain("mühürsüz ek");
  });

  it("ortaya yabancı bayt sokulmuş → kırmızı", async () => {
    const c = makeChunks(6);
    const file = join([...c.slice(0, 3), new Uint8Array(700).fill(9), ...c.slice(3)]);
    const { v } = await judge(file, await sealAll(c));
    expect(v.tone).toBe("bad");
  });

  it("aynı boyda tek parça değiştirilmiş → kırmızı, doğru saniye", async () => {
    const c = makeChunks(6);
    const forged = c.map((x, i) => (i === 2 ? x.map((b) => b ^ 1) : x));
    const { v } = await judge(join(forged), await sealAll(c));
    expect(v.tone).toBe("bad");
    expect(v.text).toContain("3. saniye değiştirilmiş");
  });

  it("tamamen başka dosya (yeniden kodlanmış) → kırmızı", async () => {
    const { v } = await judge(join(makeChunks(6, 1)), await sealAll(makeChunks(6, 2)));
    expect(v.tone).toBe("bad");
    expect(v.text).toContain("mühürlenen video değil");
  });

  it("mührü eksik saniye, dosya sağlam → yeşil OLMAMALI", async () => {
    const c = makeChunks(6);
    const seals = (await sealAll(c)).map((s, i) => (i === 2 ? null : s));
    const { v } = await judge(join(c), seals);
    expect(v.tone).not.toBe("ok");
  });

  // Issue #1: mührü eksik saniye dosyadan kesilince de hüküm "Kesilmemiş".
  it("#1 — mührü eksik saniye KESİLMİŞSE hüküm 'Kesilmemiş' demiyor olmalı", async () => {
    const c = makeChunks(6);
    const seals = (await sealAll(c)).map((s, i) => (i === 2 ? null : s));
    const cut = await judge(join(c.filter((_, i) => i !== 2)), seals);
    const intact = await judge(join(c), seals);
    expect(cut.v.text).not.toContain("Kesilmemiş");
    // En azından kesik ve sağlam dosya ayırt edilebilmeli ya da ikisi de "doğrulanamıyor" demeli.
    expect(cut.v.text === intact.v.text && intact.v.text.includes("Kesilmemiş")).toBe(false);
  });
});

describe("QA: dosya parmak izi (kamera ↔ doğrulayıcı)", () => {
  // Kamera parmak izini YALNIZCA ilk parçadan alır: fingerprint(chunk0).
  // Doğrulayıcı BÜTÜN dosyanın ilk 1024 baytından alır: fingerprint(file).
  it("ilk parça ≥ 1024 bayt → iki taraf aynı parmak izini bulur", async () => {
    const c = makeChunks(4).map((x, i) => (i === 0 ? new Uint8Array(1500).fill(3) : x));
    expect(await fingerprint(c[0])).toBe(await fingerprint(join(c)));
  });

  // İlk parça 1024 bayttan kısaysa (ör. yalnızca mp4 init segmenti; Chrome'da ölçülen 1200 bayt,
  // Safari'de daha kısa olabilir) tek parçadan alınan parmak izi dosyadakiyle tutmaz. Kamera bu
  // yüzden ilk 1024 bayt birikene kadar parçaları toplar (collectHead).
  it("ilk parça < 1024 bayt → tek parçanın parmak izi tutmaz, biriktirilen tutar", async () => {
    const c = makeChunks(4).map((x, i) => (i === 0 ? new Uint8Array(FINGERPRINT_BYTES - 300).fill(3) : x));
    expect(await fingerprint(c[0])).not.toBe(await fingerprint(join(c)));

    let head: Uint8Array = new Uint8Array(0);
    let usedChunks = 0;
    for (const chunk of c) {
      const collected = collectHead(head, chunk);
      head = collected.head;
      usedChunks++;
      if (collected.full) break;
    }
    expect(usedChunks).toBe(2);
    expect(head.length).toBe(FINGERPRINT_BYTES);
    expect(await fingerprint(head)).toBe(await fingerprint(join(c)));
  });

  it("kayıt 1024 bayttan kısaysa parmak izi dosyanın tamamıdır", async () => {
    const c = [new Uint8Array(300).fill(5), new Uint8Array(200).fill(6)];
    let head: Uint8Array = new Uint8Array(0);
    for (const chunk of c) head = collectHead(head, chunk).head;
    expect(await fingerprint(head)).toBe(await fingerprint(join(c)));
  });
});
