/**
 * Preview mode (EXPO_PUBLIC_DEMO=1): a stand-in for Supabase with sample
 * data, so the app can be shown and screenshotted without an account or the
 * live database. Never used in a real build.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { IS_DOER } from "./env";

const now = Date.now();
const ago = (min: number) => new Date(now - min * 60_000).toISOString();
const ME = IS_DOER ? "demo-doer" : "demo-requester";

const categories = [
  { id: "c1", slug: "errands", name: "Errands", description: "Pickup, drop-off, waiting in line, and other quick errands.", icon: "🚗", sort_order: 1, active: true },
  { id: "c2", slug: "labor", name: "Labor", description: "Yard work, moving help, junk removal.", icon: "💪", sort_order: 2, active: true },
  { id: "c3", slug: "personal-tasks", name: "Personal Help", description: "Dog walking, grocery runs, pet sitting and other help around the house.", icon: "🐾", sort_order: 3, active: true },
];
const tt = (id: string, category_id: string, name: string, description: string, pricing_model: string, base: number, min: number, per: number | null, unit: string | null, photo: boolean, sort: number) => ({
  id, category_id, slug: id, name, description, pricing_model, base_price_cents: base, min_price_cents: min, price_per_unit_cents: per, unit_label: unit, requires_photo_proof: photo, active: true, sort_order: sort, created_at: ago(9999), updated_at: ago(9999),
});
const task_types = [
  tt("t-carwash", "c1", "Car Wash Pickup", "A Doer picks up your car, takes it through a car wash, and returns it.", "flat", 3500, 3500, null, null, true, 1),
  tt("t-package", "c1", "Package Pickup / Drop-off", "A Doer picks up or drops off a package for you.", "flat", 1500, 1500, null, null, true, 2),
  tt("t-line", "c1", "Waiting in Line", "A Doer waits in line for you: DMV, restock drops, event tickets, and more.", "hourly", 500, 1500, 1500, "hour", false, 3),
  tt("t-delivery", "c1", "Local Delivery Run", "A Doer delivers or transports an item across town, priced by distance.", "distance", 500, 800, 200, "mile", true, 6),
  tt("t-yard", "c2", "Yard Work", "Mowing, weeding, raking, and general yard cleanup.", "hourly", 0, 3500, 3500, "hour", true, 1),
  tt("t-moving", "c2", "Moving Help", "A Doer helps load, carry, and unload for your move.", "hourly", 0, 8000, 4000, "hour", true, 2),
  tt("t-furniture", "c2", "Furniture Assembly", "A Doer assembles flat-pack furniture.", "quantity", 0, 2500, 2500, "item", true, 3),
  tt("t-dog", "c3", "Dog Walking", "A 30-minute walk for your dog.", "flat", 2000, 2000, null, null, false, 1),
  tt("t-grocery", "c3", "Grocery Shopping", "A Doer shops your list and delivers it.", "flat", 2500, 2500, null, null, true, 2),
];
const typeById = Object.fromEntries(task_types.map((t) => [t.id, t]));
const task_type_addons = [
  { id: "a1", task_type_id: "t-moving", name: "Additional mover", price_cents: 2500, active: true, sort_order: 1 },
  { id: "a2", task_type_id: "t-moving", name: "Stairs (3rd floor or higher)", price_cents: 1500, active: true, sort_order: 2 },
  { id: "a3", task_type_id: "t-yard", name: "Leaf bagging", price_cents: 1000, active: true, sort_order: 1 },
  { id: "a4", task_type_id: "t-dog", name: "Additional dog", price_cents: 1000, active: true, sort_order: 1 },
];

function task(id: string, typeId: string, status: string, o: Record<string, unknown> = {}) {
  const type = typeById[typeId];
  const price = (o.price_cents as number) ?? Math.max(type.base_price_cents, type.min_price_cents);
  return {
    id, requester_id: "demo-requester", doer_id: null, task_type_id: typeId, status, title: type.name, description: null,
    address: "1420 Elm Street, Apt 3B", lat: null, lng: null, zip_code: "78704", quantity: null, selected_addon_ids: [],
    price_cents: price, platform_fee_cents: Math.round(price * 0.2), doer_payout_cents: Math.round(price * 0.8), tip_cents: 0,
    promo_code: null, discount_cents: 0, currency: "usd", requires_photo_proof: type.requires_photo_proof, completion_photo_url: null,
    completion_note: null, scheduled_at: null, cancellation_reason: null, created_at: ago(90), updated_at: ago(5),
    task_types: { ...type }, doer: null, requester: { full_name: "Sam Carter" }, ...o,
  };
}
const maya = { full_name: "Maya Rodriguez" };
const tasks = [
  task("k1", "t-carwash", "en_route", { doer_id: "demo-doer", doer: maya, description: "Gray Honda Civic in the driveway. Keys are in the lockbox, code by message.", updated_at: ago(3) }),
  task("k2", "t-dog", "matching", { description: "Biscuit, friendly golden retriever. Leash by the door.", updated_at: ago(12), created_at: ago(14) }),
  task("k3", "t-yard", "completed", { doer_id: "demo-doer", doer: maya, quantity: 2, price_cents: 7000, doer_payout_cents: 5600, completion_note: "Front and back mowed, beds weeded, clippings bagged.", updated_at: ago(40) }),
  task("k4", "t-grocery", "payout_completed", { doer_id: "demo-doer", doer: maya, tip_cents: 500, updated_at: ago(3000), created_at: ago(3100) }),
  task("p1", "t-moving", "matching", { requester_id: "r2", requester: { full_name: "Jordan Lee" }, quantity: 3, price_cents: 12000, doer_payout_cents: 9600, address: "88 Riverside Drive", zip_code: "78701", created_at: ago(6) }),
  task("p2", "t-package", "matching", { requester_id: "r3", requester: { full_name: "Priya Shah" }, address: "2300 S Lamar Blvd", zip_code: "78704", created_at: ago(18) }),
  task("p3", "t-furniture", "matching", { requester_id: "r4", requester: { full_name: "Chris Diaz" }, quantity: 2, price_cents: 5000, doer_payout_cents: 4000, address: "501 Congress Ave", zip_code: "78701", created_at: ago(25) }),
];
if (IS_DOER) for (const t of tasks) if (t.doer_id === "demo-doer") t.status = t.id === "k1" ? "in_progress" : t.status;

const tables: Record<string, Record<string, unknown>[]> = {
  categories,
  task_types,
  task_type_addons,
  tasks,
  profiles: [
    { id: "demo-requester", full_name: "Sam Carter", phone: "(512) 555-0142" },
    { id: "demo-doer", full_name: "Maya Rodriguez", phone: "(512) 555-0199" },
  ],
  doer_profiles: [{ user_id: "demo-doer", status: "approved", identity_verified: true, background_check_status: "clear", is_available: true, rating_avg: 4.9, rating_count: 37, bio: "Five years of moving and yard work.", applied_at: ago(50000), approved_at: ago(49000), suspended_reason: null }],
  messages: [
    { id: "m1", task_id: "k1", sender_id: "demo-doer", recipient_id: "demo-requester", body: "Hi! Heading over now, about 10 minutes out.", read_at: null, created_at: ago(4) },
    { id: "m2", task_id: "k1", sender_id: "demo-requester", recipient_id: "demo-doer", body: "Perfect, thank you. Lockbox code is in the notes.", read_at: null, created_at: ago(3) },
  ],
  task_status_history: [
    { id: "h1", task_id: "k1", status: "matching", note: null, changed_by_actor: "system", created_at: ago(30) },
    { id: "h2", task_id: "k1", status: "accepted", note: null, changed_by_actor: "doer", created_at: ago(20) },
    { id: "h3", task_id: "k1", status: "en_route", note: null, changed_by_actor: "doer", created_at: ago(3) },
  ],
  notifications: [
    { id: "n1", user_id: ME, type: "status", title: IS_DOER ? "New job near you" : "Maya is on the way", body: IS_DOER ? "Moving Help, 3 hours, $96 payout" : "Car Wash Pickup, about 10 minutes out", data: { task_id: IS_DOER ? "p1" : "k1" }, read_at: null, created_at: ago(3) },
    { id: "n2", user_id: ME, type: "status", title: IS_DOER ? "You were tipped $5" : "Yard Work is done", body: IS_DOER ? "Grocery Shopping for Sam" : "Check the photo, then confirm and pay", data: { task_id: IS_DOER ? "k4" : "k3" }, read_at: null, created_at: ago(40) },
    { id: "n3", user_id: ME, type: "status", title: IS_DOER ? "Payout sent" : "Maya accepted your task", body: IS_DOER ? "$20.00 is on its way to your bank" : "Car Wash Pickup", data: {}, read_at: ago(10), created_at: ago(20) },
  ],
  payouts: [
    { id: "po1", task_id: "k4", doer_id: "demo-doer", status: "paid", amount_cents: 2500, currency: "usd", created_at: ago(2900), tasks: { title: "Grocery Shopping", task_types: { name: "Grocery Shopping" } } },
    { id: "po2", task_id: "x1", doer_id: "demo-doer", status: "paid", amount_cents: 9600, currency: "usd", created_at: ago(9000), tasks: { title: "Moving Help", task_types: { name: "Moving Help" } } },
  ],
  reviews: [
    { id: "rv1", task_id: "k4", rater_id: "demo-requester", ratee_id: "demo-doer", rating: 5, comment: "Fast, careful, and friendly. Will book again.", created_at: ago(2800), tasks: { title: "Grocery Shopping" } },
  ],
  doer_stripe_accounts: [{ user_id: "demo-doer", stripe_account_id: "acct_demo", charges_enabled: true, payouts_enabled: true, details_submitted: true }],
  payments: [],
};

type Filter = (r: Record<string, unknown>) => boolean;

function builder(table: string) {
  const filters: Filter[] = [];
  let limit = Infinity;
  let order: { col: string; asc: boolean } | null = null;
  let single = false;
  const b = {
    select: () => b,
    update: () => b,
    insert: () => b,
    eq: (col: string, v: unknown) => (filters.push((r) => r[col] === v), b),
    in: (col: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[col])), b),
    is: (col: string, v: unknown) => (filters.push((r) => (r[col] ?? null) === v), b),
    not: (col: string, _op: string, list: string) => {
      const vs = list.replace(/[()]/g, "").split(",");
      filters.push((r) => !vs.includes(String(r[col])));
      return b;
    },
    order: (col: string, o?: { ascending?: boolean }) => ((order = { col, asc: o?.ascending !== false }), b),
    limit: (n: number) => ((limit = n), b),
    maybeSingle: () => ((single = true), b),
    single: () => ((single = true), b),
    then(resolve: (v: { data: unknown; error: null }) => unknown) {
      let rows = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
      if (order) {
        const { col, asc } = order;
        rows = [...rows].sort((x, y) => (String(x[col]) < String(y[col]) ? -1 : 1) * (asc ? 1 : -1));
      }
      rows = rows.slice(0, limit);
      return Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null }).then(resolve);
    },
  };
  return b;
}

const session = {
  access_token: "demo",
  user: { id: ME, email: IS_DOER ? "maya@example.com" : "sam@example.com" },
};

export function demoClient(): SupabaseClient {
  const channel = { on: () => channel, subscribe: () => channel };
  const client = {
    from: (t: string) => builder(t),
    channel: () => channel,
    removeChannel: async () => "ok",
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://picsum.photos/seed/done-yard/800/600" } }) }) },
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }),
      signInWithPassword: async () => ({ error: null }),
      signUp: async () => ({ data: { session }, error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      startAutoRefresh() {},
      stopAutoRefresh() {},
    },
  };
  return client as unknown as SupabaseClient;
}
