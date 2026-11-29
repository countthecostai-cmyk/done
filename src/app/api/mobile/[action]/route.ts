import { json, preflight, runAction, toFormData, savePushToken, removePushToken, deleteAccount } from "@/lib/mobile-api";
import {
  setTip,
  applyPromoCode,
  removePromoCode,
  confirmCompletion,
  retryPayment,
  reportCompletionProblem,
  cancelTask,
  rateDoer,
} from "@/app/tasks/actions";
import { createTask } from "@/app/request/actions";
import { sendMessage } from "@/app/messages/actions";
import { markNotificationRead, markAllNotificationsRead } from "@/app/notifications/actions";

/**
 * POST /api/mobile/<action> — the Done iPhone app's actions. Body is JSON:
 * { taskId?, id?, fields? }. Each action is the website's own server action.
 */
export const dynamic = "force-dynamic";

type Body = { taskId?: string; id?: string; fields?: Record<string, unknown>; token?: string; platform?: string };

const ACTIONS: Record<string, (b: Body) => Promise<unknown>> = {
  "create-task": (b) => createTask(undefined, toFormData(b.fields)),
  "set-tip": (b) => setTip(b.taskId!, toFormData(b.fields)),
  "apply-promo": (b) => applyPromoCode(b.taskId!, toFormData(b.fields)),
  "remove-promo": (b) => removePromoCode(b.taskId!),
  "confirm-and-pay": (b) => confirmCompletion(b.taskId!),
  "retry-payment": (b) => retryPayment(b.taskId!),
  "report-problem": (b) => reportCompletionProblem(b.taskId!, toFormData(b.fields)),
  "cancel-task": (b) => cancelTask(b.taskId!, toFormData(b.fields)),
  "rate-doer": (b) => rateDoer(b.taskId!, toFormData(b.fields)),
  "send-message": (b) => sendMessage(b.taskId!, toFormData(b.fields)),
  "mark-notification-read": (b) => markNotificationRead(b.id!),
  "mark-all-notifications-read": () => markAllNotificationsRead(),
  "push-token": (b) => savePushToken(String(b.token ?? ""), String(b.platform ?? "ios"), "done"),
  "push-token-remove": (b) => removePushToken(String(b.token ?? "")),
  "delete-account": () => deleteAccount(),
};

const NEEDS_TASK = new Set([
  "set-tip", "apply-promo", "remove-promo", "confirm-and-pay", "retry-payment",
  "report-problem", "cancel-task", "rate-doer", "send-message",
]);

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const run = ACTIONS[action];
  if (!run) return json({ ok: false, error: "Unknown action." }, 404);
  if (!/^bearer\s+\S+/i.test(request.headers.get("authorization") ?? "")) {
    return json({ ok: false, error: "You must be signed in." }, 401);
  }
  const body = ((await request.json().catch(() => ({}))) ?? {}) as Body;
  if (NEEDS_TASK.has(action) && !body.taskId) return json({ ok: false, error: "Missing task." }, 400);

  const result = await runAction(() => run(body));
  // createTask finishes by redirecting to the new task's page.
  const match = result.redirect?.match(/\/tasks\/([0-9a-f-]{36})/);
  if (match) result.taskId = match[1];
  return json(result, result.ok ? 200 : 400);
}

export function OPTIONS() {
  return preflight();
}
