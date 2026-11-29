import { router } from "expo-router";
import { View } from "react-native";
import { Body, Card, Row, Small, StatusBadge } from "./ui";
import { formatCents, timeAgo } from "@/lib/format";
import type { TaskStatus } from "@/lib/shared/task-state-machine";

export type TaskListItem = {
  id: string;
  title: string;
  status: TaskStatus;
  address: string;
  zip_code?: string | null;
  price_cents: number;
  doer_payout_cents?: number;
  tip_cents?: number;
  currency: string;
  created_at: string;
  updated_at?: string;
  task_types?: { name: string } | null;
};

export function TaskRow({ task, doerView }: { task: TaskListItem; doerView?: boolean }) {
  const amount = doerView ? (task.doer_payout_cents ?? 0) + (task.tip_cents ?? 0) : task.price_cents;
  return (
    <Card onPress={() => router.push(`/task/${task.id}`)}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Body style={{ fontWeight: "600", fontSize: 16 }}>{task.task_types?.name ?? task.title}</Body>
          <Small>{doerView && task.status === "matching" ? `ZIP ${task.zip_code ?? "—"}` : task.address}</Small>
        </View>
        <Body style={{ fontWeight: "700" }}>{formatCents(amount, task.currency)}</Body>
      </Row>
      <Row style={{ justifyContent: "space-between" }}>
        <StatusBadge status={task.status} doerView={doerView} />
        <Small>{timeAgo(task.updated_at ?? task.created_at)}</Small>
      </Row>
    </Card>
  );
}
