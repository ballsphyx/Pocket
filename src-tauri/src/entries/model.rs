use chrono::NaiveDateTime;
use serde::ser::SerializeStruct;
use serde::{Deserialize, Serialize, Serializer};

/// How an entry's date and time is stored and sent to the frontend.
pub const OCCURRED_AT_FORMAT: &str = "%Y-%m-%dT%H:%M";

/// A saved entry: income, an expense, a transfer, a balance adjustment, or money that moved for a loan.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Entry {
    pub id: i64,
    #[serde(flatten)]
    pub details: EntryDetails,
}

/// Everything about an entry except its ID, already checked against every rule.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryDetails {
    #[serde(flatten)]
    pub kind: EntryKind,
    /// Above zero, except that a balance adjustment can also take money away.
    pub amount_centavos: i64,
    /// For a transfer, the account the money comes from.
    pub account_id: i64,
    pub note: Option<String>,
    #[serde(serialize_with = "serialize_occurred_at")]
    pub occurred_at: NaiveDateTime,
}

impl EntryDetails {
    /// The centavos that this adds to the balance of an account, or takes from it when negative.
    pub fn change_to(&self, account_id: i64) -> i64 {
        let is_own_account = self.account_id == account_id;
        match self.kind {
            EntryKind::Income { .. } | EntryKind::Adjustment if is_own_account => {
                self.amount_centavos
            }
            EntryKind::Expense { .. } | EntryKind::Transfer { .. } if is_own_account => {
                -self.amount_centavos
            }
            EntryKind::Transfer { to_account_id } if to_account_id == account_id => {
                self.amount_centavos
            }
            EntryKind::Loan { movement, .. } if is_own_account => {
                movement.change_by(self.amount_centavos)
            }
            _ => 0,
        }
    }
}

/// The type of an entry, with what only that type has.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryKind {
    Income {
        category: Category,
    },
    Expense {
        category: Category,
    },
    Transfer {
        to_account_id: i64,
    },
    /// The user changed the balance of the account itself.
    Adjustment,
    /// Money that moved because of a loan.
    Loan {
        movement: LoanMovement,
        loan_id: i64,
    },
}

/// Why money moved because of a loan. It is neither income nor an expense.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LoanMovement {
    /// The user got the money that they borrowed.
    Borrowing,
    /// The user gave the money that they lent.
    Lending,
    /// The user paid a loan that they owe.
    Payment,
    /// The user was paid back what they lent.
    Repayment,
}

impl LoanMovement {
    pub fn entry_type(self) -> EntryType {
        match self {
            Self::Borrowing => EntryType::Borrowing,
            Self::Lending => EntryType::Lending,
            Self::Payment => EntryType::Payment,
            Self::Repayment => EntryType::Repayment,
        }
    }

    pub fn from_key(key: &str) -> Option<Self> {
        [
            Self::Borrowing,
            Self::Lending,
            Self::Payment,
            Self::Repayment,
        ]
        .into_iter()
        .find(|movement| movement.entry_type().key() == key)
    }

    /// Whether this pays back a loan, in either direction.
    pub fn is_payment(self) -> bool {
        matches!(self, Self::Payment | Self::Repayment)
    }

    /// The centavos that moving this amount adds to a balance, or takes from it when negative.
    pub fn change_by(self, centavos: i64) -> i64 {
        match self {
            Self::Borrowing | Self::Repayment => centavos,
            Self::Lending | Self::Payment => -centavos,
        }
    }
}

impl EntryKind {
    pub fn entry_type(self) -> EntryType {
        match self {
            Self::Income { .. } => EntryType::Income,
            Self::Expense { .. } => EntryType::Expense,
            Self::Transfer { .. } => EntryType::Transfer,
            Self::Adjustment => EntryType::Adjustment,
            Self::Loan { movement, .. } => movement.entry_type(),
        }
    }

    pub fn category(self) -> Option<Category> {
        match self {
            Self::Income { category } | Self::Expense { category } => Some(category),
            Self::Transfer { .. } | Self::Adjustment | Self::Loan { .. } => None,
        }
    }

    pub fn to_account_id(self) -> Option<i64> {
        match self {
            Self::Transfer { to_account_id } => Some(to_account_id),
            _ => None,
        }
    }

    pub fn loan_id(self) -> Option<i64> {
        match self {
            Self::Loan { loan_id, .. } => Some(loan_id),
            _ => None,
        }
    }
}

impl Serialize for EntryKind {
    /// The frontend gets the same fields for every type, with null for what a type does not have.
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut fields = serializer.serialize_struct("EntryKind", 4)?;
        fields.serialize_field("entryType", &self.entry_type())?;
        fields.serialize_field("category", &self.category())?;
        fields.serialize_field("toAccountId", &self.to_account_id())?;
        fields.serialize_field("loanId", &self.loan_id())?;
        fields.end()
    }
}

fn serialize_occurred_at<S: Serializer>(
    occurred_at: &NaiveDateTime,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.collect_str(&occurred_at.format(OCCURRED_AT_FORMAT))
}

/// The form's values, exactly as the user left them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryInput {
    pub entry_type: EntryType,
    pub amount: String,
    pub category: Option<String>,
    pub account_id: Option<i64>,
    pub to_account_id: Option<i64>,
    pub note: String,
    pub date: String,
    pub time: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryType {
    Income,
    Expense,
    Transfer,
    Adjustment,
    Borrowing,
    Lending,
    Payment,
    Repayment,
}

impl EntryType {
    pub fn key(self) -> &'static str {
        match self {
            Self::Income => "income",
            Self::Expense => "expense",
            Self::Transfer => "transfer",
            Self::Adjustment => "adjustment",
            Self::Borrowing => "borrowing",
            Self::Lending => "lending",
            Self::Payment => "payment",
            Self::Repayment => "repayment",
        }
    }

    pub fn from_key(key: &str) -> Option<Self> {
        [
            Self::Income,
            Self::Expense,
            Self::Transfer,
            Self::Adjustment,
            Self::Borrowing,
            Self::Lending,
            Self::Payment,
            Self::Repayment,
        ]
        .into_iter()
        .find(|entry_type| entry_type.key() == key)
    }

    pub fn belongs_to_loan(self) -> bool {
        match self {
            Self::Borrowing | Self::Lending | Self::Payment | Self::Repayment => true,
            Self::Income | Self::Expense | Self::Transfer | Self::Adjustment => false,
        }
    }

    /// The categories an entry of this type can have, in display order.
    pub fn categories(self) -> &'static [Category] {
        match self {
            Self::Income => &[
                Category::Salary,
                Category::Business,
                Category::Investments,
                Category::Gifts,
                Category::Other,
            ],
            Self::Expense => &[
                Category::Food,
                Category::Transport,
                Category::Housing,
                Category::Utilities,
                Category::Health,
                Category::Shopping,
                Category::Entertainment,
                Category::Education,
                Category::Other,
            ],
            _ => &[],
        }
    }

    /// Finds a category by its key, if an entry of this type can have it.
    pub fn find_category(self, key: &str) -> Option<Category> {
        self.categories()
            .iter()
            .copied()
            .find(|category| category.key() == key)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Category {
    Food,
    Transport,
    Housing,
    Utilities,
    Health,
    Shopping,
    Entertainment,
    Education,
    Salary,
    Business,
    Investments,
    Gifts,
    Other,
}

impl Category {
    /// Where it is in the order in which expense categories are shown, or none for one of income only.
    pub fn find_expense_position(self) -> Option<usize> {
        EntryType::Expense
            .categories()
            .iter()
            .position(|category| *category == self)
    }

    /// The stored value, which must never change once entries use it.
    pub fn key(self) -> &'static str {
        self.key_and_label().0
    }

    pub fn label(self) -> &'static str {
        self.key_and_label().1
    }

    fn key_and_label(self) -> (&'static str, &'static str) {
        match self {
            Self::Food => ("food", "Food"),
            Self::Transport => ("transport", "Transport"),
            Self::Housing => ("housing", "Housing"),
            Self::Utilities => ("utilities", "Utilities"),
            Self::Health => ("health", "Health"),
            Self::Shopping => ("shopping", "Shopping"),
            Self::Entertainment => ("entertainment", "Entertainment"),
            Self::Education => ("education", "Education"),
            Self::Salary => ("salary", "Salary"),
            Self::Business => ("business", "Business"),
            Self::Investments => ("investments", "Investments"),
            Self::Gifts => ("gifts", "Gifts"),
            Self::Other => ("other", "Other"),
        }
    }
}

impl Serialize for Category {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(self.key())
    }
}

/// The categories the form offers for each entry type.
#[derive(Debug, Serialize)]
pub struct Categories {
    income: Vec<CategoryOption>,
    expense: Vec<CategoryOption>,
}

/// What a budget can plan for, or an entry can be in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CategoryOption {
    pub key: String,
    pub label: String,
}

impl Categories {
    pub fn list_all() -> Self {
        let options_for = |entry_type: EntryType| {
            entry_type
                .categories()
                .iter()
                .map(|category| CategoryOption {
                    key: category.key().to_owned(),
                    label: category.label().to_owned(),
                })
                .collect()
        };
        Self {
            income: options_for(EntryType::Income),
            expense: options_for(EntryType::Expense),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    const EXPENSE_KEYS: [&str; 9] = [
        "food",
        "transport",
        "housing",
        "utilities",
        "health",
        "shopping",
        "entertainment",
        "education",
        "other",
    ];
    const INCOME_KEYS: [&str; 5] = ["salary", "business", "investments", "gifts", "other"];

    fn keys_of(entry_type: EntryType) -> Vec<&'static str> {
        entry_type
            .categories()
            .iter()
            .map(|category| category.key())
            .collect()
    }

    #[test]
    fn entry_type_keys_match_the_stored_values() {
        assert_eq!(EntryType::Income.key(), "income");
        assert_eq!(EntryType::Expense.key(), "expense");
        assert_eq!(EntryType::from_key("income"), Some(EntryType::Income));
        assert_eq!(EntryType::from_key("expense"), Some(EntryType::Expense));
        assert_eq!(EntryType::Transfer.key(), "transfer");
        assert_eq!(EntryType::from_key("transfer"), Some(EntryType::Transfer));
        assert_eq!(EntryType::from_key("Transfer"), None);
        assert_eq!(EntryType::Adjustment.key(), "adjustment");
        assert_eq!(
            EntryType::from_key("adjustment"),
            Some(EntryType::Adjustment)
        );
        for (entry_type, key) in [
            (EntryType::Borrowing, "borrowing"),
            (EntryType::Lending, "lending"),
            (EntryType::Payment, "payment"),
            (EntryType::Repayment, "repayment"),
        ] {
            assert_eq!(entry_type.key(), key);
            assert_eq!(EntryType::from_key(key), Some(entry_type));
        }
    }

    #[test]
    fn categories_are_listed_in_display_order() {
        assert_eq!(keys_of(EntryType::Expense), EXPENSE_KEYS);
        assert_eq!(keys_of(EntryType::Income), INCOME_KEYS);
    }

    #[test]
    fn labels_are_the_capitalized_keys() {
        let all_categories = [EntryType::Expense, EntryType::Income]
            .into_iter()
            .flat_map(EntryType::categories);

        let mut checked = 0;
        for category in all_categories {
            let (first_letter, rest) = category.key().split_at(1);
            assert_eq!(
                category.label(),
                format!("{}{rest}", first_letter.to_uppercase())
            );
            checked += 1;
        }
        assert_eq!(checked, EXPENSE_KEYS.len() + INCOME_KEYS.len());
    }

    #[test]
    fn a_category_is_found_only_for_a_type_it_fits() {
        assert_eq!(
            EntryType::Expense.find_category("food"),
            Some(Category::Food)
        );
        assert_eq!(
            EntryType::Income.find_category("salary"),
            Some(Category::Salary)
        );
        assert_eq!(EntryType::Income.find_category("food"), None);
        assert_eq!(EntryType::Expense.find_category("salary"), None);
        assert_eq!(EntryType::Expense.find_category("Food"), None);
        assert_eq!(EntryType::Expense.find_category(""), None);
    }

    #[test]
    fn no_category_fits_a_transfer_or_adjustment() {
        for key in EXPENSE_KEYS.into_iter().chain(INCOME_KEYS) {
            assert_eq!(EntryType::Transfer.find_category(key), None);
            assert_eq!(EntryType::Adjustment.find_category(key), None);
        }
    }

    #[test]
    fn other_fits_both_income_and_expenses() {
        for entry_type in [EntryType::Income, EntryType::Expense] {
            assert_eq!(entry_type.find_category("other"), Some(Category::Other));
        }
    }

    #[test]
    fn a_saved_entry_matches_the_shared_examples() {
        let occurred_at = |text| NaiveDateTime::parse_from_str(text, OCCURRED_AT_FORMAT).unwrap();
        let expense = Entry {
            id: 7,
            details: EntryDetails {
                kind: EntryKind::Expense {
                    category: Category::Food,
                },
                amount_centavos: 1250,
                account_id: 1,
                note: Some("Lunch with Sam".to_owned()),
                occurred_at: occurred_at("2026-12-23T18:30"),
            },
        };
        let income = Entry {
            id: 8,
            details: EntryDetails {
                kind: EntryKind::Income {
                    category: Category::Salary,
                },
                amount_centavos: 200_000,
                account_id: 2,
                note: None,
                occurred_at: occurred_at("2026-12-01T09:05"),
            },
        };

        let transfer = Entry {
            id: 9,
            details: EntryDetails {
                kind: EntryKind::Transfer { to_account_id: 1 },
                amount_centavos: 100_000,
                account_id: 2,
                note: Some("For the week".to_owned()),
                occurred_at: occurred_at("2026-12-02T10:00"),
            },
        };

        assert_eq!(
            json!(transfer),
            parse_fixture(include_str!("../../../tests/fixtures/transfer.json"))
        );
        assert_eq!(
            json!(expense),
            parse_fixture(include_str!("../../../tests/fixtures/entry.json"))
        );
        assert_eq!(
            json!(income),
            parse_fixture(include_str!(
                "../../../tests/fixtures/entry-without-note.json"
            ))
        );
    }

    fn adjustment(amount_centavos: i64) -> EntryDetails {
        EntryDetails {
            kind: EntryKind::Adjustment,
            amount_centavos,
            account_id: 1,
            note: None,
            occurred_at: NaiveDateTime::parse_from_str("2026-12-23T18:30", OCCURRED_AT_FORMAT)
                .unwrap(),
        }
    }

    #[test]
    fn a_saved_adjustment_matches_the_shared_example() {
        let entry = Entry {
            id: 10,
            details: adjustment(-15_000),
        };

        assert_eq!(
            json!(entry),
            parse_fixture(include_str!("../../../tests/fixtures/adjustment.json"))
        );
    }

    #[test]
    fn an_adjustment_changes_only_its_own_account_by_its_amount() {
        for amount_centavos in [-15_000, 15_000] {
            assert_eq!(adjustment(amount_centavos).change_to(1), amount_centavos);
            assert_eq!(adjustment(amount_centavos).change_to(2), 0);
        }
    }

    fn loan_entry(movement: LoanMovement) -> EntryDetails {
        EntryDetails {
            kind: EntryKind::Loan {
                movement,
                loan_id: 12,
            },
            amount_centavos: 33_333,
            account_id: 1,
            note: None,
            occurred_at: NaiveDateTime::parse_from_str("2026-12-20T18:30", OCCURRED_AT_FORMAT)
                .unwrap(),
        }
    }

    #[test]
    fn a_saved_loan_payment_matches_the_shared_example() {
        let entry = Entry {
            id: 14,
            details: loan_entry(LoanMovement::Payment),
        };

        assert_eq!(
            json!(entry),
            parse_fixture(include_str!("../../../tests/fixtures/loan-entry.json"))
        );
    }

    #[test]
    fn money_of_a_loan_changes_only_its_own_account() {
        for (movement, change) in [
            (LoanMovement::Borrowing, 33_333),
            (LoanMovement::Lending, -33_333),
            (LoanMovement::Payment, -33_333),
            (LoanMovement::Repayment, 33_333),
        ] {
            assert_eq!(loan_entry(movement).change_to(1), change, "{movement:?}");
            assert_eq!(loan_entry(movement).change_to(2), 0, "{movement:?}");
        }
    }

    #[test]
    fn form_values_are_read_from_the_shared_examples() {
        let all_values: EntryInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/entry-input.json")).unwrap();
        let required_only: EntryInput = serde_json::from_str(include_str!(
            "../../../tests/fixtures/entry-input-required-only.json"
        ))
        .unwrap();

        assert_eq!(
            all_values,
            EntryInput {
                entry_type: EntryType::Income,
                amount: "2,000.50".to_owned(),
                category: Some("salary".to_owned()),
                account_id: Some(2),
                to_account_id: None,
                note: "December pay".to_owned(),
                date: "2026-12-23".to_owned(),
                time: "18:30".to_owned(),
            }
        );
        let transfer: EntryInput =
            serde_json::from_str(include_str!("../../../tests/fixtures/transfer-input.json"))
                .unwrap();
        assert_eq!(transfer.entry_type, EntryType::Transfer);
        assert_eq!(transfer.category, None);
        assert_eq!(
            (transfer.account_id, transfer.to_account_id),
            (Some(2), Some(1))
        );
        assert_eq!(required_only.category, None);
        assert_eq!(required_only.account_id, None);
        assert_eq!(required_only.note, "");
    }

    #[test]
    fn the_category_list_matches_the_shared_example() {
        assert_eq!(
            json!(Categories::list_all()),
            parse_fixture(include_str!("../../../tests/fixtures/categories.json"))
        );
    }

    fn parse_fixture(text: &str) -> Value {
        serde_json::from_str(text).unwrap()
    }
}
