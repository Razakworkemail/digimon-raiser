# Digimon Digital World — Multi-Terminal 3D Universe & 2D V-Pet Raiser

Live links (GitHub Pages):
- **3D Multi-Terminal Digital World (First-Person POV):** https://razakworkemail.github.io/digimon-raiser/world/
  - Direct terminal URLs: `?t=hub`, `?t=kingdom`, `?t=iliad`, `?t=shambala`, `?t=darkarea`
- **2D V-Pet Raiser:** https://razakworkemail.github.io/digimon-raiser/

---

## Terminals & Host Computers

All 5 terminals share the same `github.io` origin and `localStorage` save (`digimon-world-save-v1`), so your partner, bond, memories, Data Load, and Chronicle travel with you through glowing Data-Packet Terminal Gates (or the top terminal switcher):

1. **Kernel Nexus (`?t=hub`)** — Central network data-space with server monoliths, rising code-stream particles, wireframe grid, **Lore Archive & Chronicle Kiosk**, **Mirei Mikagura** (Threshold Theater) with her partners **Angewomon** & **LadyDevimon**, and **Supreme Host: King Drasil_7D6** (Yggdrasil System).
2. **Royal Kingdom (`?t=kingdom`)** — Medieval training terrain, castle, villages, and Dragon Peaks (1.5× danger). **Host: Yggdrasil** at the castle keep, guarded by the **Royal Knights** (**Gallantmon**, **Alphamon**, **Magnamon**).
3. **Digital World: Iliad (`?t=iliad`)** — Sunlit marble-and-gold data acropolis. **Host: Homeros** (Host Computer of Iliad, guardian of the Olympos XII).
4. **Digital World: Shambala (`?t=shambala`)** — Misty jade cyber-peaks, digital torii, and pagoda server towers. **Host: Kunlun** (Host Computer of Shambala, commander of the Tentei Hachibushu).
5. **Dark Area & Primary Village (`?t=darkarea`)** — High-danger corrupted Virus/Nightmare sector (1.55× danger, 1.65× Data Load) paired with **Primary Village (Village of Beginnings)**, where scattered Digicore data reconfigures into a reborn Digi-Egg carrying a memory echo of its past life.

---

## 348 Free V-Pet Digimon & Evolution Trees

- **348 unique official Digimon** parsed from [humulos.com](https://humulos.com/digimon/) V-Pet guides across **4 versions**:
  - Digital Monster 1997 (V1–V5)
  - Digital Monster Ver.20th (V1–V5 + Special Eggs)
  - Digimon Pendulum Ver.20th (Nature Spirits, Deep Savers, Nightmare Soldiers, Wind Guardians, Metal Empire, Virus Busters)
  - Digital Monster X (X-Antibody & Royal Knights X)
- **Lazy-loaded transparent PNG sprites** (`sprites-png/`) keep `world/index.html` lightweight (~1.06 MB) and mobile-friendly.
- **Branching evolutions & DNA Digivolution:** includes humulos evolution links + stage-up branching, random selection when multiple forms qualify, **3D evolution data-burst cutscenes**, **Digi-Egg rebirth** at Primary Village, and **8 DNA Digivolution resonance pairs** (Omnimon, Omnimon Alter-S, Mastemon, Examon, Chaosmon, Omegamon, Alphamon: Ouryuken).
- **Honesty note on data & sprites:** Digimon names, stages, attributes, and evolution links come from humulos.com V-Pet guides; **Power, HP, care/bond thresholds, and battle formulas are game-balance estimates**, not official Bandai stats. V-Pet pixel sprites are from humulos.com (used publicly at the owner's request with awareness of IP/takedown risk).

---

## AI Hearts (`DigimonAI`) & 3 Speech Backends

Every Digimon (partner, wild Digimon, Royal Knights, Hosts, and Mirei Mikagura) runs a JavaScript port of the `DigimonAI` class (`world-src/js/ai/heart.js`) with:
- **Traits** (`honor`, `aggression`, `loyalty`, `curiosity`) — species/attribute presets + individual variation
- **Dynamic Feelings** (`joy`, `fear`, `loneliness`, `curiosity`) — shift from care, battles, data absorption, and conversation
- **Persistent Memory** (capped at 100 events) and **Relationships** (friendships & rivalries)
- **3 Speech Backends** (configurable via **🧠 AI** in the HUD):
  1. **Procedural Heart Speech (Default):** instant, works on phones and desktop with 0 MB download; references traits, feelings, recent memories, relationships, and gossip.
  2. **In-Browser WebLLM (WebGPU opt-in):** click **Wake AI Hearts** when `navigator.gpu` is available to load `Qwen2.5-0.5B-Instruct` (~400–600 MB) or `Llama-3.2-1B-Instruct` (~800 MB–1 GB) via `@mlc-ai/web-llm` directly in your browser.
  3. **Local Ollama (Laptop/Desktop):** connect to `http://localhost:11434` (default model `llama3.2`). Because GitHub Pages runs on HTTPS/different origin, start Ollama with CORS enabled:
     ```bash
     OLLAMA_ORIGINS=* ollama serve
     ```

---

## What Makes This World Different (5 Signature Systems)

1. **Living World While Away:** On return after 2+ minutes offline (capped at 24 h), the Digital World fast-forwards wild fights, wild evolutions, Primary Village rebirths, and Host decrees, showing a **"While You Were Away"** summary.
2. **Memory Gossip & Cross-Terminal Reputation:** Your Kindness, Valor, and Wisdom spread across terminals; Digimon you have never met can repeat what another Digimon told them about you.
3. **Digital World Chronicle:** A live, persistent feed of real simulation events (evolutions, rivalries, battles, rebirths, Host decrees) readable in the Kernel Nexus Archive (**📘 Lore**).
4. **King Drasil Host Balance & Decrees:** King Drasil_7D6 monitors Vaccine/Virus/Data balance and issues active server-wide decrees (*Protocol: Equilibrium*, *Decree: Virus Containment*, *Decree: Harmony Resonance*, *Decree: High-Bandwidth Data Storm*).
5. **Partner Bond Voice:** Your partner's tone evolves dynamically as its heart traits and feelings shift over time.

---

## What Makes a Digimon? (Verified Lore Summary)

Also readable in-game at the **Kernel Nexus Lore Archive**:
- **Phase Electron Lifeforms** (*Digimon Story: Time Stranger* — ADAMAS briefing): mysterious organisms detected near network anomalies that humans interact with via a Digivice.
- **Digicore** (*Wikimon*): a Digimon's central computer kernel of binary program/data, acting as heart, brain, and soul.
- **Data Absorption & Loading** (*Wikimon*): defeating foes scatters their surface data; partners load fragments to strengthen their Digicore.
- **Death & Digi-Egg Rebirth** (*Wikimon*): fallen Digimon's scattered data reconfigures at Primary Village (Village of Beginnings) as a fresh Digi-Egg.
- **Attribute Triangle** (*Wikimon*): **Vaccine > Virus > Data > Vaccine** (+25% / -20% in battles), plus Free.
- **Fields / Families** (*Digimon Pendulum / Wikimon*): Nature Spirits, Deep Savers, Nightmare Soldiers, Wind Guardians, Metal Empire, Virus Busters, Dragon's Roar.
- **Three Host Computers** (*Wikimon & Digimon Story: Time Stranger*): King Drasil / Yggdrasil (Royal Knights), Homeros of Iliad (Olympos XII), and Kunlun of Shambala (Tentei Hachibushu).

---

## Controls (1:1 Real-Life Scale POV)

- **Default camera:** First-Person POV at **1.65 m eye height**, **72° FOV**, natural walk (**1.5 m/s**) and run (**4.2 m/s**) with subtle head bob; Digimon scaled realistically by stage (Baby 0.28–0.42 m, Child 0.85 m, Adult 2.1–2.9 m, Perfect 2.3–4.6 m, Ultimate 3.1–6.6 m, Super Ultimate 7.5–8.5 m).
- **Desktop:** Click canvas for Pointer-Lock mouse-look (Esc to release, or click-drag fallback), `WASD` / Arrows move, `Shift` run, `Space` jump, `E` interact/talk/battle/gate, `V` toggle 1st/3rd person, `Q` quality, `M` minimap (Royal Kingdom), `H` help.
- **Phone / Touch:** Left virtual joystick to move, drag right side of screen to look, `Ⓔ` interact, `⬆` jump, scrollable care/AI/Dex/Lore bar.

---

## Optional Setup (Firebase Google Sign-In & Custom GLB 3D Skins)

### Enable Google Sign-In & Cloud Sync (Optional)
Local save works out of the box. To enable Google Sign-In:
1. Create a free project at [Firebase Console](https://console.firebase.google.com/).
2. Add a Web App and enable **Authentication → Sign-in method → Google**.
3. Add `razakworkemail.github.io` under **Authentication → Settings → Authorized domains**.
4. (Optional) Enable **Cloud Firestore** for cross-device save sync.
5. Paste your Firebase web config into `world/firebase-config.js` and push.

### Drop In Custom 3D `.glb` Skins (Optional)
See `world/models/README.md`. Drop `<species_id>.glb` into `world/models/` and add it to `world/models/manifest.json`. The world loads it via Three.js `GLTFLoader` and automatically falls back to the transparent sprite billboard if absent.

---

## Local Build & Tests

```bash
# 3D Digital World
cd world-src && npm install && node tools/build.mjs && node tools/smoke.mjs

# 2D V-Pet Raiser check
node src/logic-check.js
```
