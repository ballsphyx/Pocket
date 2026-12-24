//! Turns the form's values into an account that follows every rule in data-model.md.

use super::model::{Account, AccountChanges, AccountDetails, AccountEdit, AccountInput};
use crate::error::{CommandError, Field, FieldError, keep_valid};
use crate::pesos::{PesosError, parse_signed_pesos};

const MAX_NAME_CHARACTERS: usize = 50;
/// The most that users can enter. Entries can still bring a balance above it.
const MAX_BALANCE_CENTAVOS: i64 = 99_999_999_999;

/// Checks both values against the saved `accounts` and the other rules, and either returns the new account
/// or reports each invalid field once.
pub fn validate_account_input(
    input: &AccountInput,
    accounts: &[Account],
) -> Result<AccountDetails, CommandError> {
    let mut errors = Vec::new();
    check_details(&mut errors, input, accounts, None)
        .ok_or(CommandError::Validation { fields: errors })
}

/// Checks the values of the account with the given ID in the same way, and also its balance. The account can
/// keep its own name.
pub fn validate_account_edit(
    edit: &AccountEdit,
    accounts: &[Account],
    id: i64,
) -> Result<AccountChanges, CommandError> {
    let mut errors = Vec::new();
    let details = check_details(&mut errors, &edit.account, accounts, Some(id));
    let new_balance_centavos = keep_valid(
        &mut errors,
        Field::AccountBalance,
        parse_new_balance(&edit.balance, edit.shown_balance_centavos),
    );

    match (details, new_balance_centavos) {
        (Some(details), Some(new_balance_centavos)) => Ok(AccountChanges {
            details,
            new_balance_centavos,
        }),
        _ => Err(CommandError::Validation { fields: errors }),
    }
}

/// `edited_id` is the ID of the account that these values are for, unless it is new.
fn check_details(
    errors: &mut Vec<FieldError>,
    input: &AccountInput,
    accounts: &[Account],
    edited_id: Option<i64>,
) -> Option<AccountDetails> {
    let mut other_accounts = accounts
        .iter()
        .filter(|account| Some(account.id) != edited_id);
    let name = keep_valid(
        errors,
        Field::Name,
        parse_name(&input.name, &mut other_accounts),
    );
    let account_type = keep_valid(
        errors,
        Field::AccountType,
        input.account_type.ok_or("Choose a type."),
    );
    name.zip(account_type)
        .map(|(name, account_type)| AccountDetails { name, account_type })
}

/// Reads the balance of an edited account, or none if it is still the amount that the form showed. That one is
/// always accepted, so that an account whose balance is negative can still get another name.
fn parse_new_balance(text: &str, shown_balance_centavos: i64) -> Result<Option<i64>, &'static str> {
    match parse_signed_pesos(text) {
        Err(PesosError::Missing) => Err("Enter a balance."),
        Err(PesosError::WrongFormat) => {
            Err("Enter a balance with only digits and up to two decimal places, such as 1,250.50.")
        }
        Ok(centavos) if centavos == shown_balance_centavos => Ok(None),
        Ok(..=-1) => Err("The balance cannot be negative. Enter ₱0.00 or more."),
        Ok(centavos @ 0..=MAX_BALANCE_CENTAVOS) => Ok(Some(centavos)),
        Ok(_) => Err("Enter a balance of ₱999,999,999.99 or less."),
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
        match validate_account_input(input, accounts) {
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
            validate_account_input(&named("GCash"), &[]),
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
                validate_account_input(&named(name), &[]).map(|details| details.name),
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
            let edit = AccountEdit {
                account: named(name),
                ..edit_balance("0", 0)
            };
            validate_account_edit(&edit, &accounts, 1).map(|changes| changes.details.name)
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

    fn edit_balance(balance: &str, shown_balance_centavos: i64) -> AccountEdit {
        AccountEdit {
            account: named("GCash"),
            balance: balance.to_owned(),
            shown_balance_centavos,
        }
    }

    /// Checks an edit of the account "GCash", and returns the balance to save or the messages.
    fn check_edit(edit: &AccountEdit) -> Result<Option<i64>, Vec<(Field, String)>> {
        match validate_account_edit(edit, &[saved(1, "GCash")], 1) {
            Ok(changes) => Ok(changes.new_balance_centavos),
            Err(CommandError::Validation { fields }) => Err(fields
                .into_iter()
                .map(|error| (error.field, error.message))
                .collect()),
            Err(other) => panic!("expected a validation error, got {other:?}"),
        }
    }

    const NEGATIVE: &str = "The balance cannot be negative. Enter ₱0.00 or more.";
    const TOO_LARGE: &str = "Enter a balance of ₱999,999,999.99 or less.";

    #[test]
    fn a_balance_can_be_changed_to_nothing_or_up_to_the_highest() {
        for (balance, centavos) in [
            ("0", 0),
            ("0.01", 1),
            (" 1,250.5 ", 125_050),
            ("999,999,999.99", 99_999_999_999),
        ] {
            assert_eq!(
                check_edit(&edit_balance(balance, 50_000)),
                Ok(Some(centavos)),
                "{balance:?}"
            );
        }
    }

    #[test]
    fn a_balance_that_cannot_be_saved_says_how_to_fix_it() {
        const WRONG_FORMAT: &str =
            "Enter a balance with only digits and up to two decimal places, such as 1,250.50.";
        for (balance, message) in [
            ("", "Enter a balance."),
            ("  ", "Enter a balance."),
            ("-50", NEGATIVE),
            ("-0.01", NEGATIVE),
            ("12.505", WRONG_FORMAT),
            ("abc", WRONG_FORMAT),
            ("-", WRONG_FORMAT),
            ("20,00", WRONG_FORMAT),
            ("1,000,000,000", TOO_LARGE),
            ("99999999999999999999999999", TOO_LARGE),
        ] {
            assert_eq!(
                check_edit(&edit_balance(balance, 50_000)),
                Err(vec![(Field::AccountBalance, message.to_owned())]),
                "{balance:?}"
            );
        }
    }

    #[test]
    fn the_same_amount_in_another_form_is_not_a_change() {
        for (balance, shown) in [
            ("500.00", 50_000),
            ("500", 50_000),
            ("1000.5", 100_050),
            ("0", 0),
            ("-0", 0),
        ] {
            assert_eq!(
                check_edit(&edit_balance(balance, shown)),
                Ok(None),
                "{balance:?}"
            );
        }
    }

    #[test]
    fn an_unchanged_balance_is_accepted_whatever_it_is() {
        assert_eq!(check_edit(&edit_balance("-30.00", -3_000)), Ok(None));
        assert_eq!(
            check_edit(&edit_balance("1,000,000,000.00", 100_000_000_000)),
            Ok(None)
        );

        for (balance, shown, message) in [
            ("-29.99", -3_000, NEGATIVE),
            ("999,999,999,999.99", 100_000_000_000, TOO_LARGE),
        ] {
            assert_eq!(
                check_edit(&edit_balance(balance, shown)),
                Err(vec![(Field::AccountBalance, message.to_owned())])
            );
        }
    }

    #[test]
    fn a_wrong_balance_is_reported_together_with_the_name_and_type() {
        let edit = AccountEdit {
            account: AccountInput {
                name: String::new(),
                account_type: None,
            },
            ..edit_balance("-1", 0)
        };

        assert_eq!(
            check_edit(&edit),
            Err(vec![
                (Field::Name, "Enter a name.".to_owned()),
                (Field::AccountType, "Choose a type.".to_owned()),
                (Field::AccountBalance, NEGATIVE.to_owned()),
            ])
        );
    }
}
