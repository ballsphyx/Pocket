//! The look that the user chose, which is the same for the whole app.

use std::sync::atomic::{AtomicU64, Ordering};

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

use crate::database::{Database, read_known_text};
use crate::error::CommandError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    #[default]
    Dark,
    Light,
}

impl Mode {
    /// The stored value, which must never change once someone has chosen it.
    pub(crate) fn key(self) -> &'static str {
        match self {
            Self::Dark => "dark",
            Self::Light => "light",
        }
    }

    fn from_key(key: &str) -> Option<Self> {
        [Self::Dark, Self::Light]
            .into_iter()
            .find(|mode| mode.key() == key)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    /// Neutral colors.
    #[default]
    Standard,
    /// Pink.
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

/// What decides about every color of the app.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    pub mode: Mode,
    pub theme: Theme,
}

/// The number of the newest choice that was saved since the app started. Choices are sent without waiting for each
/// other, so an older one can be the last to reach the database.
#[derive(Default)]
pub struct NewestSaved(AtomicU64);

/// The saved choice, or dark in the standard theme when there is none yet.
pub fn read_look(connection: &Connection) -> Result<Look, CommandError> {
    let saved = connection
        .query_row("SELECT mode, theme FROM preferences", [], |row| {
            Ok(Look {
                mode: read_known_text(row, "mode", Mode::from_key)?,
                theme: read_known_text(row, "theme", Theme::from_key)?,
            })
        })
        .optional()?;
    Ok(saved.unwrap_or_default())
}

/// Saves a look, unless one with a higher number is already saved. Only whoever has the connection may call this, so
/// nothing else can be saved between the check and the change.
pub fn save_look(
    connection: &Connection,
    newest: &NewestSaved,
    look: Look,
    choice: u64,
) -> Result<(), CommandError> {
    if choice < newest.0.load(Ordering::Acquire) {
        return Ok(());
    }
    connection.execute(
        "INSERT INTO preferences (id, mode, theme) VALUES (1, ?1, ?2)
         ON CONFLICT (id) DO UPDATE SET mode = excluded.mode, theme = excluded.theme",
        params![look.mode.key(), look.theme.key()],
    )?;
    newest.0.store(choice, Ordering::Release);
    Ok(())
}

/// The saved mode for the window, before the database is opened. Dark if that is not known at once, which is also
/// right for everyone who never chose, or who has data from before the light mode existed.
pub fn read_mode_early(database: &Database) -> Mode {
    database
        .read_early(|connection| {
            connection.query_row("SELECT mode FROM preferences", [], |row| {
                read_known_text(row, "mode", Mode::from_key)
            })
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn each_part_of_a_look_has_one_name_for_storage_and_the_frontend() {
        for (theme, name) in [(Theme::Standard, "standard"), (Theme::Sakura, "sakura")] {
            assert_eq!(theme.key(), name);
            assert_eq!(Theme::from_key(name), Some(theme));
            assert_eq!(json!(theme), json!(name));
        }
        assert_eq!(Theme::from_key("pink"), None);

        for (mode, name) in [(Mode::Dark, "dark"), (Mode::Light, "light")] {
            assert_eq!(mode.key(), name);
            assert_eq!(Mode::from_key(name), Some(mode));
            assert_eq!(json!(mode), json!(name));
        }
        assert_eq!(Mode::from_key("dim"), None);
    }
}
