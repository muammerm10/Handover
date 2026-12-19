# Handover

Teslim anı kanıtı: bir videonun kesilmediğini ve o anda çekildiğini Monad üzerinde kanıtlar.

Monad Blitz Kayseri v2 · 19 Aralık 2026

## Ne yapıyor

- **screen**: her blokta değişen bir QR kod gösterir (blok numarası + blok hash'inin başı).
- **camera**: videoyu 1 saniyelik parçalarla kaydeder, her parçanın özetini zincire mühürler.
- **verify**: video dosyasını zincirdeki mühürlerle karşılaştırır; kesilen ya da değiştirilen yeri gösterir.
- **SealRegistry**: mühürleri saklayan kontrat (Monad testnet, chain 10143).

Arka uç sunucusu yok. Üç sayfa statik bir sitedir ve doğrudan RPC ile konuşur.

## Durum

Yapım aşamasında. Kontrat adresi, ölçülen sayılar ve bilinen sınırlar buraya eklenecek.

## Klasörler

```
contracts/   Foundry projesi (SealRegistry)
web/         Vite sitesi (screen, camera, verify)
```
