//! A PTR from the local resolver cache is a hint, never authorization.
use std::{net::Ipv4Addr, ptr::null_mut};
use windows_sys::Win32::{NetworkManagement::Dns::*, System::SystemInformation::*};

fn computer_name(kind: COMPUTER_NAME_FORMAT) -> Option<String> {
    let mut buffer = [0u16; 256];
    let mut n = buffer.len() as u32;
    // SAFETY: n is the capacity in wide characters, then length without NUL.
    if unsafe { GetComputerNameExW(kind, buffer.as_mut_ptr(), &mut n) } == 0 || n == 0 {
        return None;
    }
    String::from_utf16(&buffer[..n as usize]).ok()
}

pub fn domain() -> Option<String> {
    computer_name(ComputerNameDnsDomain)
}

pub(crate) fn hint(local: bool, ip: Ipv4Addr) -> Option<String> {
    if local {
        return computer_name(ComputerNameDnsHostname);
    }
    let [a, b, c, d] = ip.octets();
    let ptr: Vec<_> = format!("{d}.{c}.{b}.{a}.in-addr.arpa.")
        .encode_utf16()
        .chain([0])
        .collect();
    let mut first = null_mut();
    // SAFETY: DnsQuery_W returns a list in wide format despite the binding's
    // DNS_RECORDA pointer. Only the PTR union member is accessed for PTRs.
    unsafe {
        let status = DnsQuery_W(
            ptr.as_ptr(),
            DNS_TYPE_PTR,
            DNS_QUERY_NO_WIRE_QUERY,
            null_mut(),
            &mut first,
            null_mut(),
        );
        if first.is_null() {
            return None;
        }
        let mut next = first.cast::<DNS_RECORDW>();
        let mut name = None;
        while status == 0 && !next.is_null() {
            let row = &*next;
            next = row.pNext;
            if row.wType != DNS_TYPE_PTR {
                continue;
            }
            let p = row.Data.PTR.pNameHost;
            if p.is_null() {
                continue;
            }
            if let Some(n) = (0..=254).find(|&i| *p.add(i) == 0) {
                let raw = String::from_utf16_lossy(std::slice::from_raw_parts(p, n));
                let value = raw.trim_end_matches('.');
                if valid_dns(value) {
                    name = Some(value.to_owned());
                    break;
                }
            }
        }
        DnsFree(first.cast(), DnsFreeRecordList);
        name
    }
}

fn valid_dns(name: &str) -> bool {
    name.len() <= 253
        && name.split('.').all(|label| {
            !label.is_empty()
                && label.len() <= 63
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label
                    .bytes()
                    .all(|ch| ch.is_ascii_alphanumeric() || ch == b'-')
        })
}

pub(crate) fn approved_name(input: &str, domain: &str) -> bool {
    valid_dns(input)
        && input.split_once('.').is_some_and(|(host, suffix)| {
            suffix.eq_ignore_ascii_case(domain)
                && !host.eq_ignore_ascii_case("localhost")
                && host.bytes().any(|c| c.is_ascii_alphabetic())
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn name_is_a_single_computer_in_the_local_dns_domain() {
        for bad in [
            "192.168.0.5",
            "12.lab.test",
            "localhost.lab.test",
            "pc",
            "pc.lab.test.evil",
            "user@pc.lab.test",
            "pc;ls.lab.test",
            "pc..lab.test",
            "*.lab.test",
            "pc.lab.test:123",
            "pc.lab.test/",
        ] {
            assert!(!approved_name(bad, "lab.test"));
        }
        assert!(approved_name("PC-01.LAB.test", "lab.test"));
        assert!(!approved_name("PC-01.LAB.test", ""));
    }
}
