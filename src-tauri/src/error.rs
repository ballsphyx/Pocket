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
    Storage { message: String },
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct FieldError {
    pub field: Field,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Field {
    Amount,
    Category,
    Note,
    DateTime,
}

impl From<rusqlite::Error> for CommandError {
    /// Leaves out the cause, because it can contain file paths, SQL, or saved values.
    fn from(_: rusqlite::Error) -> Self {
        Self::Storage {
            message: "Your saved entries could not be read or changed. Please try again."
                .to_owned(),
        }
    }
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
            message: message.to_owned(),
        };
        let error = CommandError::Validation {
            fields: vec![
                field_error(Field::Amount, "Enter an amount."),
                field_error(Field::Category, "Choose a category."),
                field_error(Field::Note, "Shorten the note."),
                field_error(Field::DateTime, "Enter both a date and a time."),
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
            message: "This entry no longer exists.".to_owned(),
        };

        assert_eq!(
            json!(error),
            parse_fixture(include_str!("../../tests/fixtures/not-found-error.json"))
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
