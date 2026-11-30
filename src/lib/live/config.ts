/** Live play (polling, no realtime service): every number in one place. See RAID_AND_PVP.md. */
export const LIVE = {
  /** a hero counts as online if seen in the last 2 minutes */
  onlineMs: 2 * 60 * 1000,
  /** the app checks in this often */
  heartbeatMs: 30 * 1000,
  /** match screens poll this often */
  pollMs: 1000,
  /** an unanswered live-duel invite disappears after this */
  inviteMs: 10 * 60 * 1000,
  /** live trivia: countdown before each question, and how long answers stay revealed */
  countdownMs: 3000,
  revealMs: 5000,
  /** Live Raid Night */
  raidMaxPlayers: 8,
  /** a player who hasn't picked an action after this long is played by the AI (their ghost) */
  raidRoundMs: 30 * 1000,
  /** damage bonus for playing together */
  raidBonus: 1.25,
};
