import { useEffect, useLayoutEffect, useRef } from "react";
import { supabase } from "./supabase";

type Watch = { table: string; filter?: string };

/**
 * Re-runs `onChange` whenever a matching row changes, so a task moving
 * forward in the other app (or on the website) shows up instantly.
 * Same tables the websites subscribe to (src/lib/realtime.ts there).
 */
export function useRealtime(key: string, watches: Watch[], onChange: () => void, enabled = true) {
  const cb = useRef(onChange);
  useLayoutEffect(() => {
    cb.current = onChange;
  });
  const sig = JSON.stringify(watches);

  useEffect(() => {
    if (!enabled) return;
    const sb = supabase();
    let channel = sb.channel(`rt:${key}:${Math.random().toString(36).slice(2)}`);
    for (const w of watches) {
      channel = channel.on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: w.table, ...(w.filter ? { filter: w.filter } : {}) } as never,
        () => cb.current()
      );
    }
    channel.subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sig, enabled]);
}
