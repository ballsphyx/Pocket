use serde::Serialize;

/// Why a command failed, in the form the frontend receives.
#[derive(Debug, PartialEq, Eq, Serialize, thiserror::Error)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CommandError {
    #[error("some values are not valid")]
    Validation { fields: Vec<FieldError> },
    #[error("{message}")]
    NotFound { message: String },
    #[error("{message}")]
    InUse { message: String },
    #[error("{message}")]
    Storage { message: String },
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct FieldError {
    pub field: Field,
    /// The row of the planned expense that this is about, from 0. Other fields have none.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub index: Option<usize>,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Field {
    EntryType,
    Amount,
    /// The amount, when the account has less than that.
    Balance,
    Category,
    Account,
    ToAccount,
    Note,
    DateTime,
    Name,
    AccountType,
    /// The balance of an edited account.
    AccountBalance,
    StartDate,
    EndDate,
    ExpectedIncome,
    /// All planned expenses of a budget together.
    PlannedExpenses,
    /// The category and amount of one of them.
    PlannedCategory,
    PlannedAmount,
    /// The date of a personal loan or a payment.
    Date,
    PaymentCount,
    PaidBeforeCount,
    NextDueDate,
}

impl From<rusqlite::Error> for CommandError {
    /// Leaves out the cause, because it can contain file paths, SQL, or saved values.
    fn from(_: rusqlite::Error) -> Self {
        Self::Storage {
            message: "Your saved data could not be read or changed. Please try again.".to_owned(),
        }
    }
}

/// Returns a valid value, or adds the message for an invalid one to `errors`.
pub fn keep_valid<T>(
    errors: &mut Vec<FieldError>,
    field: Field,
    result: Result<T, impl Into<String>>,
) -> Option<T> {
    result
        .map_err(|message| {
            errors.push(FieldError {
                field,
                index: None,
                message: message.into(),
            });
        })
        .ok()
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn parse_fixture(text: &str) -> Value {
        serde_json::from_str(text).unwrap()
    }

    #[test]
    fn a_validation_error_matches_the_shared_example() {
        let field_error = |field, message: &str| FieldError {
            field,
            index: None,
            message: message.to_owned(),
        };
        let error_in_row = |field, index, message: &str| FieldError {
            index: Some(index),
            ..field_error(field, message)
        };
        let error = CommandError::Validation {
            fields: vec![
                field_error(
                    Field::EntryType,
                    "A transfer cannot be changed into income or an expense, or the other way round.",
                ),
                field_error(Field::Amount, "Enter an amount."),
                field_error(Field::Balance, "This is more than the account has."),
                field_error(Field::Category, "Choose a category."),
                field_error(Field::Account, "Choose an account."),
                field_error(Field::ToAccount, "Choose the account the money goes to."),
                field_error(Field::Note, "Shorten the note."),
                field_error(Field::DateTime, "Enter both a date and a time."),
                field_error(Field::Name, "Enter a name."),
                field_error(Field::AccountType, "Choose a type."),
                field_error(Field::AccountBalance, "Enter a balance."),
                field_error(Field::StartDate, "Enter a start date that exists."),
                field_error(Field::EndDate, "Enter an end date that exists."),
                field_error(Field::ExpectedIncome, "Enter an amount."),
                field_error(Field::PlannedExpenses, "Plan at least one expense."),
                error_in_row(Field::PlannedCategory, 0, "Choose a category."),
                error_in_row(Field::PlannedAmount, 1, "Enter an amount."),
                field_error(Field::Date, "Enter a date that exists."),
                field_error(Field::PaymentCount, "Enter a whole number from 1 to 3,650."),
                field_error(
                    Field::PaidBeforeCount,
                    "Enter less than the total payments.",
                ),
                field_error(Field::NextDueDate, "Enter a date that exists."),
            ],
        };

        assert_eq!(
            json!(error),
            parse_fixture(include_str!("../../tests/fixtures/validation-error.json"))
        );
    }

    #[test]
    fn a_not_found_error_matches_the_shared_example() {
        let error = CommandError::NotFound {
            message: "This no longer exists.".to_owned(),
        };

        assert_eq!(
            json!(error),
            parse_fixture(include_str!("../../tests/fixtures/not-found-error.json"))
        );
    }

    #[test]
    fn an_in_use_error_matches_the_shared_example() {
        let error = CommandError::InUse {
            message: "GCash is used by 3 entries and 1 transfer. Move them to another account or delete them first."
                .to_owned(),
        };

        assert_eq!(
            json!(error),
            parse_fixture(include_str!("../../tests/fixtures/in-use-error.json"))
        );
    }

    #[test]
    fn a_storage_error_matches_the_shared_example() {
        let error = CommandError::Storage {
            message: "Your entries could not be opened.".to_owned(),
        };

        assert_eq!(
            json!(error),
            parse_fixture(include_str!("../../tests/fixtures/storage-error.json"))
        );
    }

    #[test]
    fn a_database_error_becomes_a_message_without_technical_details() {
        let cause = rusqlite::Error::InvalidPath("/home/someone/pocket.db".into());

        let CommandError::Storage { message } = CommandError::from(cause) else {
            panic!("a database error must become a storage error");
        };

        assert!(message.contains("try again"), "{message}");
        assert!(!message.contains("/home"), "{message}");
    }
}
