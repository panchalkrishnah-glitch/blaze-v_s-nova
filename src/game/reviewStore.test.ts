import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateAverageRating,
  loadReviews,
  saveReview,
} from './reviewStore';

describe('reviewStore helpers', () => {
  it('calculates average star rating and count accurately', () => {
    const reviews = [
      { id: '1', rating: 5, text: 'Great game!', timestamp: 1, matchup: 'Jagu vs Poonam' },
      { id: '2', rating: 4, text: 'Fun!', timestamp: 2, matchup: 'Jagu vs Poonam' },
    ];
    const avg = calculateAverageRating(reviews);
    assert.equal(avg.average, 4.5);
    assert.equal(avg.count, 2);

    const empty = calculateAverageRating([]);
    assert.equal(empty.average, 5.0);
    assert.equal(empty.count, 0);
  });

  it('saves and normalizes reviews properly', () => {
    const rev = saveReview({
      rating: 6, // clamped to 5
      text: '   Amazing physics & custom characters!   ',
      matchup: 'Custom Match',
    });
    assert.equal(rev.rating, 5);
    assert.equal(rev.text, 'Amazing physics & custom characters!');
    assert.equal(rev.matchup, 'Custom Match');
    assert.ok(rev.timestamp > 0);
  });
});
