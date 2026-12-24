//! Reading and writing amounts of money, for entries and balances alike.

/// Why a text is not an amount.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PesosError {
    Missing,
    WrongFormat,
}

/// Reads pesos, such as 1,250.50, as whole centavos, without the rounding that floating point would bring. A
/// number too large for the app gives the largest one there is.
pub fn parse_pesos(text: &str) -> Result<i64, PesosError> {
    let text = text.trim();
    if text.is_empty() {
        return Err(PesosError::Missing);
    }
    parse_digits(text).ok_or(PesosError::WrongFormat)
}

fn parse_digits(text: &str) -> Option<i64> {
    let (pesos, decimals) = text.split_once('.').unwrap_or((text, "00"));
    if !is_whole_number(pesos) || !is_digits(decimals) || decimals.len() > 2 {
        return None;
    }
    // "1,250" and "5" become "125050". With only digits left, parsing fails only on huge numbers
    let digits = format!("{}{decimals:0<2}", pesos.replace(',', ""));
    Some(digits.parse().unwrap_or(i64::MAX))
}

/// Reads pesos like `parse_pesos`, but also with a minus sign.
pub fn parse_signed_pesos(text: &str) -> Result<i64, PesosError> {
    match text.trim().strip_prefix('-') {
        Some(digits) => parse_digits(digits)
            .map(|centavos| -centavos)
            .ok_or(PesosError::WrongFormat),
        None => parse_pesos(text),
    }
}

/// Whether the text is all digits, with commas either absent or between every three digits.
fn is_whole_number(text: &str) -> bool {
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

fn is_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit())
}

/// Writes an amount above zero like the frontend does, such as ₱1,250.50.
pub fn format_pesos(centavos: i64) -> String {
    let pesos = (centavos / 100).to_string();
    let mut text = String::from("₱");
    for (index, digit) in pesos.chars().enumerate() {
        if index > 0 && (pesos.len() - index).is_multiple_of(3) {
            text.push(',');
        }
        text.push(digit);
    }
    format!("{text}.{:02}", centavos % 100)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_pesos_as_centavos() {
        for (text, centavos) in [
            ("0", 0),
            ("0.01", 1),
            ("0.1", 10),
            ("  12.50\t", 1250),
            ("2000.50", 200_050),
            ("1,234,567.89", 123_456_789),
            ("99999999999999999999999999", i64::MAX),
        ] {
            assert_eq!(parse_pesos(text), Ok(centavos), "{text:?}");
        }
    }

    #[test]
    fn says_why_a_text_is_not_an_amount() {
        for text in ["", " \t"] {
            assert_eq!(parse_pesos(text), Err(PesosError::Missing), "{text:?}");
        }
        for text in [
            "-5", "₱5", "12.", ".50", "12.505", "20,00", "1,,000", "1 000", "١٢",
        ] {
            assert_eq!(parse_pesos(text), Err(PesosError::WrongFormat), "{text:?}");
        }
    }

    #[test]
    fn reads_a_minus_sign_only_where_one_is_allowed() {
        for (text, expected) in [
            ("-5", Ok(-500)),
            (" -1,250.50 ", Ok(-125_050)),
            ("-0.00", Ok(0)),
            ("-99999999999999999999999999", Ok(-i64::MAX)),
            ("12.50", Ok(1250)),
            ("", Err(PesosError::Missing)),
            ("-", Err(PesosError::WrongFormat)),
            ("- 5", Err(PesosError::WrongFormat)),
            ("--5", Err(PesosError::WrongFormat)),
            ("+5", Err(PesosError::WrongFormat)),
            ("5-", Err(PesosError::WrongFormat)),
        ] {
            assert_eq!(parse_signed_pesos(text), expected, "{text:?}");
        }
        assert_eq!(parse_pesos("-5"), Err(PesosError::WrongFormat));
    }

    #[test]
    fn writes_centavos_with_commas() {
        for (centavos, text) in [
            (1, "₱0.01"),
            (99_999, "₱999.99"),
            (100_000, "₱1,000.00"),
            (123_456_705, "₱1,234,567.05"),
        ] {
            assert_eq!(format_pesos(centavos), text);
        }
    }
}
