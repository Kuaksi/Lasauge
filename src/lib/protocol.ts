/** Shared between the debate route and the browser. One JSON object per line. */
export type DebaterId = "claude" | "chatgpt" | "gemini";
export type SpeakerId = DebaterId | "moderator";

export type DebateEvent =
  | { type: "round"; round: number; label: string }
  | { type: "start"; round: number; speaker: SpeakerId; name: string }
  | { type: "delta"; round: number; speaker: SpeakerId; text: string }
  | { type: "end"; round: number; speaker: SpeakerId }
  | { type: "fail"; round: number; speaker: SpeakerId; message: string }
  | { type: "done" }
  | { type: "abort"; message: string };

export type PastTurn = { question: string; verdict: string };

export type DebateRequest = {
  question: string;
  /** Rebuttal rounds after the opening answers (0-3). */
  rebuttals: number;
  /** Earlier questions and verdicts in this conversation, oldest first. */
  history?: PastTurn[];
};

export const MAX_QUESTION = 8000;
export const MAX_REBUTTALS = 3;
export const MAX_HISTORY = 4;
