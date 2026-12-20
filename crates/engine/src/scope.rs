use ipnet::Ipv4Net;
use serde::Serialize;
use std::{collections::BTreeSet, net::Ipv4Addr};

pub const LIMIT: usize = 1024;
const TOO_LARGE: &str = "El máximo es de 1024 direcciones únicas.";
const INVALID: &str = "Usa una IPv4, una red CIDR alineada o un intervalo inicio-fin.";
const OUTSIDE: &str =
    "Incluye una IP fuera del segmento privado o una dirección de red o difusión.";

#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct Interface {
    pub index: u32,
    pub name: String,
    pub ip: Ipv4Addr,
    pub prefix: u8,
}

impl Interface {
    pub fn network(&self) -> Result<Ipv4Net, &'static str> {
        let net = Ipv4Net::new(self.ip, self.prefix).map_err(|_| OUTSIDE)?;
        let min_prefix = match self.ip.octets() {
            [10, ..] => 8,
            [172, 16..=31, ..] => 12,
            [192, 168, ..] => 16,
            _ => return Err(OUTSIDE),
        };
        if self.prefix < min_prefix || self.index == 0 {
            return Err(OUTSIDE);
        }
        Ok(net.trunc())
    }
}

fn bounds(term: &str) -> Result<(u32, u32), &'static str> {
    let ip = |s: &str| {
        s.trim()
            .parse::<Ipv4Addr>()
            .map(u32::from)
            .map_err(|_| INVALID)
    };
    if term.contains('/') {
        let net = term.parse::<Ipv4Net>().map_err(|_| INVALID)?;
        if net.addr() != net.network() {
            return Err("El CIDR debe comenzar en la dirección de red.");
        }
        let offset = u32::from(net.prefix_len() < 31);
        return Ok((
            u32::from(net.network()) + offset,
            u32::from(net.broadcast()) - offset,
        ));
    }
    if let Some((a, b)) = term.split_once('-') {
        return Ok((ip(a)?, ip(b)?));
    }
    let single = ip(term)?;
    Ok((single, single))
}

/// Never expand an unbounded input, even if it contains only duplicates.
pub fn plan(spec: &str, interface: &Interface) -> Result<Vec<Ipv4Addr>, &'static str> {
    let network = interface.network()?;
    if spec.len() > LIMIT * 16 || spec.trim().is_empty() {
        return Err(INVALID);
    }
    let mut unique = BTreeSet::new();
    for term in spec.split([',', '\n']) {
        let (lo, hi) = bounds(term.trim())?;
        if hi < lo {
            return Err("El inicio del intervalo supera al final.");
        }
        if hi - lo >= LIMIT as u32 {
            return Err(TOO_LARGE);
        }
        let (first, last) = (Ipv4Addr::from(lo), Ipv4Addr::from(hi));
        if !network.contains(&first)
            || !network.contains(&last)
            || (network.prefix_len() < 31
                && (first == network.network() || last == network.broadcast()))
        {
            return Err(OUTSIDE);
        }
        for addr in lo..=hi {
            unique.insert(Ipv4Addr::from(addr));
            if unique.len() > LIMIT {
                return Err(TOO_LARGE);
            }
        }
    }
    Ok(unique.into_iter().collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn nic(prefix: u8) -> Interface {
        Interface {
            index: 1,
            name: "Lab".into(),
            ip: Ipv4Addr::new(10, 2, 0, 8),
            prefix,
        }
    }
    #[test]
    fn cidrs_intervals_and_overlaps() {
        assert_eq!(
            plan("10.2.0.0/24,10.2.0.8,10.2.0.7 - 10.2.0.15", &nic(24))
                .unwrap()
                .len(),
            254
        );
        assert_eq!(plan("10.2.0.8/31,10.2.0.8/32", &nic(31)).unwrap().len(), 2);
        assert_eq!(plan("10.2.0.8/32", &nic(32)).unwrap().len(), 1);
        assert_eq!(plan("10.2.0.1-10.2.4.0", &nic(16)).unwrap().len(), LIMIT);
        assert_eq!(plan("10.2.0.1-10.2.4.0,10.2.4.1", &nic(16)), Err(TOO_LARGE));
    }
    #[test]
    fn selection_round_trips_at_limit() {
        let targets = plan("10.2.100.1-10.2.104.0", &nic(16)).unwrap();
        let selected = targets
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(",");
        assert_eq!(plan(&selected, &nic(16)).unwrap(), targets);
        assert!(plan(&" ".repeat(LIMIT * 16 + 1), &nic(16)).is_err());
    }
    #[test]
    fn invalid_before_work() {
        for invalid in [
            "",
            "10.2.0.1,",
            "0.0.0.0/0",
            "10.2.0.0/16",
            "10.2.0.1/24",
            "10.2.0.20-10.2.0.10",
            "::1",
            "10.3.0.1",
            "192.0.2.1",
            "10.2.0.0",
            "10.2.0.255",
            "10.2.0.9-10.2.1.1",
            "host.local",
            "255.255.255.255",
            "224.0.0.1",
            "127.0.0.1",
        ] {
            assert!(plan(invalid, &nic(24)).is_err(), "{invalid}");
        }
        assert!(plan("10.2.0.1", &nic(7)).is_err());
        assert!(
            plan(
                "192.0.2.1",
                &Interface {
                    ip: Ipv4Addr::new(192, 0, 2, 1),
                    ..nic(24)
                }
            )
            .is_err()
        );
    }
}
