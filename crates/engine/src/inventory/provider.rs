//! Transport abstraction separating administrative read mechanisms from
//! evidence classification and presentation.
use super::Status;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Transport {
    #[default]
    WinRmKerberos,
    DcomWmi,
    Auto,
}

#[derive(Debug, Clone, Copy, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderMeta {
    pub id: &'static str,
    pub label: &'static str,
    pub limitations: &'static str,
}

pub const LOCAL_PROVIDER: ProviderMeta = ProviderMeta {
    id: "local-wmi-hklm",
    label: "WMI y HKLM locales",
    limitations: "Solo lee la estación local con la sesión actual; no incluye software de perfiles de usuario.",
};

pub const WINRM_PROVIDER: ProviderMeta = ProviderMeta {
    id: "cim-winrm-kerberos",
    label: "CIM · WinRM + Kerberos",
    limitations: "Requiere dominio AD, DNS único, WinRM habilitado por TI (5985/5986) y permisos de lectura.",
};

pub const DCOM_PROVIDER: ProviderMeta = ProviderMeta {
    id: "cim-dcom-kerberos",
    label: "CIM · DCOM + Kerberos",
    limitations: "Requiere dominio AD, DNS único, TCP 135 y puertos RPC dinámicos con privacidad de paquete (CVE-2021-26414).",
};

pub fn meta(remote: bool, transport: Transport) -> ProviderMeta {
    if !remote {
        LOCAL_PROVIDER
    } else if transport == Transport::DcomWmi {
        DCOM_PROVIDER
    } else {
        WINRM_PROVIDER
    }
}

/// Only transport unavailability may fall back from WinRM to DCOM.
/// Authentication, authorization, identity mismatch and timeout failures
/// must never trigger a second connection attempt.
pub fn fallback_allowed(status: Status) -> bool {
    matches!(status, Status::Unreachable | Status::Unsupported)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fallback_never_retries_auth_access_identity_or_timeout() {
        assert!(fallback_allowed(Status::Unreachable));
        assert!(fallback_allowed(Status::Unsupported));
        for forbidden in [
            Status::AuthFailed,
            Status::AccessDenied,
            Status::IdentityMismatch,
            Status::Timeout,
            Status::Error,
            Status::Partial,
            Status::Success,
            Status::NotAttempted,
        ] {
            assert!(!fallback_allowed(forbidden), "{forbidden:?}");
        }
    }
}
