//! The theme that the user chose, which is the same for the whole app.

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::database::read_known_text;
use crate::error::CommandError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    /// Black and white.
    #[default]
    Standard,
    /// Black and pink.
    Sakura,
}

impl Theme {
    /// The stored value, which must never change once someone has chosen it.
    fn key(self) -> &'static str {
        match self {
            Self::Standard => "standard",
            Self::Sakura => "sakura",
        }
    }

    fn from_key(key: &str) -> Option<Self> {
        [Self::Standard, Self::Sakura]
            .into_iter()
            .find(|theme| theme.key() == key)
    }
}

/// The saved choice, or the standard theme when there is none yet.
pub fn read_theme(connection: &Connection) -> Result<Theme, CommandError> {
    let saved = connection
        .query_row("SELECT theme FROM preferences", [], |row| {
            read_known_text(row, "theme", Theme::from_key)
        })
        .optional()?;
    Ok(saved.unwrap_or_default())
}

pub fn save_theme(connection: &Connection, theme: Theme) -> Result<(), CommandError> {
    connection.execute(
        "INSERT INTO preferences (id, theme) VALUES (1, ?1)
         ON CONFLICT (id) DO UPDATE SET theme = excluded.theme",
        params![theme.key()],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn each_theme_has_one_name_for_storage_and_the_frontend() {
        for (theme, name) in [(Theme::Standard, "standard"), (Theme::Sakura, "sakura")] {
            assert_eq!(theme.key(), name);
            assert_eq!(Theme::from_key(name), Some(theme));
            assert_eq!(json!(theme), json!(name));
        }
        assert_eq!(Theme::from_key("pink"), None);
    }
}
