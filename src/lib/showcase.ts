// Photo tiles for the home page. Each tile opens the booking form with a
// task type picked (by slug), so the catalog itself stays data-driven: a
// slug that isn't active simply falls back to the form's first task type.
//
// Photos are real, free-to-use Unsplash photos (Unsplash License: free for
// commercial use, hotlinking from images.unsplash.com is the supported way
// to use them). Swap any of them for photos of your own Doers when you have
// them: only the `photo` id changes.

export type ShowcaseTile = {
  label: string;
  blurb: string;
  taskTypeSlug: string;
  photo: string; // images.unsplash.com photo id
  alt: string;
  /** Words people type for this task, matched by the home-page search box. */
  keywords: string[];
};

export function unsplashUrl(photo: string, width = 800) {
  return `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=${width}&q=70`;
}

// One consistent set: bright, natural light, people at work in real homes.
export const HERO_PHOTO = {
  photo: "photo-1686178827149-6d55c72d81df",
  alt: "A cleaner in gloves vacuuming a gray ottoman in a bright living room",
};

export const SHOWCASE_TILES: ShowcaseTile[] = [
  {
    label: "Moving",
    blurb: "Loading, unloading, heavy lifting",
    taskTypeSlug: "moving-help",
    keywords: ["move","moving","movers","boxes","truck","lift","heavy","haul","load","unload"],
    photo: "photo-1758523671071-4e3c43d055e6",
    alt: "Two people carrying a large moving box and a plant into a bright home",
  },
  {
    label: "Cleaning",
    blurb: "Deep cleans, move-outs",
    taskTypeSlug: "deep-cleaning",
    keywords: ["clean","cleaning","cleaner","maid","house clean","deep clean","move out","tidy","scrub"],
    photo: "photo-1758523670739-0d26a3ee976d",
    alt: "A woman vacuuming a bright, modern living room",
  },
  {
    label: "Yard work",
    blurb: "Mowing, trimming, cleanup",
    taskTypeSlug: "yard-work",
    keywords: ["yard","lawn","mow","mowing","grass","weed","leaves","garden","trim","hedge"],
    photo: "photo-1689728318937-17d24bc0a65c",
    alt: "A man edging a green lawn with a string trimmer",
  },
  {
    label: "Handyman",
    blurb: "Odd jobs around the house",
    taskTypeSlug: "custom-labor-task",
    keywords: ["handyman","fix","repair","mount","tv","hang","install","paint","odd job"],
    photo: "photo-1676630656246-3047520adfdf",
    alt: "A worker fixing something on a wall with a screwdriver",
  },
  {
    label: "Assembly",
    blurb: "Furniture, shelves, desks",
    taskTypeSlug: "furniture-assembly",
    keywords: ["assemble","assembly","furniture","ikea","desk","shelf","bed frame","put together"],
    photo: "photo-1571018400279-7f33252d0ad6",
    alt: "A woman putting together a wooden shelf at home",
  },
  {
    label: "Errands",
    blurb: "Groceries, pickups, drop-offs",
    taskTypeSlug: "grocery-shopping",
    keywords: ["errand","errands","grocery","groceries","pickup","pick up","drop off","delivery","store","shopping"],
    photo: "photo-1585742832738-02de795f4885",
    alt: "A person carrying an armful of groceries from the back of an SUV",
  },
];

/** Best tile for what someone typed, or null to let them pick on the form. */
export function matchTile(query: string): ShowcaseTile | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  let best: { tile: ShowcaseTile; score: number } | null = null;
  for (const tile of SHOWCASE_TILES) {
    let score = 0;
    if (tile.label.toLowerCase() === q) score += 10;
    for (const k of tile.keywords) if (q.includes(k)) score += k.length;
    if (score > 0 && (!best || score > best.score)) best = { tile, score };
  }
  return best?.tile ?? null;
}
