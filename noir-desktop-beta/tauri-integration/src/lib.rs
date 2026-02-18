//! Noir Desktop Beta - Module d'intégration Tauri
//!
//! ## Intégration dans votre app Tauri
//!
//! Dans votre `main.rs` ou `lib.rs` principal :
//!
//! ```rust
//! mod feedback;
//!
//! fn main() {
//!     tauri::Builder::default()
//!         .invoke_handler(tauri::generate_handler![
//!             feedback::submit_feedback,
//!             feedback::get_system_info,
//!             // ... vos autres commandes
//!         ])
//!         .run(tauri::generate_context!())
//!         .expect("error while running tauri application");
//! }
//! ```
//!
//! ## Dépendances requises dans Cargo.toml
//!
//! ```toml
//! [dependencies]
//! serde = { version = "1", features = ["derive"] }
//! serde_json = "1"
//! reqwest = { version = "0.12", features = ["json"] }
//! os_info = "3"
//! tauri = { version = "2", features = [] }
//! ```

pub mod feedback;
