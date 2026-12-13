import { SHORTCUTS } from "@/lib/shortcuts";

export function ShortcutHelp() {
  return (
    <table className="w-full text-sm">
      <tbody>
        {SHORTCUTS.map((s) => (
          <tr key={s.keys} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
            <td className="py-1.5 pr-4 align-top whitespace-nowrap">
              <kbd className="rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-800">
                {s.keys}
              </kbd>
            </td>
            <td className="py-1.5 text-zinc-600 dark:text-zinc-400">{s.action}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
