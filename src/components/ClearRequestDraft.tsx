"use client";

import { useEffect } from "react";
import { clearDraft } from "@/lib/request-draft";

/** Rendered on a task's page right after it posts: the saved draft is no longer needed. */
export function ClearRequestDraft() {
  useEffect(() => {
    void clearDraft();
  }, []);
  return null;
}
