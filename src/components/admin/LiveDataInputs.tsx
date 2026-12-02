'use client'

import { DatePicker, FieldError, FieldLabel, ReactSelect, TextInput } from '@payloadcms/ui'
import type { StaticLabel } from 'payload'
import { useId, type ChangeEvent, type CSSProperties } from 'react'

import { isParameterValue, type Parameter } from '@/modules/live-data/parameters'

export type LiveDataOption = { label: string; value: string }

export function LiveDataSelect({
  path,
  label,
  value,
  options,
  placeholder,
  readOnly,
  required,
  isClearable = true,
  isLoading,
  showError,
  style,
  onChange,
  onInputChange,
}: {
  path: string
  label?: StaticLabel
  value?: string | LiveDataOption
  options: LiveDataOption[]
  placeholder: string
  readOnly?: boolean
  required?: boolean
  isClearable?: boolean
  isLoading?: boolean
  showError?: boolean
  style?: CSSProperties
  onChange: (value?: string) => void
  onInputChange?: (value: string) => void
}) {
  const inputID = useId()
  const selected =
    typeof value === 'string' ? options.find((option) => option.value === value) : value
  return (
    <div className="field-type select" style={style}>
      <FieldLabel path={path} htmlFor={inputID} label={label} required={required} />
      <div className="field-type__wrap">
        <FieldError path={path} showError={showError} />
        <ReactSelect
          inputId={inputID}
          disabled={readOnly}
          isClearable={isClearable}
          isLoading={isLoading}
          options={options}
          placeholder={placeholder}
          showError={showError}
          value={selected ?? []}
          onInputChange={onInputChange}
          onChange={(option) =>
            onChange(
              option && !Array.isArray(option) && typeof option.value === 'string'
                ? option.value
                : undefined,
            )
          }
        />
      </div>
    </div>
  )
}

export function LiveDataParameterInput({
  parameter,
  path,
  value,
  readOnly,
  onChange,
}: {
  parameter: Parameter
  path: string
  value: unknown
  readOnly?: boolean
  onChange: (value: string | number | boolean | undefined) => void
}) {
  const dateInputID = useId()
  const choices = Array.isArray(parameter.options)
    ? parameter.options.filter((option: unknown) => isParameterValue(parameter, option))
    : parameter.type === 'boolean'
      ? [true, false]
      : []
  const defaultValue = parameter.defaultValue
  const placeholder =
    defaultValue == null
      ? undefined
      : `Domyślnie: ${defaultValue === true ? 'Tak' : defaultValue === false ? 'Nie' : String(defaultValue)}`

  if (choices.length) {
    const selected = choices.findIndex((choice: unknown) => choice === value)
    return (
      <LiveDataSelect
        path={path}
        label={parameter.label}
        readOnly={readOnly}
        placeholder={placeholder ?? 'Wybierz wartość'}
        options={choices.map((choice: unknown, index: number) => ({
          label: choice === true ? 'Tak' : choice === false ? 'Nie' : String(choice),
          value: String(index),
        }))}
        value={selected < 0 ? undefined : String(selected)}
        onChange={(next) => {
          const choice: unknown = next === undefined ? undefined : choices[Number(next)]
          onChange(isParameterValue(parameter, choice) ? choice : undefined)
        }}
      />
    )
  }

  if (parameter.type === 'date') {
    return (
      <div className="field-type date-time-field">
        <FieldLabel path={path} htmlFor={dateInputID} label={parameter.label} />
        <div className="field-type__wrap">
          <DatePicker
            id={dateInputID}
            displayFormat="dd.MM.yyyy"
            readOnly={readOnly}
            placeholder={placeholder}
            value={
              typeof value === 'string' && isParameterValue(parameter, value)
                ? `${value}T12:00:00`
                : undefined
            }
            onChange={(date) => onChange(date?.toISOString().slice(0, 10))}
          />
        </div>
      </div>
    )
  }

  const invalidInteger =
    parameter.type === 'integer' && value !== undefined && !isParameterValue(parameter, value)
  return (
    <TextInput
      path={path}
      label={parameter.label}
      readOnly={readOnly}
      placeholder={placeholder}
      value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
      showError={invalidInteger}
      Error={
        invalidInteger ? (
          <FieldError message="Wpisz liczbę całkowitą." path={path} showError />
        ) : undefined
      }
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const next = event.target.value
        onChange(
          next === ''
            ? undefined
            : parameter.type === 'integer' && /^-?\d+$/.test(next)
              ? Number(next)
              : next,
        )
      }}
    />
  )
}
