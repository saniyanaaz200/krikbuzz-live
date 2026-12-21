import { describe, it, expect } from 'vitest';
import { points } from '../server/points.js';
import { SCRIPT } from '../server/simulator.js';

describe('prediction scoring', () => {
  it('gives 10 for the right bucket, at every boundary', () => {
    for (const [bucket, runs] of [['0-5', 0], ['0-5', 5], ['6-10', 6], ['6-10', 10], ['11+', 11]])
      expect(points(bucket, runs)).toBe(10);
  });
  it('gives 3 for the next bucket and 0 for two away', () => {
    expect(points('6-10', 5)).toBe(3);
    expect(points('6-10', 11)).toBe(3);
    expect(points('0-5', 11)).toBe(0);
    expect(points('11+', 5)).toBe(0);
  });
});

describe('demo match script', () => {
  const group = key => Object.values(Object.groupBy(SCRIPT, key));
  it('never has more than 6 legal balls in an over', () => {
    for (const over of group(b => `${b.innings}-${b.over_no}`))
      expect(over.filter(b => b.legal).length).toBeLessThanOrEqual(6);
  });
  it('has at most 10 wickets and 20 overs in an innings', () => {
    for (const innings of group(b => b.innings)) {
      expect(innings.filter(b => b.wicket).length).toBeLessThanOrEqual(10);
      expect(Math.max(...innings.map(b => b.over_no))).toBeLessThanOrEqual(20);
    }
  });
});
