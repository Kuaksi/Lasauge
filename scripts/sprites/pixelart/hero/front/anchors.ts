/**
 * Hero paper-doll skeleton — STYLE B (cute cozy chibi), FRONT view (facing the viewer), 32×32 grid.
 * Same height and ground as the side view: head y9–22, feet on row 31. Shared by both body types.
 * x = column, y = row, ranges include the 1-px #4a2a26 outline. The hero's RIGHT side is the viewer's LEFT.
 *
 *   head box ....... x9–22, y9–22 (14×14, symmetric around x15.5). Top outline y9 x13–18; widest y12–20;
 *                    chin outline y22 x12–19 (a body row: it does not breathe, so the head squashes 1 px).
 *     ears ......... x7–8 (left) and x23–24 (right), y16–18 — hair may cover them.
 *     face ......... brows y14–15, eyes x12–13 and x18–19 on y16–18 (lid y16, glint+pupil y17, iris y18),
 *                    cheeks y19 (x10–12 / x19–21), mouth y20 x14–17. Face layers only touch x10–21, y14–20.
 *   shoulders ...... y22 (slim x11–20, sturdy x10–21) on the same row as the chin outline.
 *   torso box ...... slim x12–19 (interior x13–18), sturdy x11–20 (interior x12–19); shirt y23–25.
 *   arms ........... hang straight at the sides: slim interior x11 / x20, sturdy x10 / x21; sleeve y23, skin y24.
 *   hands .......... 2×1 px on y25: x10–11 (hero's right, viewer's left) and x20–21 (hero's left) — both bodies.
 *   waist / belt ... y26 (shorts waistband); shorts y26–27, legs split at x15–16.
 *   legs ........... bare skin y28 (slim x13–14 / x17–18, sturdy x12–14 / x17–19).
 *   feet ........... shoe tops y29, shoes y30, sole/ground outline y31 (slim x11–20, sturdy x10–21).
 *                    pants cover y26–28, boots y28–31, chest y22–26.
 *
 * BREATHING: frames 2–3 drop rows < 22 by 1 px (head only).
 */
export const frontHead = { box: [9, 9, 22, 22] as [number, number, number, number] };

/** weaponHand = hero's right hand (viewer's LEFT); offHand = hero's left hand (viewer's right). */
export const frontHands: { weaponHand: [number, number]; offHand: [number, number] } = {
  weaponHand: [10, 25],
  offHand: [21, 25],
};
