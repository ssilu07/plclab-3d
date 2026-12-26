/** Metal/cardboard orders in which no fixed "every second crate" pattern sorts correctly. */
const CRATE_BAGS: boolean[][] = [
  [true, true, false, false],
  [false, false, true, true],
  [true, false, false, true],
  [false, true, true, false],
];

/**
 * Returns a generator of crate types (true = metal). Crates come in shuffled
 * groups of four, two of each kind, so both keep arriving but the order cannot
 * be sorted by counting or timing instead of reading the metal sensor.
 */
export function createCrateSequence(random: () => number = Math.random): () => boolean {
  let bag: boolean[] = [];
  return () => {
    if (bag.length === 0) {
      bag = [...CRATE_BAGS[Math.floor(random() * CRATE_BAGS.length)]];
    }
    return bag.shift()!;
  };
}
