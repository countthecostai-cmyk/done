import { useLocalSearchParams } from "expo-router";
import { DoerTaskDetail } from "@/features/doer/TaskDetail";
import { DoneTaskDetail } from "@/features/done/TaskDetail";
import { IS_DOER } from "@/lib/env";

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!id) return null;
  return IS_DOER ? <DoerTaskDetail id={id} /> : <DoneTaskDetail id={id} />;
}
