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
    photo: "photo-1694715669993-ea0022b470f7",
    alt: "A mover wheeling a stack of boxes on a hand truck",
  },
  "personal-tasks": {
    photo: "photo-1646980241033-cd7abda2ee88",
    alt: "A cleaner carrying a caddy and broom up the stairs of a home",
  },
};

export const HERO_PHOTO = {
  photo: "photo-1779636489740-6077a4198be6",
  alt: "Two workers mowing and trimming the lawn in front of a brick house",
};
