import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { schema, initial, Config } from "./time";
const io = (cmd: string, data: string | null) =>
  invoke<string | null>(cmd, { data });
export const startup = (enable: boolean | null = null) =>
  invoke<boolean>("startup", { enable });
export const startDrag = () => getCurrentWindow().startDragging();
export const hide = () => getCurrentWindow().hide();
export const pin = (v: boolean) => getCurrentWindow().setAlwaysOnTop(v);
export async function load() {
  const raw = await io("database", null);
  const s = raw === null ? initial : schema.parse(JSON.parse(raw));
  if (raw === null) await save(s);
  await pin(s.pin);
  return s;
}
export const save = (s: Config) =>
  io("database", JSON.stringify(schema.parse(s)));
export const backup = (s: Config) => io("backup", JSON.stringify(s, null, 2));
export async function restore() {
  const raw = await io("backup", null);
  if (raw === null) return null;
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    throw Error("无法识别备份文件，原数据未修改");
  }
}
