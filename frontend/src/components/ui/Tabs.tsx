interface Tab<T extends string> { id: T; label: string; count?: number }
interface Props<T extends string> {
  tabs: Tab<T>[];
  active: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  return (
    <div role="tablist" className="flex gap-6 border-b border-line">
      {tabs.map((t) => {
        const selected = t.id === active;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.id)}
            className={`-mb-px border-b-2 pb-3 text-sm font-semibold transition-colors ${
              selected ? 'border-brand text-ink' : 'border-transparent text-ink-faint hover:text-ink'
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className="ml-2 rounded-full bg-black/5 px-2 py-0.5 text-xs text-ink-soft">{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
