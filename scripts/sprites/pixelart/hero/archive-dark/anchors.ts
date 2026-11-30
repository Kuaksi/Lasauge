/**
 * Hero paper-doll anchors (48×48 grid, hero faces RIGHT). Shared by both body types (lean / sturdy).
 *
 * IDLE SKELETON (x = column, y = row; ranges include the 1-px outline) — align gear to these:
 *   head box ....... x18–32, y5–17 (nose tip juts to x31–32 on y12–13; jaw/chin bottom outline y16–17)
 *     face ......... brows y9, lash line y11, irises y12 (near eye x22–25, far eye x28–30), mouth y15 x26–28
 *     ear .......... x20–21, y11–13 (hair/helmets may cover it)
 *   neck ........... x20–25, y16–19 (V-neck collar point x22–23, y19–21)
 *   shoulders ...... top line y18; back shoulder cap x12–16, front shoulder cap/sleeve x26–34 (y18–23)
 *   torso box ...... lean x14–31 (chest y19–23) tapering to x16–30 at the waist;
 *                    sturdy x13–32 (chest) tapering to x15–31 (1 px broader each side)
 *   waist / belt ... y30 (lean x16–30, sturdy x15–31); tunic hem y31–32 (jagged, legs show through)
 *   hip / crotch ... y32–33, crotch split between x23 and x24
 *   thighs ......... back leg y33–37 slanting left (x17→x14), front leg y33–37 slanting right (x24→x28)
 *   knees .......... y37–38 (back x14–20, front x27–34)
 *   boot tops ...... y41 (back shaft x13–19, front shaft x28–34)
 *   feet ........... y45–47, ground row 47 (back foot x10–21, front foot x27–39); rows 0–3 are free
 *   arms ........... front: sleeve to y24, bare forearm forward y24–28, fist x35–37 y24–28 (grip vertical)
 *                    back: sleeve to y26, hand x12–14 y27–30 beside the hip
 *
 * POSES (body pixels move with the head offset):
 *   attack  dash-lunge: head/upper torso +4,+2 (waist +3,+2), front arm fully extended at shoulder height
 *   cast    idle stance, front arm raised forward-up (hand above the face, right of it), back palm forward at chest
 *   hurt    recoil back: head −4,+1, upper torso −3,+1 (waist −2,+1), back arm flung up-back, front arm limp forward
 *
 * frontHand / backHand = centre pixel of the fist / palm interior (where a weapon grip or off-hand item sits).
 */
import type { Anchors, PoseKey } from "../types";

export const anchors: Record<PoseKey, Anchors> = {
  idle: { head: [0, 0], frontHand: [36, 26], backHand: [13, 28] },
  attack: { head: [4, 2], frontHand: [42, 23], backHand: [11, 29] },
  cast: { head: [0, 0], frontHand: [40, 10], backHand: [34, 25] },
  hurt: { head: [-4, 1], frontHand: [33, 30], backHand: [7, 17] },
};
