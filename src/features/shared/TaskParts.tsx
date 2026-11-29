import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Body, Button, Card, ErrorText, Field, H2, Row, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { shortDateTime } from "@/lib/format";
import { useRealtime } from "@/lib/realtime";
import type { Message, TaskStatusHistoryRow } from "@/lib/shared/database.types";
import { STATUS_LABELS, type TaskStatus } from "@/lib/shared/task-state-machine";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

/** The completion photo, read through a short-lived signed link. */
export function CompletionPhoto({ path, note }: { path: string | null; note: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void supabase()
      .storage.from("task-photos")
      .createSignedUrl(path, 3600)
      .then(({ data }) => live && setUrl(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return null;
  return (
    <Card>
      <H2>Completion photo</H2>
      {url ? (
        <Image source={{ uri: url }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }} contentFit="cover" accessibilityLabel="Completion proof" />
      ) : (
        <Small>Loading photo…</Small>
      )}
      {note ? <Body muted>{note}</Body> : null}
    </Card>
  );
}

/** Two-way chat between the Requester and the Doer on one task. */
export function Messages({ taskId, userId, otherName }: { taskId: string; userId: string; otherName: string }) {
  const c = usePalette();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("messages").select("*").eq("task_id", taskId).order("created_at", { ascending: true });
    setMessages((data as Message[]) ?? []);
  }, [taskId]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtime(`msg-${taskId}`, [{ table: "messages", filter: `task_id=eq.${taskId}` }], load);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    const r = await callAction("send-message", { taskId, fields: { body } });
    setSending(false);
    if (r.error) return setError(r.error);
    setDraft("");
    void load();
  }

  return (
    <Card>
      <H2>Messages with {otherName}</H2>
      {messages.length === 0 && <Small>No messages yet. Say hi or share access details.</Small>}
      {messages.map((m) => {
        const mine = m.sender_id === userId;
        return (
          <View
            key={m.id}
            style={{
              alignSelf: mine ? "flex-end" : "flex-start",
              maxWidth: "82%",
              backgroundColor: mine ? c.primary : c.surface2,
              borderRadius: 16,
              paddingVertical: 8,
              paddingHorizontal: 12,
            }}
          >
            <Text style={{ color: mine ? c.primaryText : c.text, fontSize: 15 }}>{m.body}</Text>
            <Text style={{ color: mine ? c.primaryText : c.muted, opacity: 0.7, fontSize: 11, marginTop: 2 }}>{shortDateTime(m.created_at)}</Text>
          </View>
        );
      })}
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field value={draft} onChangeText={setDraft} placeholder="Write a message" multiline maxLength={2000} accessibilityLabel="Message" />
        </View>
      </Row>
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Send" kind="secondary" onPress={send} loading={sending} disabled={!draft.trim()} />
    </Card>
  );
}

/** Status history, oldest first. */
export function Timeline({ taskId, refreshKey }: { taskId: string; refreshKey: unknown }) {
  const c = usePalette();
  const [rows, setRows] = useState<TaskStatusHistoryRow[]>([]);
  useEffect(() => {
    void supabase()
      .from("task_status_history")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true })
      .then(({ data }) => setRows((data as TaskStatusHistoryRow[]) ?? []));
  }, [taskId, refreshKey]);
  if (rows.length === 0) return null;
  return (
    <Card>
      <H2>Timeline</H2>
      {rows.map((h, i) => (
        <Row key={h.id} style={{ alignItems: "flex-start" }}>
          <View style={{ alignItems: "center", width: 14, paddingTop: 5 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: i === rows.length - 1 ? c.accent : c.line }} />
          </View>
          <View style={{ flex: 1 }}>
            <Body>{STATUS_LABELS[h.status as TaskStatus] ?? h.status}</Body>
            <Small>{shortDateTime(h.created_at)}</Small>
            {h.note ? <Small>{h.note}</Small> : null}
          </View>
        </Row>
      ))}
    </Card>
  );
}
