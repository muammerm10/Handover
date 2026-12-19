import { describe, expect, it } from "vitest";
import type { ChunkStatus, MatchResult } from "./match";
import { verdict } from "./verdict";

const result = (statuses: ChunkStatus[], unsealedBytes = 0): MatchResult => ({
  chunks: statuses.map((status, index) => ({ index, status, offset: null, length: null })),
  unsealedBytes,
  intact: statuses.every((s) => s === "ok") && unsealedBytes === 0,
});
const none = (n: number) => new Array<boolean>(n).fill(false);

describe("verdict", () => {
  it("kesintisiz", () => {
    expect(verdict(result(["ok", "ok", "ok"]), none(3))).toEqual({ tone: "ok", text: "Kesintisiz · 3/3 parça tuttu" });
  });
  it("kesilen saniyeyi söyler", () => {
    const v = verdict(result(["ok", "ok", "cut", "ok"]), none(4));
    expect(v.tone).toBe("bad");
    expect(v.text).toBe("3. saniyede 1 sn kesilmiş");
  });
  it("değiştirilen saniyeyi söyler", () => {
    expect(verdict(result(["ok", "modified", "ok"]), none(3)).text).toBe("2. saniye değiştirilmiş");
  });
  it("sondan kırpılmış", () => {
    expect(verdict(result(["ok", "ok", "modified", "modified"]), none(4)).text).toBe("3. saniyeden sonrası değiştirilmiş ya da eksik");
  });
  it("bambaşka dosya", () => {
    expect(verdict(result(["modified", "modified"]), none(2)).tone).toBe("bad");
  });
  it("eksik mühür: o saniye için ne 'kesilmiş' ne 'kesilmemiş' denir", () => {
    const v = verdict(result(["ok", "missing", "ok"]), none(3));
    expect(v.tone).toBe("none");
    expect(v.text).toBe("2/3 parça tuttu · 2. saniyenin mührü yok, o saniye doğrulanamıyor");
    expect(v.text).not.toContain("Kesilmemiş");
  });
  it("geç mühür sarı", () => {
    expect(verdict(result(["ok", "ok"]), [false, true]).tone).toBe("late");
  });
  it("mühürsüz ek kırmızı", () => {
    expect(verdict(result(["ok", "ok"], 50), none(2)).tone).toBe("bad");
  });
  it("mühür yok", () => {
    expect(verdict(result([]), []).tone).toBe("none");
  });
});
