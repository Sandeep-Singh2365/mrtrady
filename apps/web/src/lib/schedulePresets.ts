// One-tap scheduling presets (ServiceM8/Jobber style). Pure so it can be tested.
export type Preset = { label: string; at: Date };

function at(base: Date, days: number, hour: number) {
  const d = new Date(base); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d;
}

export function schedulePresets(now: Date = new Date()): Preset[] {
  const nextMonday = (8 - now.getDay()) % 7 || 7;
  const plusHour = new Date(now); plusHour.setMinutes(0, 0, 0); plusHour.setHours(plusHour.getHours() + 1);
  const list: Preset[] = [];
  if (now.getHours() < 9) list.push({ label: "Today 9am", at: at(now, 0, 9) });
  if (now.getHours() < 13) list.push({ label: "Today 1pm", at: at(now, 0, 13) });
  list.push({ label: "+1 hour", at: plusHour });
  list.push({ label: "Tomorrow 8am", at: at(now, 1, 8) });
  list.push({ label: "Tomorrow 1pm", at: at(now, 1, 13) });
  list.push({ label: "Next Monday", at: at(now, nextMonday, 8) });
  return list;
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
