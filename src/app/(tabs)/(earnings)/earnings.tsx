import { Redirect } from "expo-router";
import { Earnings } from "@/features/doer/Earnings";
import { IS_DOER } from "@/lib/env";

export default function EarningsTab() {
  return IS_DOER ? <Earnings /> : <Redirect href="/" />;
}
