/**
 * Hero paper-doll anchors — STYLE B (cute cozy chibi), SIDE view, 32×32 grid, hero faces RIGHT.
 * Shared by both body types (0 slim / 1 sturdy). x = column, y = row, ranges include the 1-px #4a2a26 outline.
 * Feet stand on row 31 (= frame row 61). Rows 0–8 are free for hair volume, helmet crests, raised weapons.
 *
 * IDLE SKELETON (align gear to these):
 *   head box ....... x9–22, y9–22 — a round bald ball, 14 px wide × 14 px tall.
 *                    top outline y9 x13–18; widest y12–19 (outline x9 / x22); bottom (chin) outline y22 x12–20.
 *                    nose bump: 1 px at x22 (outline x23) on y19. Light from the top-left (highlight y10–13).
 *     face ......... brows y14–15, eye x19–20 y16–18 (lid y16, glint+pupil y17, iris y18), cheek y19 x17–19,
 *                    mouth y19–20 x20–21. Face layers only touch x17–22, y14–20.
 *     ear .......... x13–14, y16–18 (hair may cover it).
 *     skull for hair/helmets: the bald dome is y9–15 x9–22; hair/helmets may grow 1–3 px outside it.
 *   neck ........... none (chibi): the chin outline y22 sits directly on the shoulders.
 *   shoulders ...... y23 (back shoulder cap x11–12, front arm top x19–20).
 *   torso box ...... slim x12–19 (back outline x12/x11 at the shoulder), sturdy x11–20 (1 px broader each side).
 *                    shirt y23–25 (hem y25), front arm hangs over the front of the torso.
 *   waist / belt ... y26 (slim x12–20, sturdy x11–21) — shorts waistband; a belt goes on y26.
 *   hips / crotch .. y27, legs split at x16 (back leg x13–15 / front leg x17–19; sturdy x12–15 / x17–20).
 *   legs ........... bare skin y28 (back x14–15, front x17–18; sturdy 3 px each).
 *   feet ........... shoe tops y29, shoes y30, sole/ground outline y31; toes point right.
 *                    slim back foot x12–16, front foot x16–21; sturdy x11–16 / x16–22.
 *                    pants cover y26–28, boots cover y28–31.
 *   front arm ...... sleeve y23–24 x19–21, hand 2×1 px y25 (slim x19–20, sturdy x20–21) — shared pixel x20.
 *   back arm ....... mostly hidden behind the torso; a tiny sleeve y24 and hand y25 peek out at the back
 *                    (slim x11, sturdy x10–11) — shared pixel x11.
 *
 * BREATHING: idle frames 2–3 drop rows < 22 by 1 px. The chin outline lives on row 22 (static), so the head
 * squashes 1 px instead of losing its outline. Keep head-only gear's lowest pixels on rows ≤ 21.
 *
 * POSES (body pixels move with the head offset):
 *   attack  dash-lunge: head +2,0 (box x11–24, nose x25). Torso x14–21 (sturdy x13–21). Front arm fully
 *           extended forward at shoulder height: sleeve y23–24 x20–22, wrist x23, fist x24–25 y23–24.
 *           Back arm swung back, hand x12 y25 (sturdy x11–12). Wide stance: back foot x10–15, front foot x21–26.
 *   cast    idle stance, front arm raised forward-up on a 45° diagonal out of the front shoulder
 *           (sleeve y22–24 x20–24, wrist y21 x24–25), open hand x25–26 y20, fingertips outline y19.
 *           Back arm as idle (hand x11 y25).
 *   hurt    recoil back: head −2,0 (box x7–20, nose x21). Torso leans back x11–18 at y23 (sturdy x10–18),
 *           back arm flung up-back behind the head: sleeve y22–23 x6–10, hand x6–7 y20–21 (partly hidden by the
 *           head); front arm limp forward-down, hand x19–20 y26 (sturdy x20–21). Front foot slides forward.
 *
 * frontHand / backHand = a fist / palm pixel both body types share (where a weapon grip or off-hand item sits).
 */
import type { Anchors, PoseKey } from "./types";

export const anchors: Record<PoseKey, Anchors> = {
  idle: { head: [0, 0], frontHand: [20, 25], backHand: [11, 25] },
  attack: { head: [2, 0], frontHand: [25, 23], backHand: [12, 25] },
  cast: { head: [0, 0], frontHand: [25, 20], backHand: [11, 25] },
  hurt: { head: [-2, 0], frontHand: [20, 26], backHand: [6, 21] },
};
