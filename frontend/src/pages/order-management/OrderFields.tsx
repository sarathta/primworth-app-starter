import { useMemo } from 'react';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';

const ACTIONS = [
  { label: 'Create', value: 'C' },
  { label: 'Modify', value: 'M' },
  { label: 'Delete', value: 'D' },
];

function Label({ text, required }: { text: string; required?: boolean }) {
  return <span>{text}{required ? <> <span className="required">*</span></> : null}</span>;
}

export function TextChoice({
  label,
  required,
  value,
  options,
  onChange,
  placeholder,
  editable = true,
}: {
  label: string;
  required?: boolean;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder: string;
  editable?: boolean;
}) {
  const choices = useMemo(() => {
    const values = new Set(options.filter(item => item.trim()));
    if (value.trim()) values.add(value.trim());
    return [...values].sort((left, right) => left.localeCompare(right));
  }, [options, value]);

  return (
    <label>
      <Label text={label} required={required} />
      <Dropdown
        value={value || null}
        options={choices}
        onChange={event => onChange(event.value ?? '')}
        editable={editable}
        filter={choices.length > 6}
        showClear={!required}
        placeholder={placeholder}
        appendTo={document.body}
        className="w-full"
      />
    </label>
  );
}

export function ActionChoice({ value, onChange }: { value: 'C' | 'M' | 'D'; onChange: (value: 'C' | 'M' | 'D') => void }) {
  return (
    <label>
      <Label text="Action" required />
      <Dropdown
        value={value}
        options={ACTIONS}
        optionLabel="label"
        optionValue="value"
        onChange={event => onChange(event.value)}
        placeholder="Select action"
        appendTo={document.body}
        className="w-full"
      />
    </label>
  );
}

export function NumberField({
  label,
  required,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  required?: boolean;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder: string;
}) {
  return (
    <label>
      <Label text={label} required={required} />
      <InputNumber
        value={value}
        onValueChange={event => onChange(event.value ?? null)}
        min={0}
        maxFractionDigits={6}
        showButtons={false}
        placeholder={placeholder}
        inputClassName="w-full"
        className="w-full"
      />
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  required?: boolean;
}) {
  return (
    <label>
      <Label text={label} required={required} />
      <InputText value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} required={required} className="w-full" />
    </label>
  );
}
