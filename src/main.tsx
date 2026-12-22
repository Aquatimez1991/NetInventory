import { invoke, isTauri } from "@tauri-apps/api/core";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import type { Gateway } from "./model";

const gateway: Gateway = {
  saveCard: (at) => invoke("save_local_card", { at }),
  list: () =>
    isTauri()
      ? invoke("list_interfaces")
      : Promise.reject("Abre NetInventory en Windows para acceder a las interfaces locales."),
  preview: ({ index, ip }, spec, mode) => invoke("preview_scope", { index, ip, spec, mode }),
  start: (id, approved) => invoke("start_scan", { id, approved }),
  update: (id, action) => invoke("change_scan", { id, action }),
  snapshot: (id) => invoke("get_snapshot", { id }),
  exportReport: (id, format, edition) => invoke("export_report", { id, format, edition }),
  exportCsv: (id) => invoke("export_coverage_csv", { id }),
  verify: (id, target) => invoke("verify_selected", { request: { id, ...target, approved: true } }),
  inspect: (mode, ip) =>
    isTauri()
      ? invoke("check_workstation", { mode, ip })
      : Promise.reject("La revisión requiere la aplicación de Windows."),
};
const root = document.getElementById("root");
if (root) createRoot(root).render(<App api={gateway} />);
