//! Turns the form's values into an account that follows every rule in data-model.md.

use super::model::{Account, AccountDetails, AccountInput};
use crate::error::{CommandError, Field, keep_valid};

const MAX_NAME_CHARACTERS: usize = 50;

/// Checks both values against the saved `accounts` and the other rules, and either returns the account
/// or reports each invalid field once.
///
/// For an edit, `edited_id` is the ID of the account, which can keep its own name.
pub fn validate_account_input(
    input: &AccountInput,
    accounts: &[Account],
    edited_id: Option<i64>,
) -> Result<AccountDetails, CommandError> {
    let mut errors = Vec::new();
    let mut other_accounts = accounts
        .iter()
        .filter(|account| Some(account.id) != edited_id);
    let name = keep_valid(
        &mut errors,
        Field::Name,
        parse_name(&input.name, &mut other_accounts),
    );
    let account_type = keep_valid(
        &mut errors,
        Field::AccountType,
        input.account_type.ok_or("Choose a type."),
    );

    match (name, account_type) {
        (Some(name), Some(account_type)) => Ok(AccountDetails { name, account_type }),
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// Reads a name as one line with single spaces, which no other account may have.
fn parse_name<'a>(
    text: &str,
    other_accounts: &mut impl Iterator<Item = &'a Account>,
) -> Result<String, String> {
    let name = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        return Err("Enter a name.".to_owned());
    }
    if name.chars().count() > MAX_NAME_CHARACTERS {
        return Err("Shorten the name to 50 characters or fewer.".to_owned());
    }
    let name_key = make_name_key(&name);
    match other_accounts.find(|account| make_name_key(&account.name) == name_key) {
        Some(Account { name: taken, .. }) => Err(format!(
            "You already have an account named {taken}. Choose another name."
        )),
        None => Ok(name),
    }
}

/// What makes two names the same: everything except upper and lower case.
pub fn make_name_key(name: &str) -> String {
    name.to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::model::AccountType;
    use crate::error::FieldError;

    fn saved(id: i64, name: &str) -> Account {
        Account {
            id,
            name: name.to_owned(),
            account_type: AccountType::Cash,
            balance_centavos: 0,
            in_use_message: None,
            empty_message: None,
        }
    }

    fn named(name: &str) -> AccountInput {
        AccountInput {
            name: name.to_owned(),
            account_type: Some(AccountType::EWallet),
        }
    }

    /// The message for each invalid field, in the order reported.
    fn messages_for(input: &AccountInput, accounts: &[Account]) -> Vec<(Field, String)> {
        match validate_account_input(input, accounts, None) {
            Err(CommandError::Validation { fields }) => fields
                .into_iter()
                .map(|error| (error.field, error.message))
                .collect(),
            Err(other) => panic!("expected a validation error, got {other:?}"),
            Ok(_) => Vec::new(),
        }
    }

    fn assert_rejects_name(name: &str, accounts: &[Account], message: &str) {
        assert_eq!(
            messages_for(&named(name), accounts),
            [(Field::Name, message.to_owned())],
            "{name:?}"
        );
    }

    #[test]
    fn keeps_a_name_and_type() {
        assert_eq!(
            validate_account_input(&named("GCash"), &[], None),
            Ok(AccountDetails {
                name: "GCash".to_owned(),
                account_type: AccountType::EWallet,
            })
        );
    }

    #[test]
    fn a_name_that_is_empty_or_only_spaces_is_missing() {
        for name in ["", " ", " \n\t "] {
            assert_rejects_name(name, &[], "Enter a name.");
        }
    }

    #[test]
    fn a_name_becomes_one_line_with_single_spaces() {
        for (name, expected) in [
            ("  GCash ", "GCash"),
            ("BPI  Savings", "BPI Savings"),
            ("BPI\r\nSavings", "BPI Savings"),
            ("\tBPI \n Savings\n", "BPI Savings"),
        ] {
            assert_eq!(
                validate_account_input(&named(name), &[], None).map(|details| details.name),
                Ok(expected.to_owned()),
                "{name:?}"
            );
        }
    }

    #[test]
    fn counts_each_character_of_a_name_once() {
        // Each of these is one character, but takes up to four bytes
        for character in ["a", "ñ", "🍚"] {
            let longest = format!("  {}  ", character.repeat(50));

            assert_eq!(messages_for(&named(&longest), &[]), [], "{character:?}");
            assert_rejects_name(
                &character.repeat(51),
                &[],
                "Shorten the name to 50 characters or fewer.",
            );
        }
    }

    #[test]
    fn a_name_can_be_used_only_once_whatever_its_case_and_spaces() {
        let accounts = [saved(1, "GCash"), saved(2, "BPI")];
        assert_rejects_name(
            " gcash ",
            &accounts,
            "You already have an account named GCash. Choose another name.",
        );
        assert_rejects_name(
            "GCASH",
            &accounts,
            "You already have an account named GCash. Choose another name.",
        );

        assert_rejects_name(
            "piña",
            &[saved(1, "PIÑA")],
            "You already have an account named PIÑA. Choose another name.",
        );
        assert_eq!(messages_for(&named("pina"), &[saved(1, "PIÑA")]), []);
    }

    #[test]
    fn an_edited_account_can_keep_its_name_but_not_take_another() {
        let accounts = [saved(1, "GCash"), saved(2, "BPI")];
        let validate_edit = |name| {
            validate_account_input(&named(name), &accounts, Some(1)).map(|edited| edited.name)
        };

        for name in ["GCash", "gcash", "GCASH", "Maya"] {
            assert_eq!(validate_edit(name), Ok(name.to_owned()));
        }
        assert_eq!(
            validate_edit("bpi"),
            Err(CommandError::Validation {
                fields: vec![FieldError {
                    field: Field::Name,
                    message: "You already have an account named BPI. Choose another name."
                        .to_owned(),
                }]
            })
        );
    }

    #[test]
    fn reports_a_missing_type_together_with_the_name() {
        let input = AccountInput {
            name: String::new(),
            account_type: None,
        };

        assert_eq!(
            messages_for(&input, &[]),
            [
                (Field::Name, "Enter a name.".to_owned()),
                (Field::AccountType, "Choose a type.".to_owned()),
            ]
        );
    }
}
