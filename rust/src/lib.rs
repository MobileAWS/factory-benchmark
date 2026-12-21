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

/// Parses human-readable duration strings (e.g. `"1h 30m"`, `"2h"`, `"45m"`,
/// `"1d 2h"`) into total minutes.
///
/// Surrounding whitespace is trimmed before parsing. The input must consist
/// of one or more whitespace-separated components, each a non-negative
/// integer immediately followed by a unit suffix: `d` (1440 minutes), `h`
/// (60 minutes), or `m` (1 minute). Returns `None` for empty/whitespace-only
/// input, an unrecognized unit suffix, a component with a missing or
/// non-numeric amount, or a bare number with no unit.
pub fn parse_duration(input: &str) -> Option<u64> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return None;
    }

    let mut total: u64 = 0;
    let mut saw_part = false;

    for part in trimmed.split_whitespace() {
        // Split off the trailing unit character on a char boundary (not a
        // raw byte offset) so multi-byte UTF-8 suffixes (e.g. "5µ") are
        // rejected as an unrecognized unit instead of panicking on a
        // byte-index that lands inside the character.
        let last_char = part.chars().next_back()?;
        let unit_at = part.len() - last_char.len_utf8();
        let (amount, unit) = part.split_at(unit_at);
        if amount.is_empty() {
            return None;
        }
        let amount: u64 = amount.parse().ok()?;
        let minutes = match unit {
            "d" => amount.checked_mul(1440)?,
            "h" => amount.checked_mul(60)?,
            "m" => amount,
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
        assert_eq!(parse_duration("1d 2h"), Some(1_560));
    }

    #[test]
    fn trims_surrounding_whitespace() {
        assert_eq!(parse_duration("  45m  "), Some(45));
        assert_eq!(parse_duration("\t1h 30m\n"), Some(90));
    }

    #[test]
    fn rejects_malformed_input() {
        assert_eq!(parse_duration(""), None);
        assert_eq!(parse_duration("   "), None);
        assert_eq!(parse_duration("45x"), None);
        assert_eq!(parse_duration("m"), None);
        assert_eq!(parse_duration("45"), None);
        assert_eq!(parse_duration("1h 45"), None);
    }

    #[test]
    fn rejects_multibyte_unit_suffix_without_panicking() {
        // "µ" is a 2-byte UTF-8 character; splitting on a raw byte offset
        // instead of a char boundary would panic here.
        assert_eq!(parse_duration("5µ"), None);
        assert_eq!(parse_duration("1h 5µ"), None);
        assert_eq!(parse_duration("µ"), None);
    }

    #[test]
    fn parse_duration_round_trips_with_format_duration() {
        for minutes in [0u64, 1, 45, 60, 90, 1_500, 1_560, 100_000] {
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
            let last_char = part.chars().next_back()?;
            let unit_at = part.len() - last_char.len_utf8();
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
    fn property_parse_duration_round_trip_with_format_duration() {
        // invariant: parse_duration(format_duration(x)) == Some(x) for all
        // generated minute values x.
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let minutes = gen(input) % 100_000;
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
            "parse_duration round-trip failed on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_never_panics_on_arbitrary_text() {
        // invariant: parse_duration never panics for any generated input,
        // including malformed/garbage text, and always returns a plain
        // Option<u64>.
        let units = ["d", "h", "m", "x", "", " ", "µ"];
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let x = gen(input);
            let amount = x % 1_000_000;
            let unit = units[(x as usize) % units.len()];
            let candidate = format!("{amount}{unit}");
            // Must not panic; result must be a well-formed Option.
            let result = std::panic::catch_unwind(|| parse_duration(&candidate));
            let holds = result.is_ok();
            if !holds {
                let mut best = x;
                while best > 0 {
                    let shrunk = format!("{}{unit}", (best / 2) % 1_000_000);
                    if std::panic::catch_unwind(|| parse_duration(&shrunk)).is_ok() {
                        break;
                    }
                    best /= 2;
                }
                counterexample = Some(best);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration panicked on minimal input {:?}",
            counterexample
        );
    }

    #[test]
    fn property_parse_duration_agrees_with_reference_decoder() {
        // invariant: parse_duration agrees with the independent
        // decode_duration reference implementation on well-formed
        // "<amount><unit>" sequences built only from 'h'/'m' units (the
        // subset decode_duration understands), for many generated inputs.
        let mut counterexample: Option<u64> = None;
        for input in 0..512u64 {
            let x = gen(input);
            let part_count = 1 + (x % 3);
            let mut text = String::new();
            for part_idx in 0..part_count {
                let amount = gen(x + part_idx) % 10_000;
                let unit = if gen(x + part_idx + 1) % 2 == 0 {
                    "h"
                } else {
                    "m"
                };
                if part_idx > 0 {
                    text.push(' ');
                }
                text.push_str(&format!("{amount}{unit}"));
            }
            if parse_duration(&text) != decode_duration(&text) {
                counterexample = Some(input);
                break;
            }
        }
        assert!(
            counterexample.is_none(),
            "parse_duration disagreed with reference decoder on input {:?}",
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
