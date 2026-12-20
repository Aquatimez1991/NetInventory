//! Read-only Windows providers. Nothing runs on initialization.
pub mod discovery;
pub mod inventory;
pub mod job;
mod names;
pub mod scope;
pub use names::domain;
