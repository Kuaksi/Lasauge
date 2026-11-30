/** The five hidden LASAUGE! items — each can be claimed once per hero by clicking it in town or a location. */
export const SECRETS = {
  burger: { item: "ph-burger-hat", name: "PH Burger Hat", place: "town" },
  sauce: { item: "lasauge-sauce", name: "Lasauge Sauce", place: "ph-burgers" },
  ring: { item: "wife-aggro", name: "Wife Aggro", place: "cathedral" },
  flag: { item: "nicaragua-cape", name: "Nicaraguan Flag Cape", place: "cathedral" },
  golf: { item: "carls-golf-club", name: "Carl's Golf Club", place: "cobblestone" },
} as const;
export type SecretId = keyof typeof SECRETS;
export const SECRET_IDS = Object.keys(SECRETS) as SecretId[];

/** Hidden finds that give a title instead of an item (once per hero). Bryan's Foot: tap the town cat 3 times. */
export const TITLE_SECRETS = {
  foot: { title: "Bryan's Foot", image: "/secrets/bryans-foot.webp" },
} as const;
export type TitleSecretId = keyof typeof TITLE_SECRETS;
