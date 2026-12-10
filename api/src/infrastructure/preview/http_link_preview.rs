use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;
use std::time::Duration;

use async_trait::async_trait;

use crate::domain::ports::{LinkPreview, LinkPreviewPort};

pub struct HttpLinkPreview {
    client: reqwest::Client,
    cache: Mutex<HashMap<String, LinkPreview>>,
}

impl HttpLinkPreview {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(4))
            .redirect(reqwest::redirect::Policy::limited(3))
            .user_agent("HarbourBoard/0.1")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());
        Self {
            client,
            cache: Mutex::new(HashMap::new()),
        }
    }
}

impl Default for HttpLinkPreview {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl LinkPreviewPort for HttpLinkPreview {
    async fn lookup(&self, url: &str) -> Option<LinkPreview> {
        let url = url.trim();
        if !allowed_preview_url(url) {
            return None;
        }
        if let Some(cached) = self.cache.lock().ok().and_then(|cache| cache.get(url).cloned()) {
            return Some(cached);
        }

        let response = self.client.get(url).send().await.ok()?;
        if !response.status().is_success() {
            return None;
        }
        let final_url = response.url().to_string();
        if !allowed_preview_url(&final_url) {
            return None;
        }
        let html = response.text().await.ok()?;
        let preview = parse_link_preview(&html, &final_url);
        if let Ok(mut cache) = self.cache.lock() {
            cache.insert(url.to_string(), preview.clone());
        }
        Some(preview)
    }
}

pub fn parse_link_preview(html: &str, page_url: &str) -> LinkPreview {
    let image = meta_content(html, &["og:image", "twitter:image"])
        .and_then(|raw| resolve_url(page_url, &raw));
    LinkPreview {
        title: meta_content(html, &["og:title", "twitter:title"]),
        description: meta_content(html, &["og:description", "twitter:description"]),
        image_url: image,
        site_name: meta_content(html, &["og:site_name"]),
    }
}

fn allowed_preview_url(url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(url) else {
        return false;
    };
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let host = host.trim_matches(['[', ']']).to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".local") || host == "0.0.0.0" {
        return false;
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        return is_public_ip(ip);
    }
    true
}

fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            !v4.is_private()
                && !v4.is_loopback()
                && !v4.is_link_local()
                && !v4.is_broadcast()
                && !v4.is_unspecified()
        }
        IpAddr::V6(v6) => !v6.is_loopback() && !v6.is_unspecified() && !v6.is_unique_local(),
    }
}

fn resolve_url(page_url: &str, value: &str) -> Option<String> {
    let value = value.trim();
    if value.is_empty() {
        return None;
    }
    if value.starts_with("https://") || value.starts_with("http://") {
        return Some(value.to_string());
    }
    let base = reqwest::Url::parse(page_url).ok()?;
    base.join(value).ok().map(|url| url.to_string())
}

fn meta_content(html: &str, keys: &[&str]) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let mut search_from = 0;
    while let Some(rel) = lower[search_from..].find("<meta") {
        let start = search_from + rel;
        let tag_end = lower[start..].find('>').map(|end| start + end + 1)?;
        let tag = &html[start..tag_end];
        let tag_lower = &lower[start..tag_end];
        let matches = keys.iter().any(|key| {
            tag_lower.contains(&format!("property=\"{key}\""))
                || tag_lower.contains(&format!("property='{key}'"))
                || tag_lower.contains(&format!("name=\"{key}\""))
                || tag_lower.contains(&format!("name='{key}'"))
        });
        if matches {
            if let Some(content) = attr_value(tag, "content") {
                let trimmed = decode_basic_entities(content.trim());
                if !trimmed.is_empty() {
                    return Some(trimmed);
                }
            }
        }
        search_from = tag_end;
    }
    None
}

fn attr_value<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let lower = tag.to_ascii_lowercase();
    let needle = format!("{name}=");
    let start = lower.find(&needle)? + needle.len();
    let rest = tag.get(start..)?;
    let bytes = rest.as_bytes();
    let quote = *bytes.first()?;
    if quote == b'"' || quote == b'\'' {
        let inner = rest.get(1..)?;
        let end = inner.find(quote as char)?;
        inner.get(..end)
    } else {
        let end = rest.find(|c: char| c.is_whitespace() || c == '>').unwrap_or(rest.len());
        rest.get(..end)
    }
}

fn decode_basic_entities(value: &str) -> String {
    value
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_link_preview_reads_open_graph_image() {
        let html = r#"
            <html><head>
              <meta property="og:site_name" content="Spectator">
              <meta property="og:title" content="Rings">
              <meta property="og:image" content="/images/hero.jpg">
            </head></html>
        "#;
        let preview = parse_link_preview(html, "https://spectator.com/story");
        assert_eq!(preview.site_name.as_deref(), Some("Spectator"));
        assert_eq!(preview.title.as_deref(), Some("Rings"));
        assert_eq!(
            preview.image_url.as_deref(),
            Some("https://spectator.com/images/hero.jpg")
        );
    }

    #[test]
    fn allowed_preview_url_rejects_local_targets() {
        assert!(allowed_preview_url("https://spectator.com/story"));
        assert!(!allowed_preview_url("http://127.0.0.1/secret"));
        assert!(!allowed_preview_url("http://localhost/secret"));
        assert!(!allowed_preview_url("file:///etc/passwd"));
    }
}
