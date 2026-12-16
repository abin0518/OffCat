use rusqlite::{Connection, OptionalExtension};
use std::path::Path;
pub fn access(path: &Path, data: Option<String>) -> rusqlite::Result<Option<String>> {
    let db = Connection::open(path)?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, body TEXT NOT NULL)",
    )?;
    if let Some(body) = data {
        db.execute("INSERT OR REPLACE INTO settings VALUES(1,?1)", [body])?;
        return Ok(None);
    }
    db.query_row("SELECT body FROM settings WHERE id=1", [], |row| row.get(0))
        .optional()
}
#[test]
fn reopen() {
    let path = std::env::temp_dir().join(format!("offcat-test-{}.sqlite", std::process::id()));
    assert_eq!(access(&path, None).unwrap(), None);
    for value in ["{}", "中文测试"] {
        access(&path, Some(value.into())).unwrap();
        assert_eq!(access(&path, None).unwrap().as_deref(), Some(value));
    }
    std::fs::remove_file(path).unwrap();
}
