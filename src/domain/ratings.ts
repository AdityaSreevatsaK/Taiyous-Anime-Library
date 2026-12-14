const labels = ['Terrible','Very Poor','Poor','Below Average','Average','Decent','Good','Very Good','Excellent','Masterpiece'] as const;
export function ratingLabel(score: number | undefined) {
  return score !== undefined && Number.isInteger(score) && score >= 1 && score <= 10 ? labels[score - 1] : 'Unrated';
}
export function ratingSummary(score: number | undefined) {
  return ratingLabel(score) === 'Unrated' ? 'Unrated' : score + '/10 · ' + ratingLabel(score);
}
