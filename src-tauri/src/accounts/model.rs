use serde::{Deserialize, Serialize};

/// A saved account, with the balance that its entries give it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: i64,
    pub name: String,
    pub account_type: AccountType,
    pub balance_centavos: i64,
    /// Why it cannot be deleted, or none if it can.
    pub in_use_message: Option<String>,
    /// Why no expense or transfer can take money from it, or none if one can.
    pub empty_message: Option<String>,
}

/// Says that there is nothing to take from an account with this balance, or nothing if there is.
pub fn describe_empty(balance_centavos: i64) -> Option<String> {
    (balance_centavos <= 0)
        .then(|| "This account is empty. Choose another one, or log income to it first.".to_owned())
}

/// Says how many entries and transfers use an account, or nothing if none do.
pub fn describe_use(name: &str, entry_count: u32, transfer_count: u32) -> Option<String> {
    let count = |number: u32, one: &str, many: &str| match number {
        0 => None,
        1 => Some(format!("1 {one}")),
        _ => Some(format!("{number} {many}")),
    };
    let uses: Vec<String> = [
        count(entry_count, "entry", "entries"),
        count(transfer_count, "transfer", "transfers"),
    ]
    .into_iter()
    .flatten()
    .collect();

    (!uses.is_empty()).then(|| {
        format!(
            "{name} is used by {}. Move them to another account or delete them first.",
            uses.join(" and ")
        )
    })
}

/// Everything about an account that users decide, already checked against every rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccountDetails {
    pub name: String,
    pub account_type: AccountType,
}

/// The form's values, exactly as the user left them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountInput {
    pub name: String,
    pub account_type: Option<AccountType>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AccountType {
    Cash,
    EWallet,
    Bank,
}

impl AccountType {
    /// The stored value, which must never change once accounts use it.
    pub fn key(self) -> &'static str {
        match self {
            Self::Cash => "cash",
            Self::EWallet => "eWallet",
            Self::Bank => "bank",
        }
    }

    pub fn from_key(key: &str) -> Option<Self> {
        [Self::Cash, Self::EWallet, Self::Bank]
            .into_iter()
            .find(|account_type| account_type.key() == key)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    #[test]
    fn account_type_keys_match_the_stored_and_sent_values() {
        for (account_type, key) in [
            (AccountType::Cash, "cash"),
            (AccountType::EWallet, "eWallet"),
            (AccountType::Bank, "bank"),
        ] {
            assert_eq!(account_type.key(), key);
            assert_eq!(AccountType::from_key(key), Some(account_type));
            assert_eq!(json!(account_type), key);
        }
        assert_eq!(AccountType::from_key("creditCard"), None);
    }

    #[test]
    fn says_what_uses_an_account_without_a_count_of_zero() {
        for (entries, transfers, expected) in [
            (3, 0, "3 entries"),
            (1, 0, "1 entry"),
            (0, 2, "2 transfers"),
            (0, 1, "1 transfer"),
            (3, 1, "3 entries and 1 transfer"),
            (1, 2, "1 entry and 2 transfers"),
            (1, 1, "1 entry and 1 transfer"),
        ] {
            assert_eq!(
                describe_use("GCash", entries, transfers),
                Some(format!(
                    "GCash is used by {expected}. \
                     Move them to another account or delete them first."
                ))
            );
        }
        assert_eq!(describe_use("GCash", 0, 0), None);
    }

    #[test]
    fn an_account_is_empty_without_at_least_a_centavo() {
        let message = "This account is empty. Choose another one, or log income to it first.";
        for balance_centavos in [0, -1, -3_000] {
            assert_eq!(
                describe_empty(balance_centavos).as_deref(),
                Some(message),
                "{balance_centavos}"
            );
        }
        for balance_centavos in [1, 90_000] {
            assert_eq!(describe_empty(balance_centavos), None, "{balance_centavos}");
        }
    }

    #[test]
    fn a_saved_account_matches_the_shared_example() {
        let account = Account {
            id: 1,
            name: "GCash".to_owned(),
            account_type: AccountType::EWallet,
            balance_centavos: -3_000,
            in_use_message: describe_use("GCash", 3, 1),
            empty_message: describe_empty(-3_000),
        };

        let expected: Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/account.json")).unwrap();
        assert_eq!(json!(account), expected);
    }

    #[test]
    fn form_values_are_read_from_the_shared_example() {
        let input: AccountInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/account-input.json"))
                .unwrap();
        let without_type: AccountInput =
            serde_json::from_str(r#"{ "name": "", "accountType": null }"#).unwrap();

        assert_eq!(
            input,
            AccountInput {
                name: " GCash ".to_owned(),
                account_type: Some(AccountType::EWallet),
            }
        );
        assert_eq!(without_type.account_type, None);
    }
}
