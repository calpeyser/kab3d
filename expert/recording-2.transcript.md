# Expert Recording 2 — Verbatim Transcript

- **Source**: `expert/recording-2.m4a` (~48s)
- **Transcribed via**: OpenAI Whisper (`whisper-1`) + direct audio verification

## Transcript

> **Expert:** Okay, so now we want **Atik Yomin** to be in the **center**, **surrounded** by **Arich Anpin** a little bit lower, **surrounded** by **Abba** also a little bit lower, and **surrounded** by **Imma** also a little bit lower. And as we move down towards **Malchus**, **everything is one structure**, starting from the **holier parts in the middle and at the top**. And as we move down towards the bottom, **the lesser holier parts clothe the holier parts** and the lesser holier parts also move down in sequence. That's that.

## Architectural Revisions Required

1. **Unified Concentric Telescoping Structure (True *Hitlabshut* / Enclothing)**:
   - Rather than separate stacked boxes, all Partzufim form **one unified, nested 3D structure**.
   - **Innermost & Highest (Holiest)**: `Atik Yomin` at the central core and apex.
   - **Progressively Surrounding & Stepping Lower** (each lesser-holy Partzuf *clothes* the holier Partzufim inside it while extending further downward):
     1. `Atik Yomin` (Core, highest, smallest radius)
     2. `Arich Anpin` (Surrounds Atik Yomin, slightly lower)
     3. `Abba` (Surrounds Arich Anpin, slightly lower, right-weighted)
     4. `Imma` (Surrounds Abba, slightly lower, left-weighted)
     5. `Zeir Anpin / Yaakov` (Surrounds Imma/Abba, lower still)
     6. `Leah` (Rear `-Z` outer garment behind upper Yaakov — preserving Recording 1's Back-to-Front orientation)
     7. `Rachel / Malchus` (Front `+Z` outermost & lowest garment facing Yaakov — preserving Recording 1's Front/Malchus orientation)
2. **DSL Upgrades**:
   - Add concentric shell parameters to `Kab3DPartzuf`: `envelope` (`"cylinder" | "arc_back" | "arc_front" | "box"`), `shellRadius`, `shellHeight`, `azimuthOffset` (angular placement around the concentric ring for internal 10 Sephirot), and `holinessRank` / `garmentDepth`.
   - Upgrade `buildPartzufTenSephirot` / `populate_partzuf_sephirot` so when a Partzuf uses a concentric cylindrical/arc envelope, its 10 Sephirot automatically distribute along its concentric shell radius and stepped vertical height!
3. **Student Study Enhancements**:
   - Add an interactive **"Peel Outer Garments"** slider in the Study Panel so students can peel away outer Partzufim layer by layer from Malchus inward to Atik Yomin.
   - Add a **Top-Down Concentric Rings** Study Facet (showing Atik Yomin in the dead center surrounded by each successive garment) alongside the **Telescoping Elevation** and **Back-to-Front (Leah ↔ Yaakov ↔ Rachel)** facets.
