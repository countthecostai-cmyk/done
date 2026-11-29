import { TaskList } from "@/features/done/Tasks";
import { IS_DOER } from "@/lib/env";

export default function TasksTab() {
  return <TaskList role={IS_DOER ? "doer" : "requester"} />;
}
