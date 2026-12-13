import { SHORTCUTS } from "@/lib/shortcuts";
import { Kbd } from "./ui/Kbd";

export function ShortcutHelp() {
  return (
    <table className="w-full text-sm">
      <tbody>
        {SHORTCUTS.map((s) => (
          <tr key={s.keys} className="border-b border-line last:border-0">
            <td className="py-1.5 pr-4 align-top whitespace-nowrap">
              <Kbd>{s.keys}</Kbd>
            </td>
            <td className="py-1.5 text-ink-muted">{s.action}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
