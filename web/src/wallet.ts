import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";

const KEY = "handover.sealKey";

/**
 * Mühür cüzdanı: tarayıcıda üretilen geçici bir anahtar. Kaynak kodda anahtar yoktur;
 * anahtar yalnızca bu cihazın localStorage'ında durur ve dışarıdan MON ile fonlanır.
 * Böylece her mühürde onay penceresi açılmaz.
 */
export function sealAccount() {
  let key = localStorage.getItem(KEY) as Hex | null;
  if (!key || !/^0x[0-9a-f]{64}$/.test(key)) {
    key = generatePrivateKey();
    localStorage.setItem(KEY, key);
  }
  return privateKeyToAccount(key);
}
