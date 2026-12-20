import type { EventType } from "@/lib/constants";
import { STUDENT_TYPE_LABELS } from "@/lib/visibility";
import { TYPE_STYLES } from "./TypeBadge";

export function TypeLegend({ types, showPersonal = false }: { types: readonly EventType[]; showPersonal?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-stone-600" aria-label="Color key">
      {types.map((t) => (
        <li key={t} className="flex items-center gap-1.5">
          <span className={`size-2 rounded-full ${TYPE_STYLES[t].dot}`} aria-hidden="true" />
          {STUDENT_TYPE_LABELS[t]}
        </li>
      ))}
      {showPersonal && (
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-dashed border-brand-700 bg-white" aria-hidden="true" />
          Personal
        </li>
      )}
    </ul>
  );
}
