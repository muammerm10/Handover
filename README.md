<h1 align="center">Handover</h1>

<p align="center"><strong>"The video is staged." Not any more.</strong></p>
<p align="center">A camera that seals every second of a handover video on Monad while it is being recorded,<br/>so anyone can check that it <strong>was not cut</strong> and <strong>was shot live</strong>.</p>

<p align="center">
  <a href="https://handover-psi-henna.vercel.app">Try it</a> ·
  <a href="https://handover-psi-henna.vercel.app/verify.html">Verify a video</a> ·
  <a href="https://handover-psi-henna.vercel.app/screen.html">Code screen</a> ·
  <a href="https://repo.sourcify.dev/10143/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD">Verified contract</a> ·
  <a href="https://handover-psi-henna.vercel.app/?lang=en">English UI</a>
</p>

<p align="center">Built at <strong>Monad Blitz Kayseri v2</strong> · 19 December 2026</p>

<p align="center">
  <a href="docs/handover-pitch.mp4"><img src="docs/handover-pitch.jpg" alt="Handover pitch video (71 seconds, Turkish with captions)" width="720" /></a><br/>
  <a href="docs/handover-pitch.mp4"><strong>▶ Watch the 71-second pitch video</strong></a> (Turkish voice-over with captions)
</p>

| | |
|---|---|
| **Live app** | https://handover-psi-henna.vercel.app |
| **Network** | Monad testnet, chain ID 10143 |
| **Contract** | [`SealRegistry` 0xc84C195b…9921CD](https://testnet.monadvision.com/address/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD) · source verified on Sourcify (**exact match**) |
| **On chain so far** | 13 recordings, 157 seals (counted from `Sealed` events, 19 December) |
| **Backend** | None. Three static pages talk to the RPC directly. |

---

## Contents

1. [In 30 seconds](#in-30-seconds)
2. [For the judges: evidence per criterion](#for-the-judges-evidence-per-criterion)
3. [The problem](#the-problem)
4. [How it works](#how-it-works)
5. [Why on-chain, why Monad](#why-on-chain-why-monad)
6. [Measured on testnet](#measured-on-testnet)
7. [Try it in two minutes](#try-it-in-two-minutes)
8. [What is real and what is simplified](#what-is-real-and-what-is-simplified)
9. [Architecture](#architecture)
10. [Contract](#contract)
11. [Tests](#tests)
12. [Known limits](#known-limits)
13. [After the hackathon](#after-the-hackathon)
14. [Built at the event](#built-at-the-event)
15. [Running it](#running-it) · [Layout](#layout) · [Team](#team)

---

## In 30 seconds

- **Problem:** The parcel arrives and there is a cucumber in the box. You filmed the unboxing, but the seller says the video is staged. An ordinary video cannot prove *when* it was shot or that nothing was cut out of it.
- **Solution:** A second phone shows a QR code that changes with every Monad block. The camera films the box *and* that code, and seals the hash of every one-second chunk on chain while it records.
- **Result:** Anyone can drop the file into the verifier and see, second by second, what was cut, what was altered and whether it was shot live.

| | Ordinary video | Handover |
|---|---|---|
| "It was shot earlier" | Cannot be disproved | The frame shows a block hash that did not exist before that block |
| "Something was cut out" | Cannot be disproved | The missing second turns **red**; every other second stays green |
| "The file was edited" | Cannot be disproved | The altered second turns **red** |
| Who keeps the clock | The person filming | Nobody: the chain |

---

## For the judges: evidence per criterion

| Criterion | Where to see it |
|---|---|
| **Built at the event** | First commit 19 December 10:50; contract deployed at 11:48 ([deploy tx](https://testnet.monadvision.com/tx/0xa70382ff49b6d947f5d5679dd6a46613b8e7e1b09ab1bc15ac0dbec130c62c74)). What was prepared beforehand is disclosed in [Built at the event](#built-at-the-event). |
| **Deployed on Monad** | [`SealRegistry`](https://testnet.monadvision.com/address/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD) on testnet, source verified on [Sourcify](https://repo.sourcify.dev/10143/0xc84C195b4a09F6bBEdDb42Bc833C6F268c9921CD) with an exact creation and runtime match. 13 real recordings and 157 seals on chain. |
| **Honest pitch** | The headline ("not cut, shot live") is exactly what the verifier checks: bytes against seals, frames against block hashes. What it does **not** prove is listed in [Known limits](#known-limits); what is simplified is in [What is real](#what-is-real-and-what-is-simplified). |
| **Execution** | Code screen, camera and verifier work end to end on real phones. 36 web tests (including QA attack scenarios) and 11 Foundry tests. |
| **On-chain necessity · Monad fit** | The chain is the clock nobody owns: the block hash is the unpredictable "today's newspaper" in the frame, and the block a seal lands in is the deadline. With 0.3 s blocks the code changes about three times a second; on a 12 s chain one code stays in frame long enough to pause, swap the item and resume. [Details](#why-on-chain-why-monad). |
| **Problem & promise** | Parcel recipients, car and flat renters, second-hand buyers: people who already film handovers. Roadmap in [After the hackathon](#after-the-hackathon). |
| **Originality** | Kidnappers hold up today's newspaper because it cannot be printed in advance. Handover prints that newspaper on every block, checks it frame by frame, and pairs it with per-second seals so a cut shows up at the exact second. |

---

## The problem

Every handover argument ends with the same sentence: *prove it.*

| Who | Moment | The argument |
|---|---|---|
| Parcel recipient | Opening the box | "There was a cucumber in the box." / "The video is staged." |
| Car renter | Pick-up and return | "That scratch happened on your watch." |
| Tenant | Key handover | "This is not how I left the flat; no deposit." |
| Second-hand buyer | Receiving the item | "The footage you sent is old." |

These people already film. The other side simply says the video was shot later or edited, and nobody can show otherwise. Handover turns that video into evidence the other side cannot dismiss. Nothing to install: the camera and the verifier open in a browser, and verification needs only the video file.

---

## How it works

| Part | Device | Job |
|---|---|---|
| [`screen`](web/screen.html) | A phone on the scene | Shows a new QR on every block: the block number and the first 8 bytes of the block hash |
| [`camera`](web/camera.html) | The recording phone | Records in one-second chunks and seals the sha256 of each chunk on chain while recording |
| [`verify`](web/verify.html) | Any browser | Finds the session from the file's content, matches the video against the seals and reads the code screen from the frames |
| [`SealRegistry`](contracts/src/SealRegistry.sol) | Monad testnet | Stores the seals; the block number of each seal is written by the contract, not the client |

Every second is squeezed between two bounds:

- **Lower bound (the code in the frame):** the block hash visible in the frame cannot be known before that block exists, so the frame cannot have been shot earlier.
- **Upper bound (the seal):** the chunk's hash was on chain in block N, so these bytes existed by then at the latest.

The gap between the two is a few blocks. There is no time to stage anything.

### What the verifier shows

| Colour | Meaning for that second |
|---|---|
| 🟩 Green | The chunk matches **and** the code screen is visible, its hash matches the chain and the seal is close to it: recorded live |
| 🟨 Yellow | The chunk matches but the second is unproven: no code screen in frame, a slightly stale code (more than 40 blocks) or a late seal |
| 🟥 Red | The chunk was cut or altered; the code in the frame does not match the chain; or the code is very old (more than 600 blocks): the footage was shot earlier |
| ⬜ Grey | The seal never reached the chain: that second cannot be judged either way |

### How the other party checks it

The recorder taps **Share**: the video file and a verification link go out together. The other party opens the link, sees the on-chain summary of the recording and drops the file they received. The comparison runs in their own browser against the chain. A video from a different recording, or one with its beginning removed, is reported as such.

---

## Why on-chain, why Monad

**Why a chain at all.** The recipient, the seller and the marketplace are all parties to the dispute. A timestamp service run by any of them is one more thing to argue about. A public chain is a clock none of them owns, and its block hashes cannot be predicted by anyone.

**Why Monad.** The code on the code screen stays the same for one block, and one seal per second only stays "per second" if blocks are shorter than a second.

| | 12-second chain | Monad testnet (measured) |
|---|---|---|
| How long one code stays in frame | 12 s: enough to pause, swap the item, resume under the same code | **0.302 s**: every frame is tied to its own block |
| Codes per second on the code screen | 0.08 | **≈ 3.3** |
| One seal per second | 12 seals share a block; order within a block is the only clock | Each seal lands **1–3 blocks** after the block the camera saw |
| Seal-to-code gap the verifier accepts as live | Not meaningful | 40 blocks ≈ 12 s |

A fast rollup could reach similar block times; the difference is that a single sequencer would then own the clock.

---

## Measured on testnet

| | Value |
|---|---|
| Block time (5,000 blocks, timestamps) | 0.302 s |
| Block rate seen by the code screen (WebSocket, 8 s) | ≈ 3.1 blocks/s |
| Seal inclusion (5 real recordings, 73 seals) | 1–3 blocks after the block the camera saw (≈ 0.3–0.9 s) |
| First seal, `eth_estimateGas` | 84,406 gas |
| Later seals, `eth_estimateGas` | 67,147 gas |
| Cost of a 9-second recording (end-to-end test) | 0.092 MON |
| Recordings and seals on chain (19 December) | 13 recordings, 157 seals |

On Monad the fee is charged on the gas limit, not on gas used. The camera therefore estimates the limit on chain when recording starts, adds 10%, and re-estimates once the session exists (later seals are cheaper).

---

## Try it in two minutes

1. Open the **[code screen](https://handover-psi-henna.vercel.app/screen.html)** on one phone (or a laptop) and put it next to the item.
2. Open the **[camera](https://handover-psi-henna.vercel.app/camera.html)** on a second phone. Fund the seal wallet once from your own wallet (one approval), then record with the code screen in frame. The counter shows seals landing on chain.
3. Stop, tap **Download** (or **Share**), and drop the file into the **[verifier](https://handover-psi-henna.vercel.app/verify.html)**: every second turns green.
4. Tap **Cut copy** on the camera to get the same video with one second removed, and verify it: exactly that second turns red.

No phone at hand? The label on the [landing page](https://handover-psi-henna.vercel.app) plays a recording by itself; click any second to cut it. The verdict is computed by the same `matchChunks` + `verdict` code the real verifier runs.

---

## What is real and what is simplified

| Component | Status |
|---|---|
| `SealRegistry` (seals, session ownership, file fingerprint) | **Real**, deployed and source-verified on testnet |
| Code screen (block subscription, QR per block) | **Real**, reads live blocks |
| Camera (one-second chunks, sha256, one transaction per second) | **Real**, sends real transactions from a browser key |
| Verifier (byte matching, QR reading, block-hash check) | **Real**, runs in the browser against the chain |
| Seal wallet | A throwaway key in the browser, funded once from the user's wallet so sealing does not prompt every second |
| Landing-page label | **Simulated**: no chain, no phone; runs the verifier's own matching code on generated chunks |
| Two-party confirmation, deposit release | **Not built**: roadmap |

---

## Architecture

```mermaid
flowchart LR
  subgraph A[Phone A · code screen]
    S[screen<br/>new QR every block]
  end
  subgraph B[Phone B · camera]
    C[camera<br/>1 s chunk + seal]
  end
  subgraph L[Any browser]
    V[verify<br/>green / yellow / red timeline]
  end
  RPC[(Monad testnet RPC<br/>chain 10143)]
  K[[SealRegistry]]

  S -- block subscription --> RPC
  C -- one seal per second --> RPC
  RPC --> K
  V -- read seals, ask block hashes --> RPC
  B -. films the code screen .-> A
```

```mermaid
sequenceDiagram
  participant A as Code screen
  participant M as Monad
  participant C as Camera
  participant V as Verifier

  loop every block (~0.3 s)
    M-->>A: new block (number, hash)
    A->>A: QR = "number:first 8 bytes of hash"
  end
  C->>C: session = random 32 bytes
  C->>M: tag(session, fingerprint of the file's first 1 KB)
  loop every second
    C->>C: chunk i ready → sha256, length
    C->>M: seal(session, i, hash, length, seenBlock)
    M->>M: contract records block.number
  end
  V->>M: sessionOf(fingerprint) → session
  V->>M: getSeals(session)
  V->>V: match file bytes to seals (realigning after a cut)
  V->>M: getBlock(number from each QR)
  V->>V: QR hash = chain hash? seal close to code? → colour per second
```

Design choices:

- **The contract writes the block number, not the client.** A client-supplied number cannot be trusted; the block a transaction lands in cannot be changed by anyone.
- **No ordering rule, no stale-block rejection.** The camera sends a seal every second without waiting. A strict order would let one dropped seal reject every later one, and each rejection still costs the full gas limit on Monad.
- **Realigning matcher.** If one chunk is removed, only that second turns red; the rest of the file still matches.
- **Logic separate from the UI.** `camera-controller.ts` and `verify-controller.ts` hold the logic; React only renders state.

---

## Contract

[`contracts/src/SealRegistry.sol`](contracts/src/SealRegistry.sol) · Solidity 0.8.28 · EVM `prague` · optimizer 200 runs

| Function | What it does |
|---|---|
| `seal(sessionId, index, chunkHash, length, seenBlock)` | Writes one seal into its slot. The first transaction of a session sets its owner; later ones must come from the owner. A slot can be written only once. |
| `tag(sessionId, fingerprint)` | Links a fingerprint of the file's first 1 KB to the session, so the verifier finds the session from the file itself. |
| `getSeals(sessionId)` | Every slot from 0 to the highest index; an empty slot means a missing seal. |
| `sessionOf(fingerprint)` · `ownerOf(sessionId)` | Lookups. |

One seal is one storage slot: `bytes20 chunkHash · uint32 length · uint32 sealedBlock · uint32 seenBlock`. Up to 3,600 seals (one hour) per session. Events: `Sealed`, `Tagged`.

---

## Tests

```bash
cd web && npm test               # 36 tests
cd contracts && forge test       # 11 tests
```

| Suite | Covers |
|---|---|
| `match.test.ts`, `qa.test.ts` | Intact file; one, two and first-chunk cuts; trimmed end; appended and inserted bytes; altered chunk; re-encoded file; missing seals (never reported as "not cut"); fingerprint |
| `verdict.test.ts` | The one-line verdict for every case |
| `qrscan.test.ts` | QR payload format |
| `SealRegistry.t.sol` | First seal opens the session, contract writes the block number, strangers cannot seal or tag, write-once slots, skipped index sealed later, index limit, events, fingerprint lookup and uniqueness, gas |

---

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

---

## After the hackathon

- **Phone app.** A browser cannot record in the background; real use needs an app.
- **Two-sided handover.** Both parties confirm with their own wallets when the recording ends; optionally a deposit or payment is released by that confirmation.
- **Pick-up vs return.** A side-by-side view of the pick-up and return videos of the same car or flat.
- **Integrations.** Couriers and marketplaces: the courier shows the code screen at delivery, the recipient films, and the verification link is attached to the dispute.
- **Developer package.** `SealRegistry` is already public and verified; the camera controller can be packaged so other apps can embed it.

---

## Built at the event

| 19 December | |
|---|---|
| 10:50 | First commit |
| 11:48 | `SealRegistry` deployed to testnet |
| Afternoon | Camera, verifier, code screen, QA rounds, wallet funding, interface |

**Prepared before the event (disclosure):**

- **Design.** The idea, the flow and the pitch plan were written in a design document before the event. A clickable, non-functional UI mock-up and the pitch deck were also prepared beforehand.
- **Intro animation.** The first 19 seconds of the pitch video (the parcel story) reuse a short cartoon made before the event; the rest of the video was recorded from the live site during the event.
- **Measurements.** Block time and the gas of a simple write were measured on Monad testnet before the event, read-only.
- **Code.** All code in this repository was written at the event. The contract was deployed during the event.
- **Tools.** AI coding agents (Claude) were used for development and testing.

---

## Interface

React, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com) and [Motion](https://motion.dev). The visual identity comes from the product: a shipping label (thick frame, hard shadow), hazard-tape yellow and a seal stamp. Turkish and English (`?lang=en`), light and dark themes. The QR on the code screen deliberately has no animation on it.

## Running it

```bash
cd web
npm install
npm run dev      # https://localhost:5173 (a phone camera only opens over HTTPS)
npm test

cd ../contracts
forge test --gas-report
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
  src/components/            playground, timeline, shell, shadcn/ui components
  src/qa.test.ts             QA scenarios
```

## Team

Muammer Ünlü ([@muammerm10](https://github.com/muammerm10)) and Ayberk Çataloluk ([@0xAyb3rK](https://github.com/0xAyb3rK)).
