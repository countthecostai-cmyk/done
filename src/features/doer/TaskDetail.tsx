import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, View } from "react-native";
import { confirmAsk, showAlert, Body, Button, Card, Checkbox, Empty, ErrorText, Field, H1, H2, KV, Loading, Notice, Row, Screen, Small, StatusBadge } from "@/components/ui";
import { LiveTracker } from "@/components/LiveTracker";
import { CompletionPhoto, Messages, Timeline } from "@/features/shared/TaskParts";
import { DoerOffers } from "@/features/shared/Offers";
import { callAction, callActionWithPhoto } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCents, shortDateTime } from "@/lib/format";
import { confirmScope, hasScopeAck, PROHIBITED_SUMMARY } from "@/lib/legal";
import { useRealtime } from "@/lib/realtime";
import { totalDoerPayoutCents } from "@/lib/shared/pricing";
import type { Task, TaskType } from "@/lib/shared/database.types";
import type { TaskStatus } from "@/lib/shared/task-state-machine";
import { supabase } from "@/lib/supabase";
import { RequestPhotos } from "@/components/RequestPhotos";

type FullTask = Task & { task_types: TaskType | null; requester: { full_name: string | null } | null };

const DOER_CANCELLABLE: TaskStatus[] = ["accepted", "scheduled", "en_route", "arrived", "in_progress"];

function mapsUrl(t: Pick<Task, "lat" | "lng" | "address">): string {
  const dest = t.lat != null && t.lng != null ? `${t.lat},${t.lng}` : t.address;
  return Platform.OS === "ios"
    ? `http://maps.apple.com/?daddr=${encodeURIComponent(dest)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export function DoerTaskDetail({ id }: { id: string }) {
  const { userId, doerProfile } = useAuth();
  const [task, setTask] = useState<FullTask | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Whether this Doer has confirmed the task as it is now (undefined while checking).
  const [scopeOk, setScopeOk] = useState<boolean | undefined>(undefined);
  const [scopeTick, setScopeTick] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase()
      .from("tasks")
      .select("*, task_types(*), requester:profiles!tasks_requester_id_fkey(full_name)")
      .eq("id", id)
      .maybeSingle();
    const t = (data as FullTask | null) ?? null;
    setTask(t);
    if (t && !t.doer_id && t.status === "matching") setScopeOk(await hasScopeAck(id));
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtime(`dtask-${id}`, [{ table: "tasks", filter: `id=eq.${id}` }], load);

  async function act(action: string) {
    setBusy(action);
    setError(null);
    const r = await callAction(action, { taskId: id });
    setBusy(null);
    if (r.error) setError(r.error);
    else if (action === "accept-task") showAlert("Job accepted", "It's yours. Tap On my way when you head out.");
    await load();
  }

  if (task === undefined) return <Loading />;
  if (task === null)
    return (
      <Screen>
        <Empty title="Job not available" body="Another Doer may have taken it, or it was cancelled." />
      </Screen>
    );

  const isMine = task.doer_id === userId;
  const openToMe = doerProfile?.status === "approved" && !task.doer_id && task.status === "matching";
  const needsScope = openToMe && scopeOk === false;
  const canClaim = openToMe && scopeOk === true;

  async function confirm() {
    if (!scopeTick) return setError("Tick the box to confirm you'll do only this task.");
    setBusy("confirm-scope");
    setError(null);
    const err = await confirmScope(id);
    setBusy(null);
    if (err) return setError(err);
    setScopeTick(false);
    await load();
  }
  const earn = totalDoerPayoutCents(task.doer_payout_cents, task.tip_cents);
  const requesterFirst = task.requester?.full_name?.split(" ")[0] ?? "the Requester";

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "", headerShown: true }} />
      <View style={{ gap: 6 }}>
        <H1>{task.task_types?.name ?? task.title}</H1>
        <Row>
          <StatusBadge status={task.status} doerView />
        </Row>
        <Small>{task.address}</Small>
      </View>

      {task.status !== "matching" && <LiveTracker status={task.status} doerView />}

      <Button title="Directions" kind="secondary" onPress={() => void Linking.openURL(mapsUrl(task))} />

      <Card>
        <KV k="You'll earn" v={`${formatCents(earn, task.currency)}${task.tip_cents > 0 ? " incl. tip" : ""}`} />
        <KV k="Requester" v={task.requester?.full_name?.split(" ")[0] ?? "—"} />
        {task.quantity != null && task.task_types?.unit_label ? (
          <KV k="Quantity" v={`${task.quantity} ${task.task_types.unit_label}${task.quantity === 1 ? "" : "s"}`} />
        ) : null}
        {task.scheduled_at ? <KV k="Scheduled" v={shortDateTime(task.scheduled_at)} /> : null}
      </Card>

      <RequestPhotos paths={task.request_photo_paths} />
      {task.description ? (
        <Card>
          <Body>{task.description}</Body>
        </Card>
      ) : null}
      {task.requires_photo_proof && <Small>This job needs a completion photo before it can be marked done.</Small>}

      {error && <Notice tone="error">{error}</Notice>}

      {needsScope && (
        <Card>
          <Checkbox checked={scopeTick} onChange={setScopeTick}>
            I&apos;ll do only the task described above, as an independent contractor. Anything extra has to be agreed in the
            app first, and I won&apos;t do anything on Done&apos;s prohibited list.
          </Checkbox>
          <Small>{PROHIBITED_SUMMARY}</Small>
          <Button title="Confirm task details" onPress={() => void confirm()} loading={busy === "confirm-scope"} />
        </Card>
      )}

      {canClaim && task.offer_cents != null && userId && (
        <DoerOffers
          taskId={task.id}
          userId={userId}
          offerCents={task.offer_cents}
          canNegotiate
          requesterName={requesterFirst}
          onChange={() => void load()}
        />
      )}

      {canClaim && (
        <Button
          title={task.offer_cents != null ? `Accept at ${formatCents(task.offer_cents, task.currency)}` : "Accept this job"}
          onPress={() => act("accept-task")}
          loading={busy === "accept-task"}
        />
      )}

      {isMine && task.status === "accepted" && (
        <>
          <Button title="On my way" onPress={() => act("mark-en-route")} loading={busy === "mark-en-route"} />
          <Button title="Start task" kind="secondary" onPress={() => act("start-task")} loading={busy === "start-task"} />
        </>
      )}
      {isMine && task.status === "scheduled" && (
        <Button title="On my way" onPress={() => act("mark-en-route")} loading={busy === "mark-en-route"} />
      )}
      {isMine && task.status === "en_route" && (
        <Button title="I've arrived" onPress={() => act("mark-arrived")} loading={busy === "mark-arrived"} />
      )}
      {isMine && task.status === "arrived" && (
        <Button title="Start task" onPress={() => act("start-task")} loading={busy === "start-task"} />
      )}
      {isMine && task.status === "in_progress" && <CompleteForm task={task} onDone={load} />}

      {isMine && task.status === "completed" && (
        <Notice tone="success">Marked done. {requesterFirst} will confirm and pay, then your payout is on its way.</Notice>
      )}

      <CompletionPhoto path={task.completion_photo_url} note={task.completion_note} />

      {isMine && DOER_CANCELLABLE.includes(task.status) && (
        <Button
          title="Cancel this job"
          kind="ghost"
          onPress={async () => {
            if (!(await confirmAsk("Cancel this job?", "This cancels the task for the Requester too. It can't be undone.", "Cancel job"))) return;
            const r = await callAction("cancel-task", { taskId: id, fields: { reason: "" } });
            if (r.error) showAlert("Couldn't cancel the job", r.error);
            await load();
          }}
        />
      )}

      {isMine && task.requester_id && userId && <Messages taskId={id} userId={userId} otherName={requesterFirst} />}

      {isMine && <Timeline taskId={id} refreshKey={task.status} />}
    </Screen>
  );
}

function CompleteForm({ task, onDone }: { task: FullTask; onDone: () => void }) {
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(camera: boolean) {
    setError(null);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(camera ? "Camera access is off. Turn it on in Settings to take a photo." : "Photo access is off. Turn it on in Settings to choose a photo.");
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, exif: false };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0]);
  }

  async function submit() {
    if (task.requires_photo_proof && !photo) return setError("Add a completion photo first.");
    setBusy(true);
    setError(null);
    const r = await callActionWithPhoto(
      "complete-task",
      task.id,
      { note },
      photo ? { uri: photo.uri, name: photo.fileName ?? "completion.jpg", type: photo.mimeType ?? "image/jpeg" } : null
    );
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone();
  }

  return (
    <Card>
      <H2>Finish the job</H2>
      {photo ? (
        <Image source={{ uri: photo.uri }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }} contentFit="cover" accessibilityLabel="Completion photo preview" />
      ) : (
        <Small>{task.requires_photo_proof ? "A photo of the finished job is required." : "A photo of the finished job helps (optional)."}</Small>
      )}
      <Row>
        <View style={{ flex: 1 }}>
          <Button title={photo ? "Retake" : "Take photo"} kind="secondary" onPress={() => pick(true)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Choose photo" kind="secondary" onPress={() => pick(false)} />
        </View>
      </Row>
      <Field label="Note for the Requester (optional)" value={note} onChangeText={setNote} multiline maxLength={2000} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Mark done" onPress={submit} loading={busy} />
    </Card>
  );
}
