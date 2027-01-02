import { sleepReading } from '@panel/core';

export const SCORE_COLOR = (score: number) => (score >= 80 ? '#30d158' : score >= 60 ? '#ffb340' : '#ff453a');
export const SCORE_LABEL = (score: number) => sleepReading(score)[0];
export const GOAL_COLORS = ['#ffd60a', '#30d158', '#bf5af2'];
/** How a run felt, from Muy mala to Muy buena. */
export const FEEL_COLORS = ['#ff453a', '#ff9f0a', '#ffd60a', '#b4e34a', '#30d158'];
