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
/// Surrounding whitespace is trimmed before parsing. The input must be a
/// sequence of one or more `<number><unit>` tokens separated by whitespace,
/// where `unit` is `d` (days, 1440 minutes), `h` (hours, 60 minutes), or `m`
/// (minutes). Returns `None` for an empty string (after trim), an
/// unknown/missing unit, a token with no leading number (e.g. `"h"`), or a
/// bare number with no unit (e.g. `"45"`).
pub fn parse_duration(input: &str) -> Option<u64> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return None;
    }

    let mut total = 0u64;
    let mut saw_token = false;
    for token in trimmed.split_whitespace() {
        let unit_start = token.find(|c: char| !c.is_ascii_digit())?;
        if unit_start == 0 {
            // No leading number (e.g. "h").
            return None;
        }
        let (amount, unit) = token.split_at(unit_start);
        let amount: u64 = amount.parse().ok()?;
        let minutes_per_unit = match unit {
            "d" => 1440,
            "h" => 60,
            "m" => 1,
            _ => return None,
        };
        total = total.checked_add(amount.checked_mul(minutes_per_unit)?)?;
        saw_token = true;
    }

    if saw_token {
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
    fn parses_example_durations() {
        assert_eq!(parse_duration("45m"), Some(45));
        assert_eq!(parse_duration("2h"), Some(120));
        assert_eq!(parse_duration("1h 30m"), Some(90));
        assert_eq!(parse_duration("1d 2h"), Some(1560));
    }

    #[test]
    fn trims_surrounding_whitespace() {
        assert_eq!(parse_duration("  2h  "), Some(120));
        assert_eq!(parse_duration("  1h 30m  "), Some(90));
    }

    #[test]
    fn rejects_malformed_input() {
        assert_eq!(parse_duration(""), None);
        assert_eq!(parse_duration("   "), None);
        assert_eq!(parse_duration("5x"), None);
        assert_eq!(parse_duration("h"), None);
        assert_eq!(parse_duration("45"), None);
    }

    #[test]
    fn round_trips_through_format_duration() {
        for minutes in [0u64, 45, 60, 90, 1_500] {
            assert_eq!(parse_duration(&format_duration(minutes)), Some(minutes));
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

    // --- parse_duration property tests ---
    //
    // Feature-flag wrapping: this fixture is a standalone, offline benchmark
    // crate with no LaunchDarkly SDK configured, so per the fail-open rule
    // these property tests run unconditionally rather than being gated by
    // `factory-verification-first-b-f-track-d-property-based-tests`.

    #[test]
    fn property_parse_duration_round_trip_with_format_duration() {
        // invariant: parse_duration(format_duration(m)) == Some(m)
        fn holds(minutes: u64) -> bool {
            parse_duration(&format_duration(minutes)) == Some(minutes)
        }
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let minutes = gen(input) % 100_000;
            if !holds(minutes) {
                let mut best = minutes;
                while best > 0 && !holds(best / 2) {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration round-trip failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_is_idempotent_on_canonical_form() {
        // invariant: once a duration is round-tripped through
        // format_duration, re-parsing and re-formatting it again yields the
        // same canonical string (f(f(x)) == f(x) for the parse/format pair).
        fn canonical(minutes: u64) -> Option<String> {
            parse_duration(&format_duration(minutes)).map(format_duration)
        }
        fn holds(minutes: u64) -> bool {
            match canonical(minutes) {
                Some(once) => match parse_duration(&once).map(format_duration) {
                    Some(twice) => once == twice,
                    None => false,
                },
                None => false,
            }
        }
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let minutes = gen(input) % 100_000;
            if !holds(minutes) {
                let mut best = minutes;
                while best > 0 && !holds(best / 2) {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration idempotence failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_token_order_is_commutative() {
        // invariant: for two-token "<d> <h>"-style inputs, swapping the
        // order of the tokens yields the same total, since each token's
        // contribution is independent of position.
        fn holds(days: u64, hours: u64) -> bool {
            let forward = format!("{days}d {hours}h");
            let backward = format!("{hours}h {days}d");
            parse_duration(&forward) == parse_duration(&backward)
        }
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let days = gen(input) % 1_000;
            let hours = gen(input + 1) % 1_000;
            if !holds(days, hours) {
                let mut best = days;
                while best > 0 && !holds(best / 2, hours) {
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration commutativity failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_never_panics_on_arbitrary_strings() {
        // invariant: parse_duration never panics for arbitrary generated
        // byte sequences coerced into strings (valid UTF-8 subset).
        fn holds(seed: u64) -> bool {
            let chars = ['1', '2', 'd', 'h', 'm', ' ', 'x', '0'];
            let s: String = (0..8)
                .map(|i| chars[((seed >> (i * 3)) as usize) % chars.len()])
                .collect();
            let _ = parse_duration(&s);
            true
        }
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let seed = gen(input);
            if !holds(seed) {
                counterexample = Some(seed);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration panicked on input {:?}",
            counterexample
        );
    }
}
