import { describe, expect, it } from "vitest";
import { hash20, lateSeals, matchChunks, type Seal } from "./match";

/** Tekrarlanabilir sahte parçalar: her biri farklı boyda ve içerikte. */
function makeChunks(count: number): Uint8Array[] {
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  return Array.from({ length: count }, (_, i) => {
    const bytes = new Uint8Array(500 + ((i * 137) % 300));
    for (let k = 0; k < bytes.length; k++) bytes[k] = next() & 0xff;
    return bytes;
  });
}

async function sealAll(chunks: Uint8Array[]): Promise<Seal[]> {
  return Promise.all(
    chunks.map(async (c, i) => ({
      chunkHash: await hash20(c),
      length: c.length,
      sealedBlock: 1000 + i * 3,
      seenBlock: 999 + i * 3,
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

const statuses = (r: { chunks: { status: string }[] }) => r.chunks.map((c) => c.status).join(",");

describe("matchChunks", () => {
  it("dokunulmamış video: hepsi yeşil", async () => {
    const chunks = makeChunks(8);
    const r = await matchChunks(join(chunks), await sealAll(chunks));
    expect(r.intact).toBe(true);
    expect(r.unsealedBytes).toBe(0);
    expect(r.chunks.every((c) => c.status === "ok")).toBe(true);
    expect(r.chunks[1].offset).toBe(chunks[0].length);
  });

  it("ortadan bir parça çıkarılınca yalnızca o nokta kırmızı", async () => {
    const chunks = makeChunks(8);
    const seals = await sealAll(chunks);
    const file = join(chunks.filter((_, i) => i !== 3));
    const r = await matchChunks(file, seals);
    expect(statuses(r)).toBe("ok,ok,ok,cut,ok,ok,ok,ok");
    expect(r.intact).toBe(false);
    expect(r.unsealedBytes).toBe(0);
  });

  it("art arda iki parça çıkarılınca ikisi kırmızı", async () => {
    const chunks = makeChunks(8);
    const file = join(chunks.filter((_, i) => i !== 2 && i !== 3));
    const r = await matchChunks(file, await sealAll(chunks));
    expect(statuses(r)).toBe("ok,ok,cut,cut,ok,ok,ok,ok");
  });

  it("ilk parça çıkarılınca yalnızca ilk kırmızı", async () => {
    const chunks = makeChunks(5);
    const r = await matchChunks(join(chunks.slice(1)), await sealAll(chunks));
    expect(statuses(r)).toBe("cut,ok,ok,ok,ok");
  });

  it("aynı boyda bayt değiştirilince yalnızca o parça 'değiştirilmiş'", async () => {
    const chunks = makeChunks(6);
    const seals = await sealAll(chunks);
    const tampered = chunks.map((c) => c.slice());
    tampered[2][10] ^= 0xff;
    const r = await matchChunks(join(tampered), seals);
    expect(statuses(r)).toBe("ok,ok,modified,ok,ok,ok");
  });

  it("sondan kırpılınca son parçalar kırmızı", async () => {
    const chunks = makeChunks(5);
    const r = await matchChunks(join(chunks.slice(0, 3)), await sealAll(chunks));
    expect(statuses(r)).toBe("ok,ok,ok,modified,modified");
    expect(r.intact).toBe(false);
  });

  it("yeniden kodlanmış (bambaşka) dosya: hepsi kırmızı", async () => {
    const chunks = makeChunks(4);
    const other = join(makeChunks(4)).map((b) => b ^ 0x5a);
    const r = await matchChunks(other, await sealAll(chunks));
    expect(statuses(r)).toBe("modified,modified,modified,modified");
  });

  it("mühür zincire düşmemişse o yuva gri, gerisi yeşil", async () => {
    const chunks = makeChunks(6);
    const seals: (Seal | null)[] = await sealAll(chunks);
    seals[2] = null;
    const r = await matchChunks(join(chunks), seals);
    expect(statuses(r)).toBe("ok,ok,missing,ok,ok,ok");
    expect(r.intact).toBe(false);
    expect(r.unsealedBytes).toBe(0);
  });

  it("sona eklenen mühürsüz bayt bildirilir", async () => {
    const chunks = makeChunks(3);
    const file = join([...chunks, new Uint8Array(77)]);
    const r = await matchChunks(file, await sealAll(chunks));
    expect(statuses(r)).toBe("ok,ok,ok");
    expect(r.unsealedBytes).toBe(77);
    expect(r.intact).toBe(false);
  });

  it("hiç mühür yoksa kesintisiz sayılmaz", async () => {
    const r = await matchChunks(new Uint8Array(10), []);
    expect(r.intact).toBe(false);
    expect(r.unsealedBytes).toBe(10);
  });
});

describe("lateSeals", () => {
  it("sonraki mühürden daha geç bloğa giren mühür geçtir", async () => {
    const seals = await sealAll(makeChunks(5));
    seals[1].sealedBlock = 5000; // yeniden gönderilmiş
    expect(lateSeals(seals)).toEqual([false, true, false, false, false]);
  });
});
