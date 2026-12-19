# Handover

Proof of handover: proves on Monad that a video **was not cut** and **was recorded live**.

Built at Monad Blitz Kayseri v2 · 19 December 2026

- **Live:** https://handover-psi-henna.vercel.app ([English](https://handover-psi-henna.vercel.app/?lang=en))
- **Contract (Monad testnet, chain 10143):** [`0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD`](https://testnet.monadexplorer.com/address/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD)

## The problem

The parcel arrives and there is a cucumber in the box. You filmed the unboxing, but the seller says the video is staged. An ordinary video cannot prove when it was shot or whether anything was cut out of it.

## Who it is for

Any moment where something changes hands and a "prove it" argument follows:

| Who | Moment | The argument |
|---|---|---|
| Parcel recipient | Opening the box | "There was a cucumber in the box." / "The video is staged." |
| Car renter | Pick-up and return | "That scratch happened on your watch." |
| Tenant | Key handover | "This is not how I left the flat; no deposit." |
| Second-hand buyer | Receiving the item | "The footage you sent is old." |

These people already film. Handover turns that video into evidence the other side cannot dismiss as "shot later" or "edited". Nothing to install: the camera and the verifier open in a browser, and verification needs only the video file.

## How it works

Three pages and one contract. There is no backend; the pages talk to the RPC directly.

| Part | Device | Job |
|---|---|---|
| [`screen`](web/screen.html) | A phone on the scene | Shows a new QR on every block: the block number and the first 8 bytes of the block hash |
| [`camera`](web/camera.html) | The recording phone | Records in one-second chunks and seals the sha256 of each chunk on chain while recording |
| [`verify`](web/verify.html) | Any browser | Finds the session from the file's content (the file name does not matter), matches the video against the seals and shows which second was cut or altered |
| [`SealRegistry`](contracts/src/SealRegistry.sol) | Monad testnet | Stores the seals; the block number of each seal is written by the contract, not the client |

Every second is squeezed between two bounds:

- **Upper bound:** the chunk's hash was on chain in block N, so these bytes existed by then at the latest.
- **Lower bound:** the block hash visible in the frame cannot be known before that block exists, so the frame cannot have been shot earlier.

The gap between the two is a few blocks. There is no time to stage anything.

### How the other party checks it

The recorder taps **Share**: the video file and a verification link go out together. The other party opens the link, sees the on-chain summary of the recording and drops the file they received. The comparison runs in their own browser against the chain. A video from a different recording, or one with its beginning removed, is reported as such.

## Why Monad

The code on the code screen stays the same for one block. On a 12-second chain the same code stays in frame for 12 seconds: enough to pause the recording, swap what is in the box and resume under the same code. On Monad the code changes about three times a second, so every frame is tied to its own block. One seal per second only stays "per second" on a chain with sub-second blocks.

## Measured numbers

| | Value |
|---|---|
| Block rate (WebSocket subscription, 8 s) | ≈ 3.1 blocks/s |
| Block time (5,000 blocks, timestamps) | 0.302 s |
| Seal inclusion (5 real recordings, 73 seals) | 1–3 blocks after the block the camera saw (≈ 0.3–0.9 s) |
| First seal, `eth_estimateGas` (testnet) | 84,406 gas |
| Later seals, `eth_estimateGas` (testnet) | 67,147 gas |
| Same, `forge test --gas-report` (local EVM, before `tag` was added) | 71,732 / 54,441 gas |
| Cost of a 9-second recording (end-to-end test) | 0.092 MON |

On Monad the fee is charged on the gas limit, not on gas used. The camera therefore estimates the limit on chain when recording starts, adds 10%, and re-estimates once the session exists (later seals are cheaper).

## Colours

| Colour | Meaning for that second |
|---|---|
| Green | The chunk matches **and** the code screen is visible, its hash matches the chain and the seal is close to it: recorded live |
| Yellow | The chunk matches but the second is unproven: no code screen in frame, a slightly stale code (more than 40 blocks) or a late seal |
| Red | The chunk was cut or altered; the code in the frame does not match the chain; or the code is very old (more than 600 blocks): the footage was shot earlier |
| Grey | The seal never reached the chain: that second cannot be judged either way |

## Known limits

- It does not prove the picture is **real**; it proves the video was not cut and when it was shot.
- It does not protect against fake footage generated in real time.
- Apps such as WhatsApp re-encode video; the video must be sent **as a file**.
- The seal wallet is a throwaway key generated in the browser and kept only on that device. A connected wallet (MetaMask etc.) is used only to fund it, so that sealing does not prompt every second.
- A second whose seal never reached the chain cannot be judged; the verifier does not call it "not cut".
- The owner of a session is whoever sends the first transaction with that session id. Someone watching pending transactions could front-run the id and make the camera's seals revert (the recording is blocked; no false proof can be produced).
- If the network drops for long during a recording, the seals for those seconds are lost; the camera shows a red warning.
- There is no counter-signature from the other party yet: a recording is sealed by one device.
- The code screen shows the newest (proposed) block. If that block does not become canonical, the hash in that frame will not match the chain. A single such second among verified ones is treated as unread rather than fake.
- Frames are mapped to seconds by assuming one-second chunks. In a cut file the code-screen check can land one second off; the cut itself is detected from the bytes and is exact.

## After the hackathon

- **Phone app.** A browser cannot record in the background; real use needs an app.
- **Two-sided handover.** Both parties confirm with their own wallets when the recording ends; optionally a deposit or payment is released by that confirmation.
- **Pick-up vs return.** A side-by-side view of the pick-up and return videos of the same car or flat.
- **Integrations.** Couriers and marketplaces: the courier shows the code screen at delivery, the recipient films, and the verification link is attached to the dispute.
- **Developer package.** `SealRegistry` and the camera controller packaged so other apps can embed them.

## Prior work (disclosure)

- **Design.** The idea, the flow and the pitch plan were written in a design document before the event. A clickable, non-functional UI mock-up and the pitch deck were also prepared beforehand.
- **Intro animation.** The first 19 seconds of the pitch video (the parcel story) reuse a short cartoon made before the event; the rest of the video was recorded from the live site during the event.
- **Measurements.** Block time and the gas of a simple write were measured on Monad testnet before the event, read-only.
- **Code.** All code in this repository was written at the event; the first commit is at 10:50 on 19 December. The contract was deployed during the event.
- **Tools.** AI coding agents (Claude) were used for development and testing.

## Interface

React, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com) and [Motion](https://motion.dev). The visual identity comes from the product: a shipping label (thick frame, hard shadow), hazard-tape yellow and a seal stamp. Turkish and English (`?lang=en`), light and dark themes. Sealing and verification logic is separate from the UI (`camera-controller.ts`, `verify-controller.ts`); React only renders state. The QR on the code screen deliberately has no animation on it.

The proof-of-handover label on the landing page needs no phone and no MON: it plays by itself, and clicking a second cuts it. The verdict is computed in the browser by the same `matchChunks` + `verdict` code the real verifier runs.

## Running it

```bash
cd web
npm install
npm run dev      # https://localhost:5173 (a phone camera only opens over HTTPS)
npm test         # 36 tests: matching, verdicts, fingerprint, QR format, QA scenarios

cd ../contracts
forge test --gas-report   # 11 tests
```

## Layout

```
contracts/   Foundry project: SealRegistry, tests, deploy script
web/         Vite site: index, screen, camera, verify
  src/match.ts               chunk matching and file fingerprint (pure functions)
  src/verdict.ts             the one-line verdict
  src/qrscan.ts              reading the QR from video frames
  src/chain.ts               viem clients, contract address, ABI
  src/camera-controller.ts   recording, sealing, chain tracking
  src/verify-controller.ts   session lookup, matching, code-screen check
  src/funding.ts             connecting a wallet and funding the seal wallet
  src/pages/                 React pages
  src/components/            timeline, shell, shadcn/ui components
  src/qa.test.ts             QA scenarios
```

## Team

Muammer Ünlü ([@muammerm10](https://github.com/muammerm10)) and Ayberk Çataloluk ([@0xAyb3rK](https://github.com/0xAyb3rK)).
