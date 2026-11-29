import { DoneHome } from "@/features/done/Home";
import { DoerHome } from "@/features/doer/Pool";
import { IS_DOER } from "@/lib/env";

export default function HomeTab() {
  return IS_DOER ? <DoerHome /> : <DoneHome />;
}
