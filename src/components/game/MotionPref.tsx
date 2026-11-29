"use client";
import { useEffect } from "react";
import { applyMotionAttr } from "@/lib/client/prefs";

/** Applies the saved reduced-motion preference to <html>. */
export function MotionPref() {
  useEffect(() => applyMotionAttr(), []);
  return null;
}
