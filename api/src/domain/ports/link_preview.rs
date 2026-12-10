use async_trait::async_trait;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct LinkPreview {
    pub title: Option<String>,
    pub description: Option<String>,
    pub image_url: Option<String>,
    pub site_name: Option<String>,
}

#[async_trait]
pub trait LinkPreviewPort: Send + Sync {
    async fn lookup(&self, url: &str) -> Option<LinkPreview>;
}
