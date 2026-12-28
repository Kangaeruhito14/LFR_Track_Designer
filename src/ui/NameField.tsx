/** Takes the place of a name while a person changes it. Enter, or leaving the field, keeps the new name. Escape does not. */
export function NameField({ label, name, maxLength, onRename, onDone }: {
  label: string; name: string; maxLength: number; onRename: (name: string) => unknown; onDone: () => void;
}) {
  const save = async (text: string) => {
    const next = text.trim();
    // The field stays until the new name is stored, or the old one would come back for a moment.
    if (next && next !== name) await onRename(next);
    onDone();
  };
  return (
    <input
      className="input" aria-label={label} defaultValue={name} maxLength={maxLength} autoComplete="off" autoFocus onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => void save(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') onDone();
      }}
    />
  );
}
