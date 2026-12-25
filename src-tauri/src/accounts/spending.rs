//! Whether an account has enough money, for everything that takes some from it.

use super::model::Account;
use crate::pesos::format_pesos;

/// The account that has the given ID, if there is one.
pub fn find_account(accounts: &[Account], id: Option<i64>) -> Option<&Account> {
    accounts.iter().find(|account| Some(account.id) == id)
}

/// The most centavos that can be taken from an account: what it has without `stored_change`, which is what the
/// edited entry or loan did to it, or 0 for a new one. What that already takes from it is always accepted again,
/// so that it can still be corrected when the account is negative.
pub fn find_limit(account: &Account, stored_change: i64) -> i64 {
    let already_taken = -stored_change.min(0);
    (account.balance_centavos - stored_change).max(already_taken)
}

/// An account without anything to take is reported instead of the amount, because no amount would do.
pub fn check_balance(centavos: i64, limit: Option<i64>) -> Result<i64, String> {
    match limit {
        Some(limit) if limit > 0 && centavos > limit => Err(format!(
            "This is more than the account has. Enter {} or less, or choose another account.",
            format_pesos(limit)
        )),
        _ => Ok(centavos),
    }
}

/// Returns the ID of the account that the money comes from or goes to. `limit` is the most that can be taken
/// from it, or none when money only goes to it.
pub fn check_account(account: &Account, limit: Option<i64>) -> Result<i64, String> {
    match limit {
        Some(..=0) => Err(account.empty_message.clone().unwrap_or_else(|| {
            "Without this entry, this account is empty. Choose another one.".to_owned()
        })),
        _ => Ok(account.id),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::model::AccountType;

    fn account(balance_centavos: i64) -> Account {
        Account {
            id: 1,
            name: "Wallet".to_owned(),
            account_type: AccountType::Cash,
            balance_centavos,
            in_use_message: None,
            empty_message: (balance_centavos <= 0).then(|| "Wallet is empty.".to_owned()),
        }
    }

    #[test]
    fn everything_an_account_has_can_be_taken_but_no_more() {
        let limit = Some(find_limit(&account(12_550), 0));

        assert_eq!(limit, Some(12_550));
        assert_eq!(check_balance(12_550, limit), Ok(12_550));
        assert_eq!(
            check_balance(12_551, limit).unwrap_err(),
            "This is more than the account has. Enter ₱125.50 or less, or choose another account."
        );
    }

    #[test]
    fn an_empty_account_is_refused_instead_of_the_amount() {
        for balance_centavos in [0, -1] {
            let account = account(balance_centavos);
            let limit = Some(find_limit(&account, 0));

            assert_eq!(check_balance(1, limit), Ok(1));
            assert_eq!(
                check_account(&account, limit).unwrap_err(),
                "Wallet is empty."
            );
        }
    }

    #[test]
    fn money_can_always_go_to_an_account() {
        assert_eq!(check_balance(i64::MAX, None), Ok(i64::MAX));
        assert_eq!(check_account(&account(-1), None), Ok(1));
    }
}
