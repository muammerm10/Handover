# Handover

Teslim anı kanıtı: bir videonun kesilmediğini ve o anda çekildiğini Monad üzerinde kanıtlar.

Monad Blitz Kayseri v2 · 19 Aralık 2026

- **Canlı:** https://handover-psi-henna.vercel.app
- **Kontrat (Monad testnet, chain 10143):** [`0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD`](https://testnet.monadexplorer.com/address/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD)

## Sorun

Kargodan tuğla çıktı. Kutuyu açarken video çektiniz, ama satıcı "video kurgu" diyor. Sıradan bir video ne zaman çekildiğini de, kesilip kesilmediğini de kanıtlayamaz.

## Nasıl çalışıyor

Üç sayfa ve bir kontrat. Arka uç sunucusu yok; sayfalar doğrudan RPC ile konuşur.

| Parça | Cihaz | Görevi |
|---|---|---|
| [`screen`](web/screen.html) | Sahnedeki telefon | Her blokta yeni bir QR gösterir: blok numarası + blok hash'inin ilk 8 baytı |
| [`camera`](web/camera.html) | Çeken telefon | Videoyu 1 saniyelik parçalarla kaydeder, her parçanın sha256 özetini zincire mühürler |
| [`verify`](web/verify.html) | Herhangi bir tarayıcı | Oturumu dosyanın içeriğinden bulur (dosya adı önemsiz), videoyu mühürlerle karşılaştırır; kesilen ya da değiştirilen saniyeyi gösterir |
| [`SealRegistry`](contracts/src/SealRegistry.sol) | Monad testnet | Mühürleri saklar; mührün girdiği blok numarasını kontrat yazar |

Bir çekim iki sınırla sıkıştırılır:

- **Üst sınır:** parçanın özeti şu blokta zincirdeydi, yani bu baytlar en geç o anda vardı.
- **Alt sınır:** karede görünen QR'daki blok hash'i önceden tahmin edilemez, yani kare o bloktan önce çekilmiş olamaz.

İkisinin arası birkaç blok. Kurgu için vakit yok.

## Neden Monad

Kod ekranı her blokta değişir; ölçtüğümüzde saniyede yaklaşık 3 blok geliyordu. 12 saniyelik bir zincirde aynı kod 12 saniye ekranda kalır: o sürede kayıt durdurulup sahne değiştirilebilir. Ayrıca saniyede bir mühür, ancak saniyenin altında blok süresi olan bir zincirde "saniyelik" kalır.

## Ölçülen sayılar

| | Değer |
|---|---|
| Blok hızı (WebSocket aboneliği, 8 sn) | ≈ 3,1 blok/sn |
| İlk mühür, `eth_estimateGas` (testnet) | 84.406 gas |
| Sonraki mühür, `eth_estimateGas` (testnet) | 67.147 gas |
| Aynı ölçüm, `forge test --gas-report` (yerel EVM) | 71.732 / 54.441 gas |
| Deploy | ≈ 426.000 gas |

Monad'da ücret kullanılan gas'tan değil gas limitinden kesilir. Kamera bu yüzden limiti çekim başında zincirden ölçer ve %20 pay bırakır.

## Renkler

| Renk | Anlamı |
|---|---|
| Yeşil | Parça tutuyor **ve** o saniyede kod ekranı görünüyor, koddaki hash zincirle tutuyor: o anda çekildi |
| Sarı | Parça tutuyor ama o saniye kanıtsız: karede kod ekranı yok, kod biraz eski (40 bloktan fazla) ya da mühür geç girmiş |
| Kırmızı | Parça kesilmiş, değiştirilmiş; karedeki kod zincirdeki blokla tutmuyor; ya da kod çok eski (600 bloktan fazla): görüntü önceden çekilmiş |
| Gri | Mühür zincire hiç düşmemiş: o saniye doğrulanamaz (kesilmiş de olabilir, duruyor da olabilir) |

## Bilinen sınırlar

- Görüntünün **gerçek** olduğunu kanıtlamaz; kesilmediğini ve ne zaman çekildiğini kanıtlar.
- Gerçek zamanlı üretilen sahte görüntüye karşı korumaz.
- WhatsApp gibi uygulamalar videoyu yeniden kodlar; doğrulama için video **dosya olarak** gönderilmelidir.
- Mühür cüzdanı tarayıcıda üretilen geçici bir anahtardır ve yalnızca o cihazda durur.
- Mührü zincire düşmeyen saniye için hüküm verilemez; doğrulayıcı o saniyeye "kesilmemiş" demez.
- Oturumun sahibi, o oturum numarasıyla ilk işlemi gönderen adrestir. Bekleyen işlemleri gören biri oturum numarasını önden kullanırsa kameranın mühürleri reddedilir (çekim engellenir, sahte kanıt üretilemez).
- Çekim ortasında ağ uzun süre koparsa o saniyelerin mührü düşer; kamera bunu kırmızı bir uyarıyla bildirir.

## Arayüz

React, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com) ve [Motion](https://motion.dev). Görsel kimlik üründen gelir: kargo etiketi (kalın çerçeve, sert gölge), uyarı bandı sarısı ve mühür damgası. Türkçe ve İngilizce (`?lang=en`), açık ve koyu tema.

Ana sayfadaki **demo** telefon ve MON gerektirmez: örnek bir kaydın saniyelerini kesebilir, değiştirebilir ya da kod ekranını gizleyebilirsiniz; hüküm gerçek doğrulayıcıdaki aynı `matchChunks` + `verdict` koduyla tarayıcıda hesaplanır. Mühürleme ve doğrulama mantığı arayüzden ayrıdır (`camera-controller.ts`, `verify-controller.ts`); React yalnızca durumu çizer. Kod ekranındaki QR'ın üzerinde bilerek hiçbir animasyon yoktur.

## Çalıştırma

```bash
cd web
npm install
npm run dev      # https://localhost:5173 (telefonda kamera yalnızca HTTPS'te açılır)
npm test         # 36 test: eşleştirme, hüküm, parmak izi, QR biçimi, QA senaryoları

cd ../contracts
forge test --gas-report
```

## Klasörler

```
contracts/   Foundry projesi: SealRegistry, 11 test, deploy betiği
web/         Vite sitesi: index, screen, camera, verify
  src/match.ts               parça eşleştirme ve dosya parmak izi (saf fonksiyonlar)
  src/verdict.ts             tek cümlelik hüküm
  src/qrscan.ts              videodan QR okuma
  src/chain.ts               viem istemcisi, kontrat adresi, ABI
  src/camera-controller.ts   kayıt, mühürleme, zincir takibi
  src/verify-controller.ts   oturum bulma, eşleştirme, kod ekranı denetimi
  src/pages/                 React sayfaları
  src/components/            zaman çizgisi, kabuk, shadcn/ui bileşenleri
  src/qa.test.ts             QA senaryoları
```
