use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize, Serializer};

/// How an entry's date and time is stored and sent to the frontend.
pub const OCCURRED_AT_FORMAT: &str = "%Y-%m-%dT%H:%M";

/// A saved entry.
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
    pub entry_type: EntryType,
    pub amount_centavos: i64,
    pub category: Category,
    pub note: Option<String>,
    #[serde(serialize_with = "serialize_occurred_at")]
    pub occurred_at: NaiveDateTime,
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
    pub note: String,
    pub date: String,
    pub time: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EntryType {
    Income,
    Expense,
}

impl EntryType {
    pub fn key(self) -> &'static str {
        match self {
            Self::Income => "income",
            Self::Expense => "expense",
        }
    }

    pub fn from_key(key: &str) -> Option<Self> {
        [Self::Income, Self::Expense]
            .into_iter()
            .find(|entry_type| entry_type.key() == key)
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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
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

#[derive(Debug, Serialize)]
struct CategoryOption {
    key: &'static str,
    label: &'static str,
}

impl Categories {
    pub fn list_all() -> Self {
        let options_for = |entry_type: EntryType| {
            entry_type
                .categories()
                .iter()
                .map(|category| CategoryOption {
                    key: category.key(),
                    label: category.label(),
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
        assert_eq!(EntryType::from_key("transfer"), None);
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
    fn other_fits_both_types() {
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
                entry_type: EntryType::Expense,
                amount_centavos: 1250,
                category: Category::Food,
                note: Some("Lunch with Sam".to_owned()),
                occurred_at: occurred_at("2026-12-23T18:30"),
            },
        };
        let income = Entry {
            id: 8,
            details: EntryDetails {
                entry_type: EntryType::Income,
                amount_centavos: 200_000,
                category: Category::Salary,
                note: None,
                occurred_at: occurred_at("2026-12-01T09:05"),
            },
        };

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
                note: "December pay".to_owned(),
                date: "2026-12-23".to_owned(),
                time: "18:30".to_owned(),
            }
        );
        assert_eq!(required_only.category, None);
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
