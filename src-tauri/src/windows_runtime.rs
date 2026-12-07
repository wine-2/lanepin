use std::path::PathBuf;
use webview2_com::Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString;
use windows::core::{w, PCWSTR, PWSTR};
use windows::Storage::ApplicationData;
use windows::Win32::Foundation::{APPMODEL_ERROR_NO_PACKAGE, ERROR_INSUFFICIENT_BUFFER};
use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFamilyName;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_SINGLETHREADED};
use windows::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};

pub fn webview2_available() -> bool {
    let mut version = PWSTR::null();
    // The WebView2 loader allocates the version string with the COM task allocator.
    unsafe {
        let available = GetAvailableCoreWebView2BrowserVersionString(PCWSTR::null(), &mut version)
            .is_ok()
            && !version.is_null();
        CoTaskMemFree(Some(version.0.cast()));
        available
    }
}

pub fn show_startup_error(message: &str) {
    let text: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
    // The UTF-16 string is NUL-terminated and stays alive until the dialog closes.
    unsafe {
        MessageBoxW(None, PCWSTR(text.as_ptr()), w!("LanePin"), MB_OK | MB_ICONERROR);
    }
}

pub fn package_local_data_dir() -> windows::core::Result<Option<PathBuf>> {
    let mut length = 0;
    // A zero-length query distinguishes an unpackaged process without a buffer.
    let status = unsafe { GetCurrentPackageFamilyName(&mut length, None) };
    if status == APPMODEL_ERROR_NO_PACKAGE {
        return Ok(None);
    }
    if status != ERROR_INSUFFICIENT_BUFFER {
        status.ok()?;
    }

    // Use an STA for the WinRT lookup on the future WebView2 UI thread.
    // LocalState is owned by Windows and removed with the package.
    unsafe { RoInitialize(RO_INIT_SINGLETHREADED)? };
    let path = ApplicationData::Current()
        .and_then(|data| data.LocalFolder())
        .and_then(|folder| folder.Path())
        .map(|path| Some(PathBuf::from(path.to_os_string())));
    unsafe { RoUninitialize() };
    path
}
