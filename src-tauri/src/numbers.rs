//! Reading whole numbers, for amounts and counts alike.

/// Reads a whole number, such as 1,250. One that is too large gives the largest one there is.
pub fn parse_whole_number(text: &str) -> Option<u32> {
    let text = text.trim();
    is_whole_number(text).then(|| text.replace(',', "").parse().unwrap_or(u32::MAX))
}

/// Whether the text is all digits, with commas either absent or between every three digits.
pub fn is_whole_number(text: &str) -> bool {
    match text.split_once(',') {
        None => is_digits(text),
        Some((first_group, other_groups)) => {
            is_digits(first_group)
                && first_group.len() <= 3
                && other_groups
                    .split(',')
                    .all(|group| is_digits(group) && group.len() == 3)
        }
    }
}

pub fn is_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_whole_number_has_only_digits_and_commas_between_every_three() {
        for (text, expected) in [
            ("0", Some(0)),
            (" 12 ", Some(12)),
            ("007", Some(7)),
            ("3,650", Some(3_650)),
            ("1,234,567", Some(1_234_567)),
            ("99999999999", Some(u32::MAX)),
            ("", None),
            ("-1", None),
            ("+1", None),
            ("1.0", None),
            ("36,50", None),
            ("3650,", None),
            ("1 000", None),
            ("\u{0661}", None),
        ] {
            assert_eq!(parse_whole_number(text), expected, "{text:?}");
        }
    }
}
