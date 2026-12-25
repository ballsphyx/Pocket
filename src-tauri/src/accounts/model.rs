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

/// How many of each use an account.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct AccountUses {
    pub entries: u32,
    pub transfers: u32,
    pub adjustments: u32,
    /// The personal loans that have it as their account, whether or not they changed its balance.
    pub loans: u32,
    pub loan_payments: u32,
}

/// Says what uses an account and what to do about it, or nothing if nothing does.
pub fn describe_use(name: &str, uses: &AccountUses) -> Option<String> {
    let count = |number: u32, one: &str, many: &str| match number {
        0 => None,
        1 => Some(format!("1 {one}")),
        _ => Some(format!("{number} {many}")),
    };
    let counts: Vec<String> = [
        count(uses.entries, "entry", "entries"),
        count(uses.transfers, "transfer", "transfers"),
        count(
            uses.adjustments,
            "balance adjustment",
            "balance adjustments",
        ),
        count(uses.loans, "loan", "loans"),
        count(uses.loan_payments, "loan payment", "loan payments"),
    ]
    .into_iter()
    .flatten()
    .collect();
    let counts = match counts.as_slice() {
        [] => return None,
        [first, second] => format!("{first} and {second}"),
        [others @ .., last] if !others.is_empty() => format!("{}, and {last}", others.join(", ")),
        one => one.concat(),
    };

    let advice = if uses.loans + uses.loan_payments > 0 {
        advise_about_loans(uses)
    } else {
        advise_without_loans(uses).to_owned()
    };
    Some(format!("{name} is used by {counts}. {advice}"))
}

fn advise_without_loans(uses: &AccountUses) -> &'static str {
    // An adjustment belongs to its account, so it cannot be moved
    let has_others = uses.entries + uses.transfers > 0;
    match (has_others, uses.adjustments) {
        (_, 0) => "Move them to another account or delete them first.",
        (false, 1) => "Delete it first.",
        (false, _) => "Delete them first.",
        (true, 1) => "Delete the balance adjustment, and move or delete the rest first.",
        (true, _) => "Delete the balance adjustments, and move or delete the rest first.",
    }
}

/// Loans and their payments can only be changed on their own page.
fn advise_about_loans(uses: &AccountUses) -> String {
    let has_others = uses.entries + uses.transfers + uses.adjustments > 0;
    let them = match (uses.loans, uses.loan_payments) {
        (1, 0) | (0, 1) if !has_others => "it",
        _ if !has_others => "them",
        (1, 0) => "the loan",
        (_, 0) => "the loans",
        (0, 1) => "the loan payment",
        (0, _) => "the loan payments",
        _ => "the loans and loan payments",
    };
    let alternative = if uses.loans > 0 {
        ", or choose another account for a loan without payments"
    } else {
        ""
    };
    let rest = if has_others {
        " Then move or delete the rest."
    } else {
        ""
    };
    format!("Delete {them} on the Loans page first{alternative}.{rest}")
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

/// The values of the form for a saved account, which also has its balance.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountEdit {
    #[serde(flatten)]
    pub account: AccountInput,
    pub balance: String,
    /// The balance that the form opened with. Only a different one is a change, so that a change from
    /// another window is not undone by accident.
    pub shown_balance_centavos: i64,
}

/// An edited account, already checked against every rule.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccountChanges {
    pub details: AccountDetails,
    /// None when the user did not change it.
    pub new_balance_centavos: Option<i64>,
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

    fn make_uses(entries: u32, transfers: u32, adjustments: u32) -> AccountUses {
        AccountUses {
            entries,
            transfers,
            adjustments,
            ..AccountUses::default()
        }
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
                describe_use("GCash", &make_uses(entries, transfers, 0)),
                Some(format!(
                    "GCash is used by {expected}. \
                     Move them to another account or delete them first."
                ))
            );
        }
        assert_eq!(describe_use("GCash", &make_uses(0, 0, 0)), None);
    }

    #[test]
    fn says_that_balance_adjustments_can_only_be_deleted() {
        for (adjustments, expected) in [
            (1, "1 balance adjustment. Delete it first."),
            (2, "2 balance adjustments. Delete them first."),
        ] {
            assert_eq!(
                describe_use("GCash", &make_uses(0, 0, adjustments)),
                Some(format!("GCash is used by {expected}"))
            );
        }

        for (entries, transfers, adjustments, uses, them) in [
            (
                3,
                1,
                2,
                "3 entries, 1 transfer, and 2 balance adjustments",
                "adjustments",
            ),
            (
                1,
                2,
                1,
                "1 entry, 2 transfers, and 1 balance adjustment",
                "adjustment",
            ),
            (
                3,
                0,
                2,
                "3 entries and 2 balance adjustments",
                "adjustments",
            ),
            (0, 1, 1, "1 transfer and 1 balance adjustment", "adjustment"),
        ] {
            assert_eq!(
                describe_use("GCash", &make_uses(entries, transfers, adjustments)),
                Some(format!(
                    "GCash is used by {uses}. \
                     Delete the balance {them}, and move or delete the rest first."
                ))
            );
        }
    }

    #[test]
    fn says_what_to_do_about_loans_and_their_payments() {
        for (loans, loan_payments, expected) in [
            (
                1,
                2,
                "1 loan and 2 loan payments. Delete them on the Loans page first, or choose another \
                 account for a loan without payments.",
            ),
            (
                2,
                0,
                "2 loans. Delete them on the Loans page first, or choose another account for a loan \
                 without payments.",
            ),
            (
                1,
                0,
                "1 loan. Delete it on the Loans page first, or choose another account for a loan \
                 without payments.",
            ),
            // The loan itself has another account or none
            (0, 1, "1 loan payment. Delete it on the Loans page first."),
            (
                0,
                2,
                "2 loan payments. Delete them on the Loans page first.",
            ),
        ] {
            let uses = AccountUses {
                loans,
                loan_payments,
                ..AccountUses::default()
            };
            assert_eq!(
                describe_use("GCash", &uses),
                Some(format!("GCash is used by {expected}"))
            );
        }
    }

    #[test]
    fn says_what_to_do_about_loans_and_everything_else() {
        for (uses, expected) in [
            (
                AccountUses {
                    loans: 1,
                    loan_payments: 2,
                    ..make_uses(3, 0, 0)
                },
                "3 entries, 1 loan, and 2 loan payments. Delete the loans and loan payments on the \
                 Loans page first, or choose another account for a loan without payments. Then move \
                 or delete the rest.",
            ),
            (
                AccountUses {
                    loans: 2,
                    loan_payments: 1,
                    ..make_uses(3, 2, 1)
                },
                "3 entries, 2 transfers, 1 balance adjustment, 2 loans, and 1 loan payment. Delete \
                 the loans and loan payments on the Loans page first, or choose another account for a \
                 loan without payments. Then move or delete the rest.",
            ),
            (
                AccountUses {
                    loans: 1,
                    ..make_uses(0, 1, 0)
                },
                "1 transfer and 1 loan. Delete the loan on the Loans page first, or choose another \
                 account for a loan without payments. Then move or delete the rest.",
            ),
            (
                AccountUses {
                    loan_payments: 2,
                    ..make_uses(0, 0, 1)
                },
                "1 balance adjustment and 2 loan payments. Delete the loan payments on the Loans page \
                 first. Then move or delete the rest.",
            ),
        ] {
            assert_eq!(
                describe_use("GCash", &uses),
                Some(format!("GCash is used by {expected}"))
            );
        }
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
            in_use_message: describe_use("GCash", &make_uses(3, 1, 0)),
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

    #[test]
    fn values_of_an_edited_account_are_read_from_the_shared_example() {
        let edit: AccountEdit = serde_json::from_str(include_str!(
            "../../../tests/fixtures/account-edit-input.json"
        ))
        .unwrap();

        assert_eq!(
            edit,
            AccountEdit {
                account: AccountInput {
                    name: " GCash ".to_owned(),
                    account_type: Some(AccountType::EWallet),
                },
                balance: "2,000.50".to_owned(),
                shown_balance_centavos: -3_000,
            }
        );
    }
}
