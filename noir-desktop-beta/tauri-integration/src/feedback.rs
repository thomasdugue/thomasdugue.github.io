//! Module de feedback beta pour Noir Desktop (Tauri)
//!
//! Ce module fournit les commandes Tauri pour :
//! - Collecter les feedbacks des beta testeurs
//! - Les envoyer comme GitHub Issues via l'API GitHub
//! - Collecter automatiquement les infos système
//!
//! ## Configuration
//!
//! Ajouter dans le `.env` ou la config Tauri :
//! ```
//! NOIR_GITHUB_TOKEN=ghp_xxxx
//! NOIR_GITHUB_REPO=thomasdugue/noir-desktop-feedback
//! NOIR_BETA_VERSION=0.1.0-beta.1
//! ```

use serde::{Deserialize, Serialize};
use tauri::command;

/// Catégories de feedback
#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(rename_all = "lowercase")]
pub enum FeedbackCategory {
    Bug,
    Feature,
    Ux,
    Performance,
    Crash,
    Other,
}

impl FeedbackCategory {
    fn label(&self) -> &str {
        match self {
            Self::Bug => "bug",
            Self::Feature => "feature-request",
            Self::Ux => "ux-design",
            Self::Performance => "performance",
            Self::Crash => "crash",
            Self::Other => "feedback",
        }
    }

    fn emoji(&self) -> &str {
        match self {
            Self::Bug => "\u{1F41B}",
            Self::Feature => "\u{2728}",
            Self::Ux => "\u{1F3A8}",
            Self::Performance => "\u{26A1}",
            Self::Crash => "\u{1F4A5}",
            Self::Other => "\u{1F4AC}",
        }
    }
}

/// Niveaux de sévérité
#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

impl Severity {
    fn label(&self) -> &str {
        match self {
            Self::Low => "severity: low",
            Self::Medium => "severity: medium",
            Self::High => "severity: high",
            Self::Critical => "severity: critical",
        }
    }
}

/// Payload envoyé depuis le frontend
#[derive(Debug, Deserialize)]
pub struct FeedbackPayload {
    pub category: FeedbackCategory,
    pub title: String,
    pub description: String,
    pub severity: Option<Severity>,
    pub screenshot: Option<String>, // base64
    #[serde(default = "default_true")]
    pub include_sys_info: bool,
}

fn default_true() -> bool {
    true
}

/// Informations système collectées automatiquement
#[derive(Debug, Serialize)]
struct SystemInfo {
    os: String,
    os_version: String,
    arch: String,
    noir_version: String,
    memory_mb: u64,
    display: String,
}

fn collect_system_info() -> SystemInfo {
    let sys_info = os_info::get();

    SystemInfo {
        os: sys_info.os_type().to_string(),
        os_version: sys_info.version().to_string(),
        arch: std::env::consts::ARCH.to_string(),
        noir_version: env!("CARGO_PKG_VERSION").to_string(),
        memory_mb: {
            // Lecture basique de la mémoire
            #[cfg(target_os = "linux")]
            {
                std::fs::read_to_string("/proc/meminfo")
                    .ok()
                    .and_then(|s| {
                        s.lines()
                            .find(|l| l.starts_with("MemTotal"))
                            .and_then(|l| l.split_whitespace().nth(1))
                            .and_then(|v| v.parse::<u64>().ok())
                            .map(|kb| kb / 1024)
                    })
                    .unwrap_or(0)
            }
            #[cfg(target_os = "macos")]
            {
                use std::process::Command;
                Command::new("sysctl")
                    .arg("-n")
                    .arg("hw.memsize")
                    .output()
                    .ok()
                    .and_then(|o| String::from_utf8(o.stdout).ok())
                    .and_then(|s| s.trim().parse::<u64>().ok())
                    .map(|b| b / (1024 * 1024))
                    .unwrap_or(0)
            }
            #[cfg(target_os = "windows")]
            {
                0 // TODO: implémenter via Windows API
            }
        },
        display: String::from("N/A"), // Peut être enrichi via Tauri window API
    }
}

/// Configuration GitHub (chargée depuis les variables d'environnement)
struct GithubConfig {
    token: String,
    repo: String,
}

impl GithubConfig {
    fn from_env() -> Result<Self, String> {
        let token = std::env::var("NOIR_GITHUB_TOKEN")
            .map_err(|_| "NOIR_GITHUB_TOKEN non configuré".to_string())?;
        let repo = std::env::var("NOIR_GITHUB_REPO")
            .unwrap_or_else(|_| "thomasdugue/noir-desktop-feedback".to_string());
        Ok(Self { token, repo })
    }
}

/// Commande Tauri : soumettre un feedback
///
/// Appelée depuis le frontend via :
/// ```js
/// await window.__TAURI__.core.invoke('submit_feedback', { feedback: { ... } });
/// ```
#[command]
pub async fn submit_feedback(feedback: FeedbackPayload) -> Result<String, String> {
    let config = GithubConfig::from_env()?;

    // Construire le body de l'issue
    let mut body = String::new();

    // Header
    body.push_str(&format!(
        "## {} {}\n\n",
        feedback.category.emoji(),
        feedback.title
    ));

    // Description
    body.push_str("### Description\n\n");
    body.push_str(&feedback.description);
    body.push_str("\n\n");

    // Sévérité
    if let Some(ref severity) = feedback.severity {
        body.push_str(&format!("**Sévérité:** {}\n\n", severity.label()));
    }

    // System info
    if feedback.include_sys_info {
        let sys = collect_system_info();
        body.push_str("### Informations système\n\n");
        body.push_str(&format!("| Info | Valeur |\n|------|--------|\n"));
        body.push_str(&format!("| OS | {} {} |\n", sys.os, sys.os_version));
        body.push_str(&format!("| Architecture | {} |\n", sys.arch));
        body.push_str(&format!("| Version Noir | {} |\n", sys.noir_version));
        body.push_str(&format!("| Mémoire | {} MB |\n", sys.memory_mb));
        body.push_str("\n");
    }

    // Labels
    let mut labels = vec![
        "beta-feedback".to_string(),
        feedback.category.label().to_string(),
    ];
    if let Some(ref severity) = feedback.severity {
        labels.push(severity.label().to_string());
    }

    // Créer l'issue GitHub
    let issue = serde_json::json!({
        "title": format!("[Beta] {}", feedback.title),
        "body": body,
        "labels": labels,
    });

    let client = reqwest::Client::new();
    let response = client
        .post(format!(
            "https://api.github.com/repos/{}/issues",
            config.repo
        ))
        .header("Authorization", format!("Bearer {}", config.token))
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "Noir-Desktop-Beta")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .json(&issue)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let text = response.text().await.unwrap_or_default();
        return Err(format!("GitHub API error {}: {}", status, text));
    }

    let result: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("Erreur parsing: {}", e))?;

    Ok(result["html_url"]
        .as_str()
        .unwrap_or("submitted")
        .to_string())
}

/// Commande Tauri : récupérer les infos système (pour affichage dans le widget)
#[command]
pub fn get_system_info() -> Result<SystemInfo, String> {
    Ok(collect_system_info())
}
