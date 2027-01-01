import { describe, expect, it } from 'vitest';
import { LOC, VILLAGES, villageAt, wardOf, inRiver, HAMLETS, distToRoad } from '../src/data/map';

describe('Nijampur Union map', () => {
  it('has the 11 requested villages with unique names', () => {
    const names = VILLAGES.map((v) => v.en);
    expect(names).toEqual(['Islampur', 'Dogachi', 'Hatbakoil', 'Amritapur', 'Durgapur', 'Boro Bakoil', 'Gosaipur', 'Jagdoil', 'Nijampur', 'Laksmipur', 'Kendua']);
    expect(new Set(VILLAGES.map((v) => v.bn)).size).toBe(11);
  });

  it("Rahim's home is in Nijampur village, Ward 9", () => {
    expect(wardOf(...LOC.rahimHouse)).toBe(9);
    expect(villageAt(...LOC.rahimHouse).id).toBe('nijampur');
  });

  it('every village sits in its own ward, on dry land, reachable by road', () => {
    for (const v of VILLAGES) {
      expect(wardOf(v.at[0], v.at[1])).toBe(v.ward);
      expect(inRiver(v.at[0], v.at[1], 10)).toBe(false);
    }
    for (const h of HAMLETS) expect(distToRoad(h[0], h[1])).toBeLessThan(1);
  });
});
