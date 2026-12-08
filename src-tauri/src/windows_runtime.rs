use std::marker::PhantomData;
use std::path::PathBuf;
use webview2_com::Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString;
use windows::core::{w, HSTRING, PCWSTR, PWSTR};
use windows::Management::Core::ApplicationDataManager;
use windows::Win32::Foundation::APPMODEL_ERROR_NO_PACKAGE;
use windows::Win32::Storage::Packaging::Appx::{
    GetCurrentPackageFamilyName, PACKAGE_FAMILY_NAME_MAX_LENGTH,
};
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
    let Some(package_family_name) = current_package_family_name()? else {
        return Ok(None);
    };

    // Use an STA for the WinRT lookup on the future WebView2 UI thread.
    // LocalState is owned by Windows and removed with the package.
    let _apartment = WinRtApartment::initialize()?;
    let data = ApplicationDataManager::CreateForPackageFamily(&package_family_name)?;
    let path = data.LocalFolder()?.Path()?;
    Ok(Some(PathBuf::from(path.to_os_string())))
}

fn current_package_family_name() -> windows::core::Result<Option<HSTRING>> {
    // The maximum family name length excludes the terminating NUL.
    let mut buffer = [0u16; PACKAGE_FAMILY_NAME_MAX_LENGTH as usize + 1];
    let mut length = buffer.len() as u32;
    let status =
        unsafe { GetCurrentPackageFamilyName(&mut length, Some(PWSTR(buffer.as_mut_ptr()))) };
    if status == APPMODEL_ERROR_NO_PACKAGE {
        return Ok(None);
    }
    status.ok()?;

    // Windows reports the number of UTF-16 code units including the final NUL.
    Ok(Some(HSTRING::from_wide(&buffer[..length as usize - 1])))
}

// Keep the guard on the thread that initialized WinRT.
struct WinRtApartment(PhantomData<*mut ()>);

impl WinRtApartment {
    fn initialize() -> windows::core::Result<Self> {
        // Both S_OK and S_FALSE require a matching RoUninitialize on this thread.
        unsafe { RoInitialize(RO_INIT_SINGLETHREADED)? };
        Ok(Self(PhantomData))
    }
}

impl Drop for WinRtApartment {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unpackaged_process_has_no_package_local_data_dir() {
        assert_eq!(package_local_data_dir().unwrap(), None);
    }
}
