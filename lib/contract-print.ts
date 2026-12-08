import type { Vehicle } from "./types";
import { formatDate, vehicleLabel } from "./utils";

type ContractLabels = {
  title: string;
  vehicle: string;
  plate: string;
  year: string;
  color: string;
  category: string;
  insurance: string;
  oilChange: string;
  gearboxOil: string;
  client: string;
  phone: string;
  start: string;
  end: string;
  signatureAgency: string;
  signatureClient: string;
  printedAt: string;
};

export function printVehicleContract(
  vehicle: Vehicle,
  labels: ContractLabels,
  locale: "ar" | "fr" | "en" | "es" = "fr",
) {
  const win = window.open("", "_blank", "noopener,noreferrer,width=900,height=1100");
  if (!win) return;

  const dir = locale === "ar" ? "rtl" : "ltr";
  const stamp = formatDate(new Date().toISOString(), locale);
  const row = (label: string, value: string) =>
    `<tr><th>${label}</th><td>${value || "—"}</td></tr>`;

  win.document.write(`<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${labels.title} — ${vehicleLabel(vehicle)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 32px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    .sub { color: #666; margin-bottom: 24px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; }
    th, td { border: 1px solid #ddd; padding: 10px 12px; text-align: start; font-size: 14px; }
    th { width: 38%; background: #f6f7f9; font-weight: 600; }
    .signs { display: flex; justify-content: space-between; gap: 40px; margin-top: 48px; }
    .sign { flex: 1; border-top: 1px solid #111; padding-top: 10px; font-size: 13px; min-height: 72px; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <h1>OLT LOCATION</h1>
  <p class="sub">${labels.title}</p>
  <table>
    ${row(labels.vehicle, vehicleLabel(vehicle))}
    ${row(labels.plate, vehicle.plate)}
    ${row(labels.year, String(vehicle.year || ""))}
    ${row(labels.color, vehicle.color)}
    ${row(labels.category, vehicle.category)}
    ${row(labels.insurance, vehicle.insuranceExpiresAt ? formatDate(vehicle.insuranceExpiresAt, locale) : "—")}
    ${row(labels.oilChange, vehicle.oilChangeDueAt ? formatDate(vehicle.oilChangeDueAt, locale) : "—")}
    ${row(labels.gearboxOil, vehicle.gearboxOilDueAt ? formatDate(vehicle.gearboxOilDueAt, locale) : "—")}
    ${row(labels.client, "")}
    ${row(labels.phone, "")}
    ${row(labels.start, "")}
    ${row(labels.end, "")}
  </table>
  <div class="signs">
    <div class="sign">${labels.signatureAgency}</div>
    <div class="sign">${labels.signatureClient}</div>
  </div>
  <p class="sub" style="margin-top:32px">${labels.printedAt}: ${stamp}</p>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
