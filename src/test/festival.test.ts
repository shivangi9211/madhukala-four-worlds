import { describe, expect, it } from 'vitest';
import { worlds } from '@/components/festival/data';

describe('Festival worlds', () => {
  it('includes exactly the four requested art forms', () => {
    expect(worlds.map(world => world.name)).toEqual(['MUSIC', 'DANCE', 'FASHION', 'DRAMA']);
  });
});