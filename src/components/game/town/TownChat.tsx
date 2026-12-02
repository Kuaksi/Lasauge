"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { play } from "@/lib/client/sfx";
import { TOWN_CHAT } from "@/lib/town/vehicles";

export interface ChatMessage { id: string; from: string; fromId: string; text: string; at: string }

/** The town chat box: everyone in the game shares it; new lines also pop up as bubbles over heads. */
export function TownChat({ messages, meId, onSent }: { messages: ChatMessage[]; meId: string; onSent: (m: ChatMessage) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id ?? null;
  const unread = open ? 0 : messages.filter((m) => m.fromId !== meId && (!seen || m.at > seen)).length;

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [open, lastId]);

  function toggle() {
    if (open) setSeen(messages.at(-1)?.at ?? null);
    setOpen(!open);
    play("click");
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/town/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t }) }).catch(() => null);
    setBusy(false);
    const d = (await r?.json().catch(() => ({}))) as { message?: ChatMessage; error?: string } | undefined;
    if (!r?.ok || !d?.message) return setErr(d?.error ?? "Couldn't send. Try again.");
    setText("");
    onSent(d.message);
  }

  return (
    <div data-no-walk className="absolute right-2 top-2 z-[1001] flex flex-col items-end gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={toggle} aria-expanded={open} className="btn-pixel relative flex items-center gap-1.5 bg-k-blue px-3 py-1.5 font-pixel text-[13px] text-white">
        💬 Chat
        {unread > 0 && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-[#d6453c] px-1 text-center font-pixel text-[11px] leading-5">{Math.min(unread, 99)}</span>}
      </button>
      {open && (
        <div className="pop-in flex w-[min(86vw,320px)] flex-col rounded-[10px] border-4 border-[#1d2224] bg-[#1d2224]/90 text-white shadow-[0_4px_0_#000]">
          <div ref={list} className="max-h-[38vh] min-h-[80px] space-y-1 overflow-y-auto p-2 text-[13px] leading-snug">
            {messages.length === 0 ? (
              <p className="py-4 text-center text-[#9a9486]">No one has said anything yet. Say hi! 👋</p>
            ) : (
              messages.map((m) => (
                <p key={m.id} className="break-words">
                  <span className={cn("font-pixel", m.fromId === meId ? "text-[#9fe0a0]" : "text-gold-300")}>{m.from}:</span> {m.text}
                </p>
              ))
            )}
          </div>
          <form onSubmit={send} className="flex gap-1.5 border-t-2 border-black/40 p-1.5">
            <input
              aria-label="Chat message"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, TOWN_CHAT.maxLength))}
              placeholder="Say something…"
              enterKeyHint="send"
              autoComplete="off"
              className="min-w-0 flex-1 rounded border-2 border-[#1d2224] bg-white px-2 py-1.5 text-[16px] text-ink"
            />
            <button type="submit" disabled={busy || !text.trim()} className="btn-pixel bg-k-yellow px-3 font-pixel text-[13px] text-ink disabled:opacity-50">Send</button>
          </form>
          {err && <p role="alert" className="px-2 pb-1.5 text-[12px] text-[#ffb3a8]">{err}</p>}
        </div>
      )}
    </div>
  );
}
