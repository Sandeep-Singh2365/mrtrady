// Ready-made Australian compliance forms built on the conditional form engine.
import type { CField } from "@/lib/conditionalForms";

export type ComplianceForm = { kind: string; title: string; standard: string; fields: CField[] };

const yes = (field: string) => ({ field, equals: "yes" });

export const COMPLIANCE_FORMS: ComplianceForm[] = [
  {
    kind: "as3660", title: "Termite management (AS 3660.1)", standard: "AS 3660.1",
    fields: [
      { key: "structure", label: "Structure type", kind: "select", options: ["Slab on ground", "Suspended floor", "Mixed", "Extension"], rules: { required: true } },
      { key: "system", label: "Management system", kind: "select", options: ["Chemical soil barrier", "Physical barrier (sheet)", "Physical barrier (graded stone)", "Baiting / monitoring", "Reticulation system"], rules: { required: true } },
      { key: "area_lm", label: "Treated perimeter (linear m)", kind: "number" },
      { key: "evidence", label: "Live termites or damage found", kind: "yesno", rules: { required: true } },
      { key: "evidence_where", label: "Where was activity found", kind: "textarea", rules: { showIf: yes("evidence"), required: true } },
      { key: "evidence_photo", label: "Photo of activity", kind: "photo", rules: { showIf: yes("evidence"), required: true } },
      { key: "durable_notice", label: "Durable notice fixed in meter box", kind: "yesno", rules: { required: true } },
      { key: "notice_location", label: "Notice location", kind: "text", rules: { showIf: yes("durable_notice") } },
      { key: "next_inspection", label: "Next inspection due", kind: "date", rules: { required: true }, hint: "AS 3660.1 recommends at least every 12 months." },
      { key: "comments", label: "Recommendations", kind: "textarea" },
    ],
  },
  {
    kind: "as4349", title: "Timber pest inspection (AS 4349.3)", standard: "AS 4349.3",
    fields: [
      { key: "areas", label: "Areas inspected", kind: "textarea", rules: { required: true }, hint: "Interior, exterior, roof void, subfloor, outbuildings, grounds (50 m)." },
      { key: "restricted", label: "Areas not accessible / restricted", kind: "textarea" },
      { key: "termites", label: "Active subterranean termites found", kind: "yesno", rules: { required: true } },
      { key: "termite_details", label: "Termite location & species", kind: "textarea", rules: { showIf: yes("termites"), required: true } },
      { key: "damage", label: "Timber damage found", kind: "yesno", rules: { required: true } },
      { key: "damage_details", label: "Damage details", kind: "textarea", rules: { showIf: yes("damage"), required: true } },
      { key: "borers", label: "Borers found", kind: "yesno" },
      { key: "decay", label: "Fungal decay found", kind: "yesno" },
      { key: "conducive", label: "Conducive conditions (moisture, ventilation, timber in contact)", kind: "textarea" },
      { key: "risk", label: "Overall termite risk", kind: "select", options: ["Low", "Moderate", "High", "Extreme"], rules: { required: true } },
      { key: "moisture_meter", label: "Moisture meter used", kind: "yesno" },
      { key: "thermal", label: "Thermal camera used", kind: "yesno" },
      { key: "next_inspection", label: "Next inspection recommended", kind: "date", rules: { required: true } },
    ],
  },
  {
    kind: "flea_tick", title: "Flea & tick treatment (end of lease)", standard: "End of lease",
    fields: [
      { key: "areas", label: "Areas treated", kind: "textarea", rules: { required: true }, hint: "Carpets, floors, yard, under house, pet areas." },
      { key: "pets_present", label: "Pets on property", kind: "yesno", rules: { required: true } },
      { key: "pets_advice", label: "Re-entry advice given to tenant", kind: "text", rules: { requiredIf: yes("pets_present") } },
      { key: "vacuumed", label: "Carpets vacuumed before treatment", kind: "yesno" },
      { key: "re_entry", label: "Re-entry time (hours)", kind: "number", rules: { required: true } },
      { key: "warranty_days", label: "Warranty (days)", kind: "number" },
      { key: "certificate_for", label: "Certificate issued to (agent / landlord)", kind: "text", rules: { required: true } },
    ],
  },
  {
    kind: "gas_check", title: "Gas safety check", standard: "AS/NZS 5601",
    fields: [
      { key: "leak", label: "Gas leak detected", kind: "yesno", rules: { required: true } },
      { key: "leak_photo", label: "Photo of leak", kind: "photo", rules: { showIf: yes("leak"), required: true } },
      { key: "pressure", label: "Pressure test reading (kPa)", kind: "number", rules: { requiredIf: yes("leak") } },
      { key: "isolated", label: "Supply isolated & tagged", kind: "yesno", rules: { showIf: yes("leak"), required: true } },
      { key: "co_test", label: "CO spillage test passed", kind: "yesno", rules: { required: true } },
      { key: "notes", label: "Notes", kind: "textarea" },
    ],
  },
];

export const formByKind = (k: string) => COMPLIANCE_FORMS.find((f) => f.kind === k);
