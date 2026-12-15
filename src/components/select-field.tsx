import { type Control, Controller, type FieldValues, type Path } from 'react-hook-form'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// One labelled select of a react-hook-form form; onChange runs after the new value is in the form
export function SelectField<T extends FieldValues>({ control, name, label, options, onChange, placeholder = 'Pilih', disabled, required }: {
  control: Control<T>
  name: Path<T>
  label: string
  options: { value: string; label: string }[]
  onChange?: () => void
  placeholder?: string
  disabled?: boolean
  required?: boolean
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>
            {label}
            {required && <span aria-hidden className="text-destructive"> *</span>}
          </FieldLabel>
          <Select
            disabled={disabled}
            value={field.value}
            onValueChange={(v) => {
              field.onChange(v)
              onChange?.()
            }}
          >
            {/* The ref lets setError(..., { shouldFocus }) bring the field into view */}
            <SelectTrigger ref={field.ref} id={name} aria-required={required} aria-invalid={fieldState.invalid}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}
