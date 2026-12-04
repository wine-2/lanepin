use std::time::Duration;
use url::Url;

/// Normalizes a public Google Sheets URL (edit/view/pubhtml) into a direct CSV export URL.
/// Rejects non-HTTPS URLs and localhost/loopback addresses.
pub fn normalize_and_validate_csv_url(raw_url: &str) -> Result<String, String> {
    let trimmed = raw_url.trim();
    let parsed = Url::parse(trimmed).map_err(|e| format!("Invalid URL: {}", e))?;

    if parsed.scheme() != "https" {
        return Err("Only HTTPS URLs are allowed for external sheet imports".to_string());
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| "URL must contain a valid host".to_string())?
        .to_lowercase();

    if host == "localhost"
        || host == "127.0.0.1"
        || host == "::1"
        || host == "[::1]"
        || host.ends_with(".local")
    {
        return Err("Localhost URLs are not allowed for external sheet imports".to_string());
    }

    // Handle Google Sheets URLs
    if host == "docs.google.com" {
        let path = parsed.path();
        // Published to web: /spreadsheets/d/e/<PUB_ID>/pubhtml -> /pub?output=csv
        if path.contains("/spreadsheets/d/e/") {
            let base_path = if let Some(idx) = path.find("/pubhtml") {
                format!("{}/pub", &path[..idx])
            } else if path.ends_with("/pub") {
                path.to_string()
            } else {
                path.to_string()
            };
            let mut gid: Option<String> = None;
            for (k, v) in parsed.query_pairs() {
                if k == "gid" {
                    gid = Some(v.to_string());
                }
            }
            let mut out = format!("https://docs.google.com{}?output=csv", base_path);
            if let Some(g) = gid {
                out.push_str(&format!("&gid={}", g));
            }
            return Ok(out);
        }

        // Standard share URL: /spreadsheets/d/<SHEET_ID>/edit#gid=123
        if let Some(rest) = path.strip_prefix("/spreadsheets/d/") {
            let sheet_id = rest.split('/').next().unwrap_or("");
            if !sheet_id.is_empty() && sheet_id != "e" {
                let mut gid: Option<String> = None;
                for (k, v) in parsed.query_pairs() {
                    if k == "gid" {
                        gid = Some(v.to_string());
                    }
                }
                if gid.is_none() {
                    if let Some(frag) = parsed.fragment() {
                        for part in frag.split('&') {
                            if let Some(val) = part.strip_prefix("gid=") {
                                if !val.is_empty() {
                                    gid = Some(val.to_string());
                                }
                            }
                        }
                    }
                }
                let mut out = format!(
                    "https://docs.google.com/spreadsheets/d/{}/export?format=csv",
                    sheet_id
                );
                if let Some(g) = gid {
                    out.push_str(&format!("&gid={}", g));
                }
                return Ok(out);
            }
        }
    }

    Ok(parsed.to_string())
}

/// Fetches CSV text from an external HTTPS URL using STRICT TLS verification.
/// Completely isolated from the localhost Live Client Data API client.
pub async fn fetch_remote_csv(raw_url: &str) -> Result<(String, String), String> {
    let normalized = normalize_and_validate_csv_url(raw_url)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("LanePin/0.1")
        .build()
        .map_err(|e| format!("Failed to initialize HTTPS client: {}", e))?;

    let resp = client
        .get(&normalized)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch sheet CSV: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Sheet server returned HTTP {}. Make sure the Google Sheet is shared as 'Anyone with the link can view'.",
            resp.status().as_u16()
        ));
    }

    let text = resp
        .text()
        .await
        .map_err(|e| format!("Failed to read CSV response body: {}", e))?;

    Ok((normalized, text))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_google_sheet_edit_url_with_gid() {
        let url = "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#gid=4242";
        let out = normalize_and_validate_csv_url(url).expect("valid");
        assert_eq!(
            out,
            "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/export?format=csv&gid=4242"
        );
    }

    #[test]
    fn normalizes_google_sheet_pubhtml_url() {
        let url = "https://docs.google.com/spreadsheets/d/e/2PACX-12345/pubhtml?gid=99&single=true";
        let out = normalize_and_validate_csv_url(url).expect("valid");
        assert_eq!(
            out,
            "https://docs.google.com/spreadsheets/d/e/2PACX-12345/pub?output=csv&gid=99"
        );
    }

    #[test]
    fn rejects_http_and_localhost_urls() {
        assert!(normalize_and_validate_csv_url("http://docs.google.com/spreadsheets/d/123/edit").is_err());
        assert!(normalize_and_validate_csv_url("https://127.0.0.1:2999/liveclientdata/allgamedata").is_err());
        assert!(normalize_and_validate_csv_url("https://localhost/test.csv").is_err());
    }
}
