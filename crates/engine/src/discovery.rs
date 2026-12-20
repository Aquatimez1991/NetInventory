use crate::scope::Interface;
use serde::Serialize;
use std::{
    net::Ipv4Addr,
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::{GetLastError, INVALID_HANDLE_VALUE},
    NetworkManagement::{IpHelper::*, Ndis::IfOperStatusUp},
    Networking::WinSock::*,
};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", tag = "state")]
pub enum Outcome {
    Observed { latency: u32, mac: Option<String> },
    NoResponse,
    Error { reason: &'static str },
}

pub fn interfaces() -> Result<Vec<Interface>, &'static str> {
    let mut table = null_mut();
    // SAFETY: IP Helper owns the variable-length table until FreeMibTable.
    // AF_INET selects the IPv4 union member. All strings and rows are copied.
    unsafe {
        if GetUnicastIpAddressTable(AF_INET, &mut table) != 0 || table.is_null() {
            return Err("Windows no pudo enumerar las interfaces IPv4.");
        }
        let rows = std::slice::from_raw_parts(
            std::ptr::addr_of!((*table).Table).cast::<MIB_UNICASTIPADDRESS_ROW>(),
            (*table).NumEntries as usize,
        );
        let mut result = Vec::new();
        for row in rows {
            if row.DadState != IpDadStatePreferred || row.SkipAsSource {
                continue;
            }
            let mut adapter = MIB_IF_ROW2 {
                InterfaceLuid: row.InterfaceLuid,
                ..Default::default()
            };
            if GetIfEntry2(&mut adapter) != 0 || adapter.OperStatus != IfOperStatusUp {
                continue;
            }
            let end = adapter
                .Alias
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(adapter.Alias.len());
            let interface = Interface {
                index: row.InterfaceIndex,
                name: String::from_utf16_lossy(&adapter.Alias[..end]),
                ip: Ipv4Addr::from(row.Address.Ipv4.sin_addr.S_un.S_addr.to_ne_bytes()),
                prefix: row.OnLinkPrefixLength,
            };
            if interface.network().is_ok() {
                result.push(interface)
            }
        }
        FreeMibTable(table.cast());
        Ok(result)
    }
}

fn socket(ip: Ipv4Addr) -> SOCKADDR_INET {
    let mut v4 = SOCKADDR_IN {
        sin_family: AF_INET,
        ..Default::default()
    };
    v4.sin_addr.S_un.S_addr = u32::from_ne_bytes(ip.octets());
    SOCKADDR_INET { Ipv4: v4 }
}

pub(crate) fn direct(interface: &Interface, ip: Ipv4Addr) -> bool {
    let mut route = MIB_IPFORWARD_ROW2::default();
    let mut source = SOCKADDR_INET::default();
    // SAFETY: initialized IPv4 inputs and writable output buffers live across the call.
    unsafe {
        GetBestRoute2(
            null(),
            interface.index,
            &socket(interface.ip),
            &socket(ip),
            0,
            &mut route,
            &mut source,
        ) == 0
            && route.InterfaceIndex == interface.index
            && route.NextHop.si_family == AF_INET
            && route.NextHop.Ipv4.sin_addr.S_un.S_addr == 0
            && source.si_family == AF_INET
            && source.Ipv4.sin_addr.S_un.S_addr.to_ne_bytes() == interface.ip.octets()
    }
}

fn format_mac(on_link: bool, bytes: &[u8]) -> Option<String> {
    if !on_link || bytes.len() != 6 || bytes[0] & 1 != 0 || bytes == [0; 6] {
        return None;
    }
    Some(
        bytes
            .iter()
            .map(|b| format!("{b:02X}"))
            .collect::<Vec<_>>()
            .join(":"),
    )
}

fn neighbor(interface: &Interface, ip: Ipv4Addr) -> Option<String> {
    let mut row = MIB_IPNET_ROW2 {
        Address: socket(ip),
        InterfaceIndex: interface.index,
        ..Default::default()
    };
    // SAFETY: exact host and interface, caller-owned storage. Never resolve a gateway.
    if unsafe { GetIpNetEntry2(&mut row) } != 0 || row.State != NlnsReachable {
        return None;
    }
    format_mac(
        direct(interface, ip),
        row.PhysicalAddress
            .get(..row.PhysicalAddressLength as usize)?,
    )
}

fn interpret(status: u32, exact: bool, latency: u32) -> Outcome {
    match status {
        IP_SUCCESS if exact => Outcome::Observed { latency, mac: None },
        IP_REQ_TIMED_OUT | IP_DEST_HOST_UNREACHABLE | IP_DEST_NET_UNREACHABLE => {
            Outcome::NoResponse
        }
        _ => Outcome::Error {
            reason: "Windows no pudo confirmar la respuesta ICMP.",
        },
    }
}

/// Synchronous Windows API. Run only from a bounded worker after approval.
pub fn probe(interface: &Interface, ip: Ipv4Addr) -> Outcome {
    if crate::scope::plan(&ip.to_string(), interface).is_err() || !direct(interface, ip) {
        return Outcome::Error {
            reason: "No se pudo confirmar la ruta directa en esta interfaz.",
        };
    }
    let dest = u32::from_ne_bytes(ip.octets());
    let mut buffer = [0u64; 32];
    let payload = *b"NINV";
    // SAFETY: no event or APC, hence no pointers outlive the call. Aligned
    // buffer fits ICMP_ECHO_REPLY, payload and the extra error data. Close once.
    let mut outcome = unsafe {
        let handle = IcmpCreateFile();
        if handle == INVALID_HANDLE_VALUE {
            return Outcome::Error {
                reason: "Windows no pudo abrir ICMP.",
            };
        }
        let count = IcmpSendEcho2Ex(
            handle,
            null_mut(),
            None,
            null(),
            u32::from_ne_bytes(interface.ip.octets()),
            dest,
            payload.as_ptr().cast(),
            payload.len() as u16,
            null(),
            buffer.as_mut_ptr().cast(),
            size_of_val(&buffer) as u32,
            1000,
        );
        let failure = GetLastError();
        IcmpCloseHandle(handle);
        if count == 0 {
            interpret(failure, false, 0)
        } else {
            let reply = &*buffer.as_ptr().cast::<ICMP_ECHO_REPLY>();
            interpret(reply.Status, reply.Address == dest, reply.RoundTripTime)
        }
    };
    if let Outcome::Observed { ref mut mac, .. } = outcome {
        *mac = neighbor(interface, ip)
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn no_gateway_or_invalid_mac() {
        assert_eq!(
            format_mac(true, &[2, 0, 0, 0, 1, 255]).as_deref(),
            Some("02:00:00:00:01:FF")
        );
        assert_eq!(format_mac(false, &[2, 0, 0, 0, 1, 255]), None);
        assert_eq!(format_mac(true, &[0; 6]), None);
        assert_eq!(format_mac(true, &[255; 6]), None);
    }
    #[test]
    fn require_success_from_exact_ip() {
        assert_eq!(
            interpret(0, true, 0),
            Outcome::Observed {
                latency: 0,
                mac: None
            }
        );
        assert!(matches!(interpret(0, false, 0), Outcome::Error { .. }));
        assert_eq!(interpret(IP_REQ_TIMED_OUT, false, 0), Outcome::NoResponse);
        assert!(matches!(interpret(5, false, 0), Outcome::Error { .. }));
    }
}
