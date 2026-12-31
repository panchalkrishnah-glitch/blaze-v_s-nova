import { useEffect, useState } from 'react';
import { ExternalLink, Sparkles, Star, X } from 'lucide-react';
import {
  calculateAverageRating,
  loadReviews,
  saveReview,
  type GameReview,
} from '../game/reviewStore';

interface ReviewModalProps {
  isOpen: boolean;
  isPostMatch?: boolean;
  matchupSummary?: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function ReviewModal({
  isOpen,
  isPostMatch = false,
  matchupSummary = 'Blaze vs Nova',
  onClose,
  onSubmitted,
}: ReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [reviews, setReviews] = useState<GameReview[]>([]);

  useEffect(() => {
    if (isOpen) {
      setReviews(loadReviews());
      setSubmitted(false);
      setRating(5);
      setReviewText('');
    }
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveReview({
      rating,
      text: reviewText,
      matchup: matchupSummary,
    });
    const updated = loadReviews();
    setReviews(updated);
    setSubmitted(true);
    if (onSubmitted) {
      onSubmitted();
    }
  };

  const { average, count } = calculateAverageRating(reviews);

  return (
    <div
      className="arcade-scrim safe-modal-pad fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        data-testid="review-modal"
        className="arcade-glass-modal flex max-h-[90dvh] w-full max-w-[480px] flex-col gap-3.5 overflow-hidden rounded-3xl border-[4px] border-[#3B2316] p-4 sm:p-6 shadow-[0_12px_32px_rgba(36,16,10,0.45)] bg-[#FFF8EB]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="review-modal-title"
              className="font-display flex items-center gap-2 text-2xl font-extrabold leading-tight text-[#3B2316] sm:text-3xl"
            >
              <Star className="h-6 w-6 shrink-0 fill-[#F59E0B] text-[#F59E0B] sm:h-7 sm:w-7" aria-hidden="true" />
              {isPostMatch ? 'Rate Your Match!' : 'Game Reviews & Feedback'}
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-[#7A563C]">
              {isPostMatch
                ? `How was your duel in ${matchupSummary}?`
                : count > 0
                ? `Average rating: ★ ${average} / 5.0 (${count} reviews)`
                : 'Leave a rating or suggestion for the developer!'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-[2.5px] border-[#3B2316] bg-white text-[#3B2316] shadow-[0_3px_0_#3B2316] transition-colors hover:bg-[#F7EBD5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
          {submitted ? (
            <div
              data-testid="review-success-state"
              className="flex flex-col items-center gap-3 rounded-2xl border-[3px] border-[#3B2316] bg-gradient-to-b from-[#ECFDF5] to-[#D1FAE5] p-5 text-center shadow-[0_4px_0_#3B2316]"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#3B2316] bg-[#10B981] text-white shadow-[0_2px_0_#3B2316]">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-extrabold text-[#065F46]">
                Thanks for the feedback!
              </h3>
              <p className="text-xs font-semibold text-[#047857]">
                Your review has been saved successfully and helps make Blaze vs Nova even more fun.
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <a
                  href="https://instagram.com/panchalkrishnah"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="arcade-gloss flex items-center gap-1.5 rounded-xl border-2 border-[#3B2316] bg-gradient-to-b from-[#F43F5E] to-[#E11D48] px-4 py-2 text-xs font-extrabold text-white shadow-[0_2px_0_#3B2316] hover:brightness-105"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>DM on Instagram</span>
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-4 py-2 text-xs font-extrabold text-[#3B2316] shadow-[0_2px_0_#3B2316] hover:bg-[#F3E4CC]"
                >
                  Continue Playing
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Star Rating Selector */}
              <div className="flex flex-col items-center gap-2 rounded-2xl border-[3px] border-[#3B2316] bg-[#FFF4DC] p-3.5 shadow-[0_4px_0_#3B2316]">
                <span className="font-display text-sm font-extrabold text-[#3B2316]">
                  Tap stars to rate:
                </span>
                <div
                  role="group"
                  aria-label="Star Rating"
                  className="flex items-center gap-2"
                >
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const active = (hoverRating || rating) >= starVal;
                    return (
                      <button
                        key={starVal}
                        type="button"
                        data-testid={`star-btn-${starVal}`}
                        aria-label={`Rate ${starVal} out of 5 stars`}
                        onClick={() => setRating(starVal)}
                        onMouseEnter={() => setHoverRating(starVal)}
                        onMouseLeave={() => setHoverRating(0)}
                        className="cursor-pointer rounded-lg p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
                      >
                        <Star
                          className={`h-8 w-8 transition-colors sm:h-9 sm:w-9 ${
                            active
                              ? 'fill-[#F59E0B] text-[#F59E0B] drop-shadow-[0_2px_4px_rgba(245,158,11,0.4)]'
                              : 'text-[#D1C2A5]'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-extrabold text-[#D97706]">
                  {rating === 5
                    ? '⭐⭐⭐⭐⭐ Absolute Masterpiece!'
                    : rating === 4
                    ? '⭐⭐⭐⭐ Great Fun!'
                    : rating === 3
                    ? '⭐⭐⭐ Good Match'
                    : rating === 2
                    ? '⭐⭐ Needs Polish'
                    : '⭐ Room for Improvement'}
                </span>
              </div>

              {/* Review Textarea */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="review-textarea"
                  className="text-xs font-extrabold text-[#6B4A35]"
                >
                  Review or Suggestion (Optional):
                </label>
                <textarea
                  id="review-textarea"
                  data-testid="review-textarea"
                  rows={3}
                  maxLength={400}
                  placeholder="What did you love? Any new character or weapon ideas?"
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  className="w-full resize-none rounded-xl border-2 border-[#3B2316] bg-white p-2.5 text-sm font-semibold text-[#3B2316] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-testid="review-skip-btn"
                  onClick={onClose}
                  className="cursor-pointer rounded-xl border-2 border-[#3B2316] bg-white px-4 py-2 text-xs font-extrabold text-[#6B4A35] shadow-[0_2px_0_#3B2316] hover:bg-[#F3E4CC]"
                >
                  {isPostMatch ? 'Skip / Play Again' : 'Close'}
                </button>
                <button
                  type="submit"
                  data-testid="review-submit-btn"
                  className="arcade-gloss font-display cursor-pointer rounded-xl border-[2.5px] border-[#3B2316] bg-gradient-to-b from-[#FCD34D] to-[#F59E0B] px-5 py-2 text-sm font-extrabold text-[#3B2316] shadow-[0_3px_0_#3B2316] hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#3B2316]"
                >
                  Submit Review
                </button>
              </div>
            </form>
          )}

          {/* Saved Reviews List */}
          {reviews.length > 0 && !submitted && (
            <div className="flex flex-col gap-2 border-t-2 border-[#E9D7BC] pt-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#7A563C]">
                  Recent Player Reviews ({reviews.length})
                </h3>
                <span className="text-xs font-extrabold text-[#D97706]">
                  ★ {average} / 5.0
                </span>
              </div>
              <div
                data-testid="saved-reviews-list"
                className="flex max-h-[160px] flex-col gap-2 overflow-y-auto pr-1"
              >
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-col gap-1 rounded-xl border-2 border-[#3B2316]/40 bg-white p-2.5 shadow-[0_2px_0_rgba(59,35,22,0.1)]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating
                                ? 'fill-[#F59E0B] text-[#F59E0B]'
                                : 'text-[#E5E7EB]'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-bold text-[#9CA3AF]">
                        {new Date(rev.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                    {rev.text && (
                      <p className="text-xs font-medium text-[#3B2316] line-clamp-3">
                        &ldquo;{rev.text}&rdquo;
                      </p>
                    )}
                    <span className="text-[10px] font-semibold text-[#7A563C]">
                      Match: {rev.matchup}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
