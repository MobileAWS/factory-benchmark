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
                while best > 0
                    && decode_duration(&format_duration(best / 2)) != Some(best / 2)
                {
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
}