# Expert Recording 1 — Verbatim Transcript

- **Source**: `expert/recording-1.m4a` (~67s)
- **Transcribed via**: OpenAI Whisper (`whisper-1`) + direct audio verification

## Transcript

> **Expert:** So basically we need to have the structure go from top to bottom. The top would include the 10 Sephirot of Arich Anpin — actually no, before Arich Anpin we have to go to **Atik Yomin**. The first set would be **Atik Yomin**, how that connects to **Arich Anpin**, how **Arich Anpin** connects to **Abba**, how **Abba** connects to **Imma**, and how **Imma** connects to **Zeir Anpin**, and **Zeir Anpin** connecting to **Malchus**. And the structure is the hierarchy of the whole structure, from top to bottom, for now.
>
> **Interviewer:** Well you could do more, just more detail of how it should be.
>
> **Expert:** And then it has to be **back to front**, because **Leah is in the back**, **Rachel is in Malchus**, **Yaakov is Zeir Anpin**, and we'll start with that.

## Key Architectural Requirements Extracted

1. **Top-to-Bottom Hierarchy of Partzufim (Atzilut)** — each Partzuf containing its own full **10 Sephirot** structure:
   1. **Atik Yomin** (*עתיק יומין*) → connects/enclothes (*Hitlabshut*) into **Arich Anpin**
   2. **Arich Anpin** (*אריך אנפין*) → connects into **Abba** (and **Imma**)
   3. **Abba** (*אבא*) → connects (*Zivug*) with **Imma** (and down to **Zeir Anpin**)
   4. **Imma** (*אמא*) → connects (*Mochin* descent / *Hitlabshut*) into **Zeir Anpin** (and *Achorayim* into **Leah**)
   5. **Zeir Anpin / Yaakov** (*זעיר אנפין / יעקב*) → connects to **Malchus**
   6. **Malchus / Nukva** split along the **Back-to-Front (*Achorayim–Panim*)** Z-axis:
      - **Leah** (*לאה*) in the **Back** (`-Z`, *Achorayim*) behind upper Zeir Anpin (Yaakov)
      - **Rachel** (*רחל*) in the **Front** (`+Z`, *Panim*) at **Malchus**, facing Zeir Anpin (Yaakov)
2. **Study Facets** — students must be able to view distinct facets easily (e.g., Full Vertical Hierarchy, Side-Profile Back-to-Front Leah–Yaakov–Rachel, Atik Yomin → Arich Anpin *Hitlabshut*, Abba & Imma Union & *Mochin* Descent, Zeir Anpin & Nukva *Zivug*, or isolating any individual Partzuf's 10 Sephirot).
3. **Continued Expert Iteration** — the DSL, `SKILL.md`, and Grok AI Scholar must support operating at this Partzuf-and-10-Sephirot granularity (adding/editing Partzufim, inter-Partzuf connections, *Hitlabshut* mappings, back-to-front positioning, and study facets).
