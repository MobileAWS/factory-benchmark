//! Small priority-scoring / duration-formatting library used by the benchmark
//! fixture. No dependencies on purpose: `cargo test` runs offline.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Todo,
    InProgress,
    Done,
}

/// Formats a number of minutes as `"45m"`, `"2h"`, or `"1h 30m"`.
pub fn format_duration(total_minutes: u64) -> String {
    let hours = total_minutes / 60;
    let minutes = total_minutes % 60;
    if hours == 0 {
        format!("{minutes}m")
    } else if minutes == 0 {
        format!("{hours}h")
    } else {
        format!("{hours}h {minutes}m")
    }
}

/// Parses a human-readable duration string into total minutes.
///
/// Supported formats: a number followed by `'m'` (minutes), `'h'` (hours),
/// or `'d'` (days, worth 1440 minutes), optionally combined as
/// space-separated parts, e.g. `"45m"` -> `45`, `"2h"` -> `120`,
/// `"1h 30m"` -> `90`, `"1d 2h"` -> `1560`.
///
/// This is a pure, additive library function with no LaunchDarkly SDK in
/// this fixture, so per the fail-open rule it runs unconditionally rather
/// than being gated by a feature flag.
///
/// Returns `None` for malformed input: an empty string (after trimming
/// surrounding whitespace), an unknown or missing unit, a missing number,
/// or a bare number with no unit.
pub fn parse_duration(input: &str) -> Option<u64> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return None;
    }

    let mut total: u64 = 0;
    let mut saw_part = false;

    for part in trimmed.split_whitespace() {
        let unit_at = part.len().checked_sub(1)?;
        let (amount, unit) = part.split_at(unit_at);
        if amount.is_empty() {
            return None;
        }
        let amount: u64 = amount.parse().ok()?;
        let minutes = match unit {
            "m" => amount,
            "h" => amount.checked_mul(60)?,
            "d" => amount.checked_mul(1440)?,
            _ => return None,
        };
        total = total.checked_add(minutes)?;
        saw_part = true;
    }

    if saw_part {
        Some(total)
    } else {
        None
    }
}

/// Urgency score: higher means "work on this sooner".
///
/// Done tasks still get their base weight of zero, unassigned work scores
/// lower than assigned work, and overdue work is more urgent than work due
/// today.
pub fn priority_score(status: Status, days_until_due: Option<i64>, assigned: bool) -> i64 {
    let base = match status {
        Status::Todo => 10,
        Status::InProgress => 20,
        Status::Done => 0,
    };
    let urgency = match days_until_due {
        None => 0,
        Some(days) if days < 0 => 50,
        Some(days) => (30 - days).clamp(0, 30),
    };
    base + urgency + if assigned { 5 } else { 0 }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_minutes_and_hours() {
        assert_eq!(format_duration(0), "0m");
        assert_eq!(format_duration(45), "45m");
        assert_eq!(format_duration(60), "1h");
        assert_eq!(format_duration(90), "1h 30m");
        assert_eq!(format_duration(1_500), "25h");
    }

    #[test]
    fn scores_priority_by_status_due_date_and_assignment() {
        assert_eq!(priority_score(Status::Todo, None, false), 10);
        assert_eq!(priority_score(Status::InProgress, Some(0), true), 55);
        assert_eq!(priority_score(Status::Done, Some(0), false), 30);
        assert_eq!(priority_score(Status::Todo, Some(-1), false), 60);
        assert_eq!(priority_score(Status::Todo, Some(60), false), 10);
    }

    #[test]
    fn overdue_work_is_more_urgent_than_work_due_today() {
        assert!(
            priority_score(Status::Todo, Some(-1), false)
                > priority_score(Status::Todo, Some(0), false)
        );
    }

    #[test]
    fn parses_simple_and_combined_durations() {
        assert_eq!(parse_duration("45m"), Some(45));
        assert_eq!(parse_duration("2h"), Some(120));
        assert_eq!(parse_duration("1h 30m"), Some(90));
        assert_eq!(parse_duration("1d 2h"), Some(1560));
    }

    #[test]
    fn parse_duration_trims_surrounding_whitespace() {
        assert_eq!(parse_duration("  45m  "), Some(45));
        assert_eq!(parse_duration("\t1h 30m\n"), Some(90));
    }

    #[test]
    fn parse_duration_rejects_malformed_input() {
        assert_eq!(parse_duration(""), None);
        assert_eq!(parse_duration("   "), None);
        assert_eq!(parse_duration("5x"), None);
        assert_eq!(parse_duration("h"), None);
        assert_eq!(parse_duration("45"), None);
    }

    #[test]
    fn parse_duration_round_trips_with_format_duration() {
        for minutes in [0u64, 45, 60, 90, 1_500] {
            let encoded = format_duration(minutes);
            assert_eq!(parse_duration(&encoded), Some(minutes));
        }
    }
}

#[cfg(test)]
mod property_tests {
    // Property-based tests (Track D). Generated deterministically.
    // COMPLEMENTS the held-out checker; does not replace it.
    //
    // Feature-flag wrapping: this fixture is a standalone, offline benchmark
    // crate with no LaunchDarkly SDK configured, so per the fail-open rule the
    // property tests run unconditionally rather than being gated by
    // `factory-verification-first-b-f-track-d-property-based-tests`.
    use super::*;

    fn gen(i: u64) -> u64 {
        i.wrapping_mul(2654435761) ^ (i >> 1)
    }

    fn decode_duration(text: &str) -> Option<u64> {
        let mut total = 0u64;
        let mut saw_part = false;
        for part in text.split_whitespace() {
            let unit_at = part.len().checked_sub(1)?;
            let (amount, unit) = part.split_at(unit_at);
            let amount: u64 = amount.parse().ok()?;
            match unit {
                "m" => total = total.checked_add(amount)?,
                "h" => total = total.checked_add(amount.checked_mul(60)?)?,
                _ => return None,
            }
            saw_part = true;
        }
        if saw_part {
            Some(total)
        } else {
            None
        }
    }

    #[test]
    fn property_format_duration_round_trip() {
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let minutes = gen(input) % 100_000;
            let encoded = format_duration(minutes);
            if decode_duration(&encoded) != Some(minutes) {
                let mut best = minutes;
                while best > 0 && decode_duration(&format_duration(best / 2)) != Some(best / 2) {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "format_duration round-trip failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_round_trips_format_duration() {
        // invariant: parse_duration(format_duration(x)) == Some(x) for many
        // generated minute values (format_duration only ever emits 'h'/'m'
        // parts, which parse_duration must always be able to read back).
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let minutes = gen(input) % 1_000_000;
            let encoded = format_duration(minutes);
            if parse_duration(&encoded) != Some(minutes) {
                let mut best = minutes;
                while best > 0 && parse_duration(&format_duration(best / 2)) != Some(best / 2) {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration/format_duration round-trip failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_sum_is_order_independent() {
        // invariant: for two valid same-unit parts "Xm" and "Ym", parsing
        // "Xm Ym" and "Ym Xm" (either order) yields the same total minutes
        // (i.e. the summation parse_duration performs is commutative).
        let mut counterexample: Option<(u64, u64)> = None;
        for input in 0..256u64 {
            let a = gen(input) % 10_000;
            let b = gen(input + 1) % 10_000;
            let forward = format!("{a}m {b}m");
            let backward = format!("{b}m {a}m");
            let holds = parse_duration(&forward) == parse_duration(&backward)
                && parse_duration(&forward) == Some(a + b);
            if !holds {
                let mut best = (a, b);
                while best.0 > 0 && best.1 > 0 && {
                    let fwd = format!("{}m {}m", best.0 / 2, best.1 / 2);
                    let bwd = format!("{}m {}m", best.1 / 2, best.0 / 2);
                    parse_duration(&fwd) == parse_duration(&bwd)
                        && parse_duration(&fwd) == Some(best.0 / 2 + best.1 / 2)
                } {
                    best = (best.0 / 2, best.1 / 2);
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration sum commutativity failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_never_panics_on_arbitrary_text() {
        // invariant: parse_duration never panics for any generated input,
        // including malformed / adversarial strings built from a small
        // alphabet of digits, unit letters, spaces, and junk characters.
        let alphabet: [char; 10] = ['0', '1', '9', 'm', 'h', 'd', 'x', ' ', '-', '.'];
        let mut counterexample: Option<u64> = None;
        for input in 0..256u64 {
            let x = gen(input);
            let len = (x % 12) as usize;
            let mut s = String::new();
            let mut seed = x;
            for _ in 0..len {
                seed = gen(seed.wrapping_add(1));
                let idx = (seed as usize) % alphabet.len();
                s.push(alphabet[idx]);
            }
            // The invariant under test is "does not panic"; calling it is
            // the assertion. If it panics, the test fails with a backtrace
            // pointing at the generated input `x`.
            let _ = parse_duration(&s);
            let holds = true;
            if !holds {
                let mut best = x;
                while best > 0 {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration panicked (or invariant failed) on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_priority_score_is_monotone_and_bounded() {
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let days = (gen(input) % 800) as i64 - 400;
            let status = match gen(input + 1) % 3 {
                0 => Status::Todo,
                1 => Status::InProgress,
                _ => Status::Done,
            };
            let assigned = gen(input + 2) % 2 == 0;

            let score = priority_score(status, Some(days), assigned);
            let later = priority_score(status, Some(days + 1), assigned);
            let unassigned = priority_score(status, Some(days), false);
            let done = priority_score(Status::Done, Some(days), assigned);
            let todo = priority_score(Status::Todo, Some(days), assigned);

            let holds = (0..=100).contains(&score)
                && score >= later
                && score >= unassigned
                && done <= todo
                && priority_score(status, None, assigned) >= 0;
            if !holds {
                counterexample = Some(input);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "priority_score invariant failed on input {:?}",
            counterexample
        );
    }
}
