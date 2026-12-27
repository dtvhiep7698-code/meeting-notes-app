import { type Directory, File } from "expo-file-system";

const partialSuffix = ".part";

export function writeSafely(directory: Directory, fileName: string, content: string): void {
  const partial = new File(directory, `${fileName}${partialSuffix}`);
  if (partial.exists) partial.delete();
  partial.create();
  partial.writeSync(content);
  partial.moveSync(new File(directory, fileName), { overwrite: true });
}

export function recoverPartials(directory: Directory): void {
  for (const entry of directory.list()) {
    if (!(entry instanceof File) || !entry.name.endsWith(partialSuffix)) continue;
    const target = new File(directory, entry.name.slice(0, -partialSuffix.length));
    const isTargetLost = !target.exists || target.size === 0;
    if (isTargetLost && entry.size > 0) entry.moveSync(target, { overwrite: true });
    else entry.delete();
  }
}
