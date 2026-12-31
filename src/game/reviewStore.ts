export interface GameReview {
  id: string;
  rating: number; // 1 to 5
  text: string;
  timestamp: number;
  matchup: string;
}

export const REVIEWS_STORAGE_KEY = 'jagu_poonam_reviews_v1';

export function loadReviews(): GameReview[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is GameReview =>
        r &&
        typeof r.id === 'string' &&
        typeof r.rating === 'number' &&
        r.rating >= 1 &&
        r.rating <= 5 &&
        typeof r.timestamp === 'number'
    );
  } catch {
    return [];
  }
}

export function saveReview(review: {
  rating: number;
  text?: string;
  matchup?: string;
}): GameReview {
  const cleanRating = Math.max(1, Math.min(5, Math.round(review.rating || 5)));
  const cleanText = (review.text || '').trim().slice(0, 400);
  const cleanMatchup = (review.matchup || 'Jagu vs Poonam').trim().slice(0, 80);

  const newReview: GameReview = {
    id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    rating: cleanRating,
    text: cleanText,
    timestamp: Date.now(),
    matchup: cleanMatchup,
  };

  const existing = loadReviews();
  const updated = [newReview, ...existing].slice(0, 50); // Keep latest 50 reviews

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors safely
    }
  }

  return newReview;
}

export function calculateAverageRating(reviews: readonly GameReview[]): {
  average: number;
  count: number;
} {
  if (!reviews || reviews.length === 0) {
    return { average: 5.0, count: 0 };
  }
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  const avg = sum / reviews.length;
  return {
    average: Math.round(avg * 10) / 10,
    count: reviews.length,
  };
}
