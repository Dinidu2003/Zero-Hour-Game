/*
 * Campaign rating. Pure function: stars per sector in, 1-3 stars out.
 * Written with Claude assistance; reviewed by me.
 */

function rating(stageStars) {
  if (stageStars.length === 0) return 0;
  const average = stageStars.reduce((a, b) => a + b, 0) / stageStars.length;
  if (average >= 2.5) return 3;
  if (average >= 1.5) return 2;
  return 1;
}

module.exports = { rating };