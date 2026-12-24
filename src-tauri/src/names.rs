//! Reading names, for accounts and budgets alike.

const MAX_NAME_CHARACTERS: usize = 50;

/// Reads a name as one line with single spaces, or says how to fix it.
pub fn parse_name(text: &str) -> Result<String, &'static str> {
    let name = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        return Err("Enter a name.");
    }
    if name.chars().count() > MAX_NAME_CHARACTERS {
        return Err("Shorten the name to 50 characters or fewer.");
    }
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_becomes_one_line_with_single_spaces() {
        for text in ["Christmas trip", "  Christmas \n\t trip  "] {
            assert_eq!(parse_name(text), Ok("Christmas trip".to_owned()));
        }
    }

    #[test]
    fn a_name_has_1_to_50_characters() {
        for text in ["", " \n "] {
            assert_eq!(parse_name(text), Err("Enter a name."));
        }
        for longest in ["a".repeat(50), "🎄".repeat(50)] {
            assert_eq!(parse_name(&longest), Ok(longest.clone()));
            assert_eq!(
                parse_name(&format!("{longest}a")),
                Err("Shorten the name to 50 characters or fewer.")
            );
        }
    }
}
