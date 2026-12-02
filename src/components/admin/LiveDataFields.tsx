'use client'

import { FieldLabel, useDocumentInfo, useField, useFormFields, useRowLabel } from '@payloadcms/ui'
import { mergeFieldStyles } from '@payloadcms/ui/shared'
import { useEffect, useState } from 'react'
import type {
  JSONFieldClientProps,
  RelationshipFieldClientProps,
  TextFieldClientProps,
} from 'payload'

import {
  isParameterValue,
  type Binding,
  type Parameter,
  type RecordCollection,
  type RequestParameter,
  type Scalar,
} from '@/modules/live-data/parameters'
import { relationshipID } from '@/modules/live-data/validation'

import { BlockLabel } from './ContentBlockLabelClient'
import { LiveDataParameterInput, LiveDataSelect, type LiveDataOption } from './LiveDataInputs'

type Catalog = {
  integrations: { id: number; key: string; name: string; parameters?: Parameter[] | null }[]
  sources: {
    id: number
    integration: number
    name: string
    parameters?: RequestParameter[] | null
  }[]
}

export function useCatalog() {
  const [catalog, setCatalog] = useState<Catalog>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/live-data-sources/catalog', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Cannot read live-data catalog')
        setCatalog((await response.json()) as Catalog)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [])
  return { catalog, failed }
}

export function LiveDataBlockLabel() {
  const { data } = useRowLabel<{ source?: unknown }>()
  const { catalog } = useCatalog()
  const sourceID = relationshipID(data.source)
  const source = catalog?.sources.find(({ id }) => id === sourceID)
  return <BlockLabel prefix="Dane na żywo" value={source?.name} />
}

function ParameterInput({
  parameter,
  value,
  disabled,
  onChange,
}: {
  parameter: Parameter
  value: unknown
  disabled?: boolean
  onChange: (value: Scalar | undefined) => void
}) {
  const options = Array.isArray(parameter.options)
    ? parameter.options.filter((option: unknown) => isParameterValue(parameter, option))
    : []
  const defaultLabel =
    parameter.defaultValue != null ? `Domyślnie: ${String(parameter.defaultValue)}` : 'Bez wartości'
  if (options.length || parameter.type === 'boolean') {
    const choices = options.length ? options : [true, false]
    const selected = choices.findIndex((choice: Scalar) => choice === value)
    return (
      <label>
        {parameter.label}
        <select
          disabled={disabled}
          value={selected < 0 ? '' : selected}
          onChange={(event) =>
            onChange(
              event.target.value === ''
                ? undefined
                : (choices[Number(event.target.value)] as Scalar),
            )
          }
        >
          <option value="">{defaultLabel}</option>
          {choices.map((choice: Scalar, index: number) => (
            <option key={String(choice)} value={index}>
              {choice === true ? 'Tak' : choice === false ? 'Nie' : choice}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <label>
      {parameter.label}
      <input
        disabled={disabled}
        type={parameter.type === 'integer' ? 'number' : parameter.type === 'date' ? 'date' : 'text'}
        placeholder={parameter.defaultValue == null ? undefined : String(parameter.defaultValue)}
        maxLength={parameter.type === 'text' ? 256 : undefined}
        value={typeof value === 'string' || typeof value === 'number' ? value : ''}
        onChange={(event) =>
          onChange(
            event.target.value === ''
              ? undefined
              : parameter.type === 'integer'
                ? event.target.valueAsNumber
                : event.target.value,
          )
        }
      />
    </label>
  )
}

export function ApprovedOriginField({
  path,
  field,
  readOnly,
  origins,
}: TextFieldClientProps & { origins: string[] }) {
  const { value, setValue, errorMessage, showError } = useField<string>({ path })
  return (
    <div className="field-type">
      <FieldLabel path={path} label={field.label} required />
      <select
        id={`field-${path}`}
        value={value ?? ''}
        disabled={readOnly}
        onChange={(event) => setValue(event.target.value)}
      >
        <option value="">{origins.length ? 'Wybierz adres' : 'Brak zatwierdzonych adresów'}</option>
        {value && !origins.includes(value) && <option value={value}>{value} (niedostępny)</option>}
        {origins.map((origin) => (
          <option key={origin} value={origin}>
            {origin}
          </option>
        ))}
      </select>
      {showError && <p role="alert">{errorMessage}</p>}
    </div>
  )
}

export function ParameterDefaultField({ path, readOnly }: JSONFieldClientProps) {
  const { value, setValue } = useField<Scalar | null>({ path })
  const type = useFormFields(([fields]) => fields[path.replace(/defaultValue$/, 'type')]?.value)
  if (type !== 'text' && type !== 'integer' && type !== 'date' && type !== 'boolean') return null
  return (
    <div className="field-type">
      <ParameterInput
        parameter={{ key: 'defaultValue', label: 'Wartość domyślna', origin: 'block', type }}
        value={value}
        disabled={readOnly}
        onChange={(next) => setValue(next ?? null)}
      />
    </div>
  )
}

export function LiveDataSourceField({ path, readOnly, field }: RelationshipFieldClientProps) {
  const { value, setValue, showError } = useField<number | null>({ path })
  const { setValue: setBindings } = useField<unknown>({ path: path.replace(/source$/, 'bindings') })
  const { catalog, failed } = useCatalog()
  const options = (catalog?.sources ?? []).map(({ id, name }) => ({
    label: name,
    value: String(id),
  }))
  if (value && !options.some((source) => source.value === String(value))) {
    options.push({ label: 'Źródło niedostępne', value: String(value) })
  }
  return (
    <LiveDataSelect
      label={field.label}
      path={path}
      style={mergeFieldStyles(field)}
      required
      readOnly={readOnly || !catalog}
      showError={showError}
      placeholder={failed ? 'Nie udało się odczytać źródeł' : 'Wybierz źródło'}
      value={value == null ? undefined : String(value)}
      options={options}
      onChange={(source) => {
        const next = source === undefined ? null : Number(source)
        if (next === value) return
        setValue(next)
        setBindings([])
      }}
    />
  )
}

const recordTitleFields = { events: 'title', locations: 'venueName' } as const
type PublishedRecord = { id: number; title?: string; venueName?: string }

async function findPublishedRecords(
  collection: RecordCollection,
  signal: AbortSignal,
  parameters: Record<string, string>,
) {
  const titleField = recordTitleFields[collection]
  const query = new URLSearchParams({
    depth: '0',
    draft: 'false',
    'where[_status][equals]': 'published',
    [`select[${titleField}]`]: 'true',
    ...parameters,
  })
  const response = await fetch(`/api/${collection}?${query}`, { signal })
  if (!response.ok) throw new Error('Cannot read published records')
  const { docs }: { docs: PublishedRecord[] } = await response.json()
  return docs.map((record) => ({
    label: record[titleField] || `#${record.id}`,
    value: String(record.id),
  }))
}

function RecordSelect({
  collection,
  value,
  path,
  onChange,
  disabled: readOnly,
}: {
  collection: RecordCollection
  value?: number
  path: string
  onChange: (value?: number) => void
  disabled?: boolean
}) {
  const [search, setSearch] = useState('')
  const [options, setOptions] = useState<LiveDataOption[]>([])
  const [selected, setSelected] = useState<LiveDataOption>()
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const currentValue = value === undefined ? undefined : String(value)

  useEffect(() => {
    if (!currentValue || selected?.value === currentValue) return
    const controller = new AbortController()
    void findPublishedRecords(collection, controller.signal, {
      limit: '1',
      'where[id][equals]': currentValue,
    })
      .then(([option]) => {
        if (!controller.signal.aborted) setSelected(option)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [collection, currentValue, selected?.value])

  useEffect(() => {
    if (readOnly) return
    const controller = new AbortController()
    const timeout = setTimeout(
      () => {
        setLoading(true)
        setFailed(false)
        const title = recordTitleFields[collection]
        const trimmed = search.trim()
        void findPublishedRecords(collection, controller.signal, {
          limit: '20',
          sort: title,
          ...(trimmed ? { [`where[${title}][like]`]: trimmed } : {}),
        })
          .then((results) => {
            if (!controller.signal.aborted) setOptions(results)
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              setOptions([])
              setFailed(true)
            }
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false)
          })
      },
      search ? 200 : 0,
    )
    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [collection, search, readOnly])

  return (
    <LiveDataSelect
      label="Rekord"
      path={path}
      placeholder={failed ? 'Nie udało się odczytać rekordów' : 'Wybierz rekord'}
      readOnly={readOnly}
      isLoading={loading}
      options={options}
      value={
        currentValue === undefined
          ? undefined
          : selected?.value === currentValue
            ? selected
            : { label: `#${currentValue}`, value: currentValue }
      }
      onInputChange={setSearch}
      onChange={(next) => {
        setSelected(options.find(({ value }) => value === next))
        onChange(next === undefined ? undefined : Number(next))
      }}
    />
  )
}

export function LiveDataBindingsField({ path, readOnly }: JSONFieldClientProps) {
  const { value, setValue, errorMessage, showError } = useField<Binding[]>({ path })
  const sourceID = useFormFields(([fields]) => fields[path.replace(/bindings$/, 'source')]?.value)
  const templateKey = useFormFields(([fields]) => fields.templateKey?.value)
  const { collectionSlug } = useDocumentInfo()
  const { catalog } = useCatalog()
  const source = catalog?.sources.find(({ id }) => id === sourceID)
  const integration = catalog?.integrations.find(({ id }) => id === source?.integration)
  const contextCollection =
    collectionSlug === 'page-templates'
      ? templateKey === 'event-detail'
        ? 'events'
        : null
      : collectionSlug
  const bindings = Array.isArray(value) ? value : []
  function setBinding(key: string, binding?: Binding) {
    setValue([...bindings.filter((entry) => entry.key !== key), ...(binding ? [binding] : [])])
  }

  return (
    <div className="field-type">
      {source?.parameters?.map((requestParameter) => {
        const parameter = integration?.parameters?.find(({ key }) => key === requestParameter.key)
        if (!parameter) return null
        const binding = bindings.find(({ key }) => key === parameter.key)
        return (
          <ParameterBindingField
            key={`${source.id}:${parameter.key}`}
            parameter={parameter}
            path={`${path}.${parameter.key}`}
            value={binding}
            allowCurrent={contextCollection === parameter.collection}
            disabled={readOnly}
            onChange={(next) => setBinding(parameter.key, next)}
          />
        )
      })}
      {showError && <p role="alert">{errorMessage}</p>}
    </div>
  )
}

function ParameterBindingField({
  parameter,
  path,
  value,
  allowCurrent,
  disabled,
  onChange,
}: {
  parameter: Parameter
  path: string
  value?: Binding
  allowCurrent: boolean
  disabled?: boolean
  onChange: (value?: Binding) => void
}) {
  const [mode, setMode] = useState<'current' | 'record' | ''>('')
  const activeMode = value?.mode === 'current' || value?.mode === 'record' ? value.mode : mode
  const { key, collection } = parameter
  const literal = value?.value

  function setLiteral(next: Scalar | undefined) {
    if (value?.mode === 'current' || (value?.mode === 'record' && value.record)) {
      onChange({ ...value, value: next })
      return
    }
    onChange(next === undefined ? undefined : { key, mode: 'literal', value: next })
  }

  if (parameter.origin === 'block') {
    return (
      <LiveDataParameterInput
        parameter={parameter}
        path={`${path}.value`}
        readOnly={disabled}
        value={literal}
        onChange={setLiteral}
      />
    )
  }

  return (
    <fieldset className="wkf-live-data-binding">
      <legend>{parameter.label}</legend>
      <div className="field-type row">
        <div className="row__fields wkf-live-data-binding__record-fields">
          <LiveDataSelect
            label="Sposób ustawiania"
            path={`${path}.mode`}
            placeholder="Bez przypisania"
            value={activeMode || undefined}
            readOnly={disabled}
            options={[
              { value: '', label: 'Bez przypisania' },
              ...(allowCurrent ? [{ value: 'current', label: 'Bieżący dokument' }] : []),
              { value: 'record', label: 'Wybierz dokument' },
            ]}
            onChange={(next) => {
              const selected = next === 'current' || next === 'record' ? next : ''
              setMode(selected)
              if (selected === 'current') onChange({ key, mode: selected, value: literal })
              else
                onChange(
                  literal === undefined ? undefined : { key, mode: 'literal', value: literal },
                )
            }}
          />
          {activeMode === 'record' && collection && (
            <RecordSelect
              collection={collection}
              path={`${path}.record`}
              value={value?.record?.value}
              disabled={disabled}
              onChange={(id) => {
                setMode('record')
                if (id)
                  onChange({
                    key,
                    mode: 'record',
                    value: literal,
                    record: { relationTo: collection, value: id },
                  })
                else
                  onChange(
                    literal === undefined ? undefined : { key, mode: 'literal', value: literal },
                  )
              }}
            />
          )}
        </div>
      </div>
      {parameter.origin === 'override' && (
        <LiveDataParameterInput
          parameter={{ ...parameter, label: 'Nadpisz w tym bloku', defaultValue: undefined }}
          path={`${path}.value`}
          readOnly={disabled}
          value={literal}
          onChange={setLiteral}
        />
      )}
    </fieldset>
  )
}
