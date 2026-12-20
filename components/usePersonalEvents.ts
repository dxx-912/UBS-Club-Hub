"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  PERSONAL_CHANGE_EVENT,
  PERSONAL_STORAGE_KEY,
  parsePersonalEvents,
  readRaw,
  type PersonalEvent,
} from "@/lib/personal-events";

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PERSONAL_STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage); // other tabs
  window.addEventListener(PERSONAL_CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PERSONAL_CHANGE_EVENT, onChange);
  };
}

/**
 * The student's personal events from localStorage, kept in sync across
 * components and tabs. Empty on the server and on first paint.
 */
export function usePersonalEvents(): PersonalEvent[] {
  // The raw string is the snapshot: strings compare by value, so no re-render loop.
  const raw = useSyncExternalStore(subscribe, () => readRaw(), () => null);
  return useMemo(() => parsePersonalEvents(raw), [raw]);
}
