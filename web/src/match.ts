// Parça eşleştirme: video dosyasını zincirdeki mühürlerle karşılaştırır.
// Saf fonksiyon; zincire bağlanmaz, sahte mühür listesiyle test edilebilir.

/** Zincirdeki bir mühür. Yuva boşsa (mühür hiç düşmemişse) listede null durur. */
export interface Seal {
  /** Parçanın sha256'sının ilk 20 baytı, "0x" + 40 hex. */
  chunkHash: string;
  /** Parçanın bayt boyu. */
  length: number;
  /** Mührün girdiği blok; kontrat yazar. */
  sealedBlock: number;
  /** Kameranın o an gördüğü son blok; yalnızca bilgi. */
  seenBlock: number;
}

export type ChunkStatus =
  | "ok" // parça tutuyor
  | "cut" // parça dosyadan çıkarılmış
  | "modified" // aynı yerde başka bayt var
  | "missing"; // mühür zincire hiç düşmemiş

export interface ChunkResult {
  index: number;
  status: ChunkStatus;
  /** Parçanın dosyadaki yeri; yalnızca "ok" ve "modified" için bilinir. */
  offset: number | null;
  length: number | null;
}

export interface MatchResult {
  chunks: ChunkResult[];
  /** Dosyanın sonunda hiçbir mühre karşılık gelmeyen bayt sayısı. */
  unsealedBytes: number;
  /** Hepsi "ok" ve fazlalık yoksa true. */
  intact: boolean;
}

/** sha256'nın ilk 20 baytı, "0x" + 40 hex. Kamera da aynısını mühürler. */
export async function hash20(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  let hex = "0x";
  for (let i = 0; i < 20; i++) hex += digest[i].toString(16).padStart(2, "0");
  return hex;
}

/**
 * Dosyanın parmak izi: ilk 1024 baytın (dosya kısaysa tamamının) hash20'si.
 * Kamera bunu oturumla birlikte zincire yazar; doğrulayıcı dosya adına bakmadan oturumu bulur.
 */
export const FINGERPRINT_BYTES = 1024;
export function fingerprint(file: Uint8Array): Promise<string> {
  return hash20(file.subarray(0, Math.min(FINGERPRINT_BYTES, file.length)));
}

/**
 * Kamera tarafı: parçalar geldikçe kaydın ilk FINGERPRINT_BYTES baytını biriktirir.
 * İlk parça çok kısa olabilir (mp4'te yalnızca başlık bölümü); parmak izi tek parçadan
 * alınırsa doğrulayıcının dosyadan hesapladığıyla tutmaz. `full` true olunca parmak izi alınır.
 */
export function collectHead(head: Uint8Array, chunk: Uint8Array): { head: Uint8Array; full: boolean } {
  const take = Math.min(FINGERPRINT_BYTES - head.length, chunk.length);
  if (take <= 0) return { head, full: true };
  const next = new Uint8Array(head.length + take);
  next.set(head);
  next.set(chunk.subarray(0, take), head.length);
  return { head: next, full: next.length >= FINGERPRINT_BYTES };
}

export async function matchChunks(file: Uint8Array, seals: (Seal | null)[]): Promise<MatchResult> {
  const n = seals.length;
  const chunks: ChunkResult[] = new Array(n);
  const cache = new Map<string, string>();

  /** Mühür i, dosyanın `at` konumunda duruyor mu? */
  async function fits(i: number, at: number): Promise<boolean> {
    const s = seals[i];
    if (!s || s.length <= 0 || at < 0 || at + s.length > file.length) return false;
    const key = `${at}:${s.length}`;
    let h = cache.get(key);
    if (h === undefined) {
      h = await hash20(file.subarray(at, at + s.length));
      cache.set(key, h);
    }
    return h === s.chunkHash.toLowerCase();
  }

  /** i'den sona kadar bütün yuvalar doluysa toplam boyları, değilse null. */
  function tailLength(i: number): number | null {
    let sum = 0;
    for (let k = i; k < n; k++) {
      const s = seals[k];
      if (!s) return null;
      sum += s.length;
    }
    return sum;
  }

  const set = (i: number, status: ChunkStatus, offset: number | null = null) => {
    chunks[i] = { index: i, status, offset, length: seals[i]?.length ?? null };
  };

  let cursor = 0;
  let i = 0;

  while (i < n) {
    const s = seals[i];

    // Boş yuva: boyu bilinmiyor. Sonraki dolu mührü önce imleçte, sonra dosyanın
    // sonundan geriye sayarak ara; arada kalan baytlar mühürsüzdür.
    if (!s) {
      let j = i;
      while (j < n && !seals[j]) set(j++, "missing");
      if (j < n && !(await fits(j, cursor))) {
        const tail = tailLength(j);
        const anchored = tail === null ? -1 : file.length - tail;
        if (anchored > cursor && (await fits(j, anchored))) cursor = anchored;
      }
      i = j;
      continue;
    }

    if (await fits(i, cursor)) {
      set(i, "ok", cursor);
      cursor += s.length;
      i++;
      continue;
    }

    // Kesilmiş mi? Sonraki mühürlerden biri tam bu noktada tutuyorsa aradakiler çıkarılmıştır.
    let resume = -1;
    for (let j = i + 1; j < n; j++) {
      if (await fits(j, cursor)) {
        resume = j;
        break;
      }
    }
    if (resume !== -1) {
      for (let k = i; k < resume; k++) set(k, seals[k] ? "cut" : "missing");
      i = resume;
      continue;
    }

    // Değiştirilmiş mi? Aynı boyda başka bayt varsa bir sonraki mühür yerinde durur.
    if (i + 1 < n && (await fits(i + 1, cursor + s.length))) {
      set(i, "modified", cursor);
      cursor += s.length;
      i++;
      continue;
    }

    // Hiçbiri tutmadı: kalan her şey değiştirilmiş sayılır.
    for (let k = i; k < n; k++) set(k, seals[k] ? "modified" : "missing");
    cursor = file.length;
    i = n;
  }

  const unsealedBytes = Math.max(0, file.length - cursor);
  const intact = n > 0 && unsealedBytes === 0 && chunks.every((c) => c.status === "ok");
  return { chunks, unsealedBytes, intact };
}

/**
 * Geç mühür: parça tutuyor ama mührü, kendisinden sonraki bir parçanın mühründen
 * daha geç bir bloğa girmiş (yeniden gönderilmiş). Doğrulayıcı bunu sarı gösterir.
 */
export function lateSeals(seals: (Seal | null)[]): boolean[] {
  const late = new Array<boolean>(seals.length).fill(false);
  let minAfter = Infinity;
  for (let i = seals.length - 1; i >= 0; i--) {
    const s = seals[i];
    if (!s) continue;
    if (s.sealedBlock > minAfter) late[i] = true;
    minAfter = Math.min(minAfter, s.sealedBlock);
  }
  return late;
}
