// Real, free-to-use Unsplash photos (Unsplash License), matched to category
// slugs. Categories stay data: a slug with no photo keeps its emoji card.

export function unsplashUrl(photo: string, width = 640) {
  return `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=${width}&q=70`;
}

export const CATEGORY_PHOTOS: Record<string, { photo: string; alt: string }> = {
  errands: {
    photo: "photo-1585742832738-02de795f4885",
    alt: "A person carrying an armful of groceries from the back of an SUV",
  },
  labor: {
    photo: "photo-1758523671071-4e3c43d055e6",
    alt: "Two people carrying a large moving box and a plant into a bright home",
  },
  "personal-tasks": {
    photo: "photo-1758523670739-0d26a3ee976d",
    alt: "A woman vacuuming a bright, modern living room",
  },
};

export const HERO_PHOTO = {
  photo: "photo-1686178827149-6d55c72d81df",
  alt: "A cleaner in gloves vacuuming a gray ottoman in a bright living room",
};
