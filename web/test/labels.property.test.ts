// Property-based tests (Track D). Generated deterministically and offline.
// COMPLEMENTS the held-out checker; does not replace it.
//
// Feature-flag wrapping: this fixture is a standalone, offline benchmark app
// with no LaunchDarkly SDK configured in web/ (no `launchdarkly-react-client-sdk`
// dependency), so per the fail-open rule these property tests run
// unconditionally rather than being gated by
// `factory-verification-first-b-f-track-d-property-based-tests`.

import { describe, expect, it } from "vitest";
import { parseLabels } from "../src/labels";

function gen(i: number): number {
  return (i * 2654435761) >>> 0;
}

// Deterministic pseudo-random token/separator generator used to build raw
// comma-separated label strings, including ones with extra whitespace,
// empty segments, and repeated commas.
const WORDS = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta"];
const PADS = ["", " ", "  ", "\t"];

function genRawLabelsString(i: number): { raw: string; expected: string[] } {
  const count = gen(i) % 5; // 0..4 non-empty label tokens
  const expected: string[] = [];
  const parts: string[] = [];
  for (let j = 0; j < count; j += 1) {
    const word = WORDS[gen(i + j + 1) % WORDS.length];
    expected.push(word);
    const leftPad = PADS[gen(i + j + 2) % PADS.length];
    const rightPad = PADS[gen(i + j + 3) % PADS.length];
    parts.push(`${leftPad}${word}${rightPad}`);
  }
  // Randomly sprinkle extra empty segments (double commas / leading /
  // trailing commas) which must be dropped by parseLabels.
  const extraEmpties = gen(i + 99) % 3;
  for (let k = 0; k < extraEmpties; k += 1) {
    const pos = gen(i + k + 50) % (parts.length + 1);
    parts.splice(pos, 0, PADS[gen(i + k + 60) % PADS.length]);
  }
  return { raw: parts.join(","), expected };
}

describe("property: parseLabels", () => {
  it("never returns empty or whitespace-only entries for any generated input", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const { raw } = genRawLabelsString(i);
      const result = parseLabels(raw);
      const hasBadEntry = result.some((entry) => entry.trim().length === 0);
      if (hasBadEntry) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("extracts exactly the generated non-empty, trimmed tokens in order", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const { raw, expected } = genRawLabelsString(i);
      const result = parseLabels(raw);
      if (JSON.stringify(result) !== JSON.stringify(expected)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("is idempotent: re-joining and re-parsing the output yields the same array", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const { raw } = genRawLabelsString(i);
      const once = parseLabels(raw);
      const twice = parseLabels(once.join(","));
      if (JSON.stringify(once) !== JSON.stringify(twice)) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("every emitted entry is an exact substring of the original raw input", () => {
    let counterexample: number | null = null;
    for (let i = 0; i < 256; i += 1) {
      const { raw } = genRawLabelsString(i);
      const result = parseLabels(raw);
      const allSubstrings = result.every((entry) => raw.includes(entry));
      if (!allSubstrings) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("the empty string and comma/whitespace-only strings always parse to []", () => {
    let counterexample: number | null = null;
    const blankInputs = ["", " ", ",", ",,,", "   ,  ,\t,  "];
    for (let i = 0; i < blankInputs.length; i += 1) {
      const result = parseLabels(blankInputs[i]);
      if (result.length !== 0) {
        counterexample = i;
        break;
      }
    }
    expect(counterexample).toBeNull();
  });

  it("matches the documented example: 'a, b,, c ' -> ['a','b','c']", () => {
    expect(parseLabels("a, b,, c ")).toEqual(["a", "b", "c"]);
  });
});
