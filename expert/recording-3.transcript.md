# Expert Recording 3 — Verbatim Transcript

- **Source**: `expert/recording-3.m4a` (~90s)
- **Transcribed via**: OpenAI Whisper (`whisper-1`) + direct audio verification

## Transcript

> **Expert:** Like, if you click and it opens up, but also just to show where they're connected.
>
> **Interviewer:** So like in other words there's like an outer structure and then an inner structure, right?
>
> **Expert:** Yeah, because in other words, as it moves down there's less holiness, and as it moves out it's also less holiness.
>
> **Interviewer:** And that needs to be more sort of part of the visualization. And then when you click into any node, then you can see the Sephirot—the 10 Sephirot inside that node.
>
> **Expert:** Yeah, and all we need to see is just where they connect basically. You know, the one point where—see like here it's showing me that this is *Hitlabshut* from the right thigh, *Netzach* of *Arich Anpin*, sustaining *Abba*. And let's see where it's connecting here. You see the *Chesed*? The *Chesed* is connected to the *Keter*, see? Because it's not *Keter* to *Keter*.
>
> **Interviewer:** So in other words, it should be clear what inner node connects to which other inner node.
>
> **Expert:** Yeah, and as you move up, you want to see this *Keter* in line with this [*Chesed*], so you see where everything is.
>
> **Interviewer:** Oh, so in other words, like the *Kedushah*—there should be like a gradient where it goes up in *Kedushah* and things are aligned... in and out, out and up. So the metric should be clear that if they're on the same horizontal layer, that means they're of analogous *Kedushah*.
>
> **Expert:** Exactly.
>
> **Interviewer:** And then also the same for going out.
>
> **Expert:** Exactly. Because the goal of this exercise is that—so you can see how the *Klipah* can attach itself to the lower and to the outer.

## Key Architectural & Visual Requirements

1. **Strict Horizontal *Kedushah* Alignment (`ΔY = 0` Across Connected Inner Nodes)**:
   - Every *Hitlabshut* connection between an inner Partzuf's Sephirah and an outer Partzuf's Sephirah MUST lie on the **exact same horizontal `Y` plane** so analogous *Kedushah* is visually self-evident:
     - `Atik Yomin (Netzach/Hod)` `y = +5.2` ──► `Arich Anpin (Keter)` `y = +5.2`
     - `Atik Yomin (Yesod)` `y = +4.6` ──► `Arich Anpin (Chochmah/Binah)` `y = +4.6`
     - `Arich Anpin (Chesed)` `y = +3.8` ──► `Abba (Keter)` `y = +3.8`
     - `Arich Anpin (Tiferet)` & `Abba (Binah)` `y = +3.2` ──► `Imma (Keter)` `y = +3.2`
     - `Abba (Yesod)` & `Imma (Netzach/Hod)` `y = +0.4` ──► `Zeir Anpin / Yaakov (Keter)` & `Leah (Keter)` `y = +0.4`
     - `Yaakov (Tiferet / Chazeh)` `y = -1.6` ◄── `Leah (Malchut)` & ──► `Rachel (Keter)` `y = -1.6`
2. **Dual *Kedushah* Gradient Metric (Up = Higher *Kedushah*, In = Higher *Kedushah*)**:
   - First-class `kedushahLevels` horizontal reference strata in the DSL with clear *Kedushah* gradient coloring (radiant alabaster-gold at upper/inner core → progressively deeper muted stone/earth toward lower/outer).
   - Visible **Klipah Attachment Zone** (*קליפה* — Outer-Lower Periphery) at the lowest, outermost edge so students immediately see why *Klipah* attaches only to the lower and outer regions.
3. **Click-to-Expand Internal 10 Sephirot (Clean Macro + Connection Junctions by Default)**:
   - By default, each Partzuf shows its concentric shell and **only the active *Hitlabshut* connection junction nodes & horizontal bridges** cleanly, so students immediately see *which inner Sephirah connects to which outer Sephirah* without visual noise.
   - **Clicking any Partzuf** expands its full **10 internal Sephirot** (with a one-click toggle to Expand All / Collapse to Connections Only).
