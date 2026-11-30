"use client";
import { Panel } from "@/components/ui";
import { setPrefs, usePrefs } from "@/lib/client/prefs";
import { applyMusic } from "@/lib/client/sfx";

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
      <span>{label}</span>
      <input type="checkbox" className="h-6 w-6 accent-[#f2c94c]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function PreferencesPanel() {
  const prefs = usePrefs();
  return (
    <Panel title="Preferences" className="mt-10">
      <Toggle label="Mute sound effects" checked={prefs.muted} onChange={(v) => setPrefs({ muted: v })} />
      <Toggle label="Mute music" checked={prefs.musicMuted} onChange={(v) => { setPrefs({ musicMuted: v }); setTimeout(applyMusic, 0); }} />
      <Toggle label="Reduce motion (no shake, simple transitions)" checked={prefs.reducedMotion} onChange={(v) => setPrefs({ reducedMotion: v })} />
    </Panel>
  );
}
