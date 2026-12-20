# Referencias técnicas y repositorios candidatos
Revisión documental inicial realizada el 19/12/2026. No se han compilado estos proyectos ni auditado su código. Codex debe verificar licencias actuales, versiones, mantenibilidad, APIs, dependencias y pruebas antes de adoptar componentes. No se propone un fork obligatorio.

| Referencia | URL | Uso |
|---|---|---|
| nscan | https://github.com/shellrow/nscan | Referencia Rust de descubrimiento de hosts/servicios; evaluar motor y dependencias. |
| Happy IP Scanner | https://github.com/nikhilakki/happy-ip-scanner | Referencia Rust/Tokio de scanner y UX; usa egui, no Tauri. |
| Angry IP Scanner | https://github.com/angryip/ipscan | Referencia de organización del escaneo y columnas; Java; no copiar sin revisar licencia. |
| WMI-rs | https://github.com/ohadravid/wmi-rs | Candidato principal para inventario WMI en Windows. |
| WMIConnection | https://docs.rs/wmi/latest/wmi/struct.WMIConnection.html | Documenta conexiones remotas con credenciales; verificar versión fijada, COM y seguridad. |
| Open-AudIT | https://github.com/Opmantek/open-audit | Referencia funcional de inventario por red; stack distinto y Nmap, no adoptarlo como base sin evaluación. |
| Lansweeper | https://docs.lansweeper.com/classic/docs/how-lansweeper-scans-antivirus-information | Consulta de antivirus vía WMI Security Center; no garantiza cobertura universal. |
| Tauri | https://v2.tauri.app/concept/architecture/ | Arquitectura desktop Rust/webview. |
| Tauri IPC | https://v2.tauri.app/develop/calling-rust/ | Comandos. |
| Tauri channels | https://v2.tauri.app/develop/calling-frontend/ | Progreso incremental. |
| Microsoft WMI | https://learn.microsoft.com/en-us/windows/win32/wmisdk/connecting-to-wmi-on-a-remote-computer | Requisitos de acceso remoto. |
| Seguridad WMI | https://learn.microsoft.com/en-us/windows/win32/wmisdk/securing-a-remote-wmi-connection | Seguridad DCOM y namespace. |
| Microsoft WinRM | https://learn.microsoft.com/en-us/windows/desktop/winrm/portal | Transporte alternativo. |
| Software Windows | https://learn.microsoft.com/en-us/powershell/scripting/samples/working-with-software-installations | Inventario por registro y riesgos de Win32_Product. |
| IcmpSendEcho2 | https://learn.microsoft.com/en-us/windows/desktop/api/icmpapi/nf-icmpapi-icmpsendecho2 | API ICMP nativa. |
| SendARP | https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-sendarp | Alcance local de ARP. |
| Palo Alto KB | https://knowledgebase.paloaltonetworks.com/KCSArticleDetail?id=kA14u0000004OGWCA2 | Evidencia documental de directorio de producto en versiones concretas; solo referencia, no ejecutar acciones de control del agente. |

## Decisión a tomar en F0
Probar si Windows Native APIs + Tokio + WMI-rs cubren descubrimiento e inventario sin herramientas externas. Comparar con nscan/Happy IP Scanner para evitar reinventar lógica comprobada, pero conservar solo componentes compatibles con límites y licencia. No imponer Python/Nmap/Npcap; evaluar pywinrm u otro componente únicamente si existe una brecha concreta que no cubra Rust/CIM de forma segura. Para cada componente registrar URL, commit/release, licencia SPDX verificada, dependencia transitiva, soporte, PoC, riesgos y decisión. Mantener atribuciones y avisos de terceros. No usar marcas comerciales como nombre propio del producto.
