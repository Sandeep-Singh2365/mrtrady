// Built-in printable form templates (Australian trade paperwork). Businesses can add their own in Forms.
export type FormField = {
  id: string;
  label: string;
  type: "heading" | "text" | "textarea" | "date" | "check" | "table" | "signature";
  required?: boolean;
  columns?: string[];
  rows?: number;
};
export type FormTemplate = { id: string; name: string; kind: string; fields: FormField[] };

const sign = (who = "Worker"): FormField[] => [
  { id: "sign_name", label: `${who} name`, type: "text", required: true },
  { id: "sign", label: `${who} signature`, type: "signature", required: true },
];

export const FORM_LIBRARY: FormTemplate[] = [
  {
    id: "lib_take5", name: "Take 5 safety check", kind: "safety",
    fields: [
      { id: "h1", label: "1. Stop and think", type: "heading" },
      { id: "task", label: "Task", type: "text", required: true },
      { id: "h2", label: "2. Look for hazards", type: "heading" },
      ...["Working at heights", "Electrical / live services", "Asbestos or hazardous materials", "Confined space", "Manual handling", "Hot works", "Traffic / public"].map((l, i) => ({ id: `hz${i}`, label: l, type: "check" as const })),
      { id: "h3", label: "3. Control the risks", type: "heading" },
      { id: "controls", label: "Controls in place", type: "textarea", required: true },
      { id: "ok", label: "I am satisfied it is safe to start work", type: "check", required: true },
      ...sign(),
    ],
  },
  {
    id: "lib_swms", name: "JSA / SWMS", kind: "safety",
    fields: [
      { id: "h0", label: "Work details", type: "heading" },
      { id: "activity", label: "High-risk construction work", type: "text", required: true },
      { id: "location", label: "Work location", type: "text" },
      { id: "supervisor", label: "Supervisor", type: "text" },
      { id: "ppe", label: "PPE required", type: "text" },
      { id: "steps", label: "Job steps, hazards and controls", type: "table", columns: ["Job step", "Hazard", "Risk (L/M/H)", "Control measures", "Responsible"], rows: 5 },
      { id: "h9", label: "Sign-on (all workers have read and understood this SWMS)", type: "heading" },
      { id: "crew", label: "Workers", type: "table", columns: ["Name", "Licence / card no.", "Date"], rows: 3 },
      ...sign("Supervisor"),
    ],
  },
  {
    id: "lib_coc_elec", name: "Electrical Certificate of Compliance", kind: "certificate",
    fields: [
      { id: "h0", label: "Installation", type: "heading" },
      { id: "address", label: "Installation address", type: "text", required: true },
      { id: "owner", label: "Owner / occupier", type: "text" },
      { id: "work", label: "Description of electrical work", type: "textarea", required: true },
      { id: "h1", label: "Tests (AS/NZS 3000 / 3017)", type: "heading" },
      { id: "tests", label: "Test results", type: "table", columns: ["Circuit", "Continuity (Ω)", "Insulation (MΩ)", "Polarity", "RCD trip (ms)"], rows: 4 },
      { id: "c1", label: "Earthing system tested and compliant", type: "check", required: true },
      { id: "c2", label: "Work complies with AS/NZS 3000 and is safe to connect", type: "check", required: true },
      { id: "licence", label: "Electrical contractor licence no.", type: "text", required: true },
      { id: "date", label: "Date of test", type: "date", required: true },
      ...sign("Licensed electrician"),
    ],
  },
  {
    id: "lib_coc_gas", name: "Gas Compliance Certificate", kind: "certificate",
    fields: [
      { id: "address", label: "Installation address", type: "text", required: true },
      { id: "appliances", label: "Appliances", type: "table", columns: ["Appliance", "Make / model", "Gas type", "Input (MJ/h)"], rows: 3 },
      { id: "c1", label: "Gas leak test passed", type: "check", required: true },
      { id: "c2", label: "Ventilation and flueing compliant (AS/NZS 5601)", type: "check", required: true },
      { id: "pressure", label: "Operating pressure (kPa)", type: "text" },
      { id: "licence", label: "Gasfitter licence no.", type: "text", required: true },
      { id: "date", label: "Date", type: "date", required: true },
      ...sign("Licensed gasfitter"),
    ],
  },
  {
    id: "lib_coc_plumb", name: "Plumbing Compliance Certificate", kind: "certificate",
    fields: [
      { id: "address", label: "Property address", type: "text", required: true },
      { id: "work", label: "Type of plumbing work", type: "textarea", required: true },
      { id: "c1", label: "Water service pressure tested", type: "check" },
      { id: "c2", label: "Sanitary drainage tested", type: "check" },
      { id: "c3", label: "Backflow prevention installed / tested", type: "check" },
      { id: "c4", label: "Work complies with AS/NZS 3500 and the Plumbing Code of Australia", type: "check", required: true },
      { id: "licence", label: "Plumber licence no.", type: "text", required: true },
      { id: "date", label: "Date completed", type: "date", required: true },
      ...sign("Licensed plumber"),
    ],
  },
  {
    id: "lib_signoff", name: "Job completion sign-off", kind: "signoff",
    fields: [
      { id: "summary", label: "Work completed", type: "textarea", required: true },
      { id: "c1", label: "Work area left clean and safe", type: "check" },
      { id: "c2", label: "Client shown how to operate new equipment", type: "check" },
      { id: "date", label: "Date", type: "date" },
      ...sign("Client"),
    ],
  },
];
