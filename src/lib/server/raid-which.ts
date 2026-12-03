import type { RaidWhich } from "./raid";

/** `?raid=daily` targets today's daily raid; anything else the weekly raid. */
export const whichRaid = (req: Request): RaidWhich => (new URL(req.url).searchParams.get("raid") === "daily" ? "daily" : "weekly");
