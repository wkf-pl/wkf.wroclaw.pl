'use client'

import { ArrayField, useField, useFormFields, useRowLabel } from '@payloadcms/ui'
import type { ArrayFieldClientProps, JSONFieldClientProps, TextFieldClientProps } from 'payload'
import { createContext, useContext } from 'react'

import { asRecord, type Parameter, type RecordCollection } from '@/modules/live-data/parameters'

import { useCatalog } from './LiveDataFields'
import { LiveDataParameterInput, LiveDataSelect } from './LiveDataInputs'

type IntegrationOption = { key: string; name: string; parameters: Parameter[] }
const IntegrationsContext = createContext<IntegrationOption[]>([])

export function DocumentIntegrations({
  collection,
  ...props
}: ArrayFieldClientProps & { collection: RecordCollection }) {
  const { catalog, failed } = useCatalog()
  const options = (catalog?.integrations ?? []).flatMap(({ key, name, parameters }) => {
    const fields = parameters?.filter(
      (parameter) => parameter.collection === collection && parameter.origin !== 'block',
    )
    return fields?.length ? [{ key, name, parameters: fields }] : []
  })

  return (
    <IntegrationsContext.Provider value={options}>
      <ArrayField {...props} readOnly={props.readOnly || !catalog} />
      {failed && <p role="alert">Nie udało się odczytać integracji. Odśwież formularz.</p>}
    </IntegrationsContext.Provider>
  )
}

export function IntegrationRowLabel() {
  const { data } = useRowLabel<{ key?: string }>()
  const integrations = useContext(IntegrationsContext)
  return integrations.find(({ key }) => key === data?.key)?.name || data?.key || 'Integracja'
}

export function IntegrationSelectField({ path, field, readOnly }: TextFieldClientProps) {
  const integrations = useContext(IntegrationsContext)
  const { value, setValue, showError } = useField<string>({ path })
  const { setValue: setParameters } = useField<Record<string, unknown>>({
    path: path.replace(/\.key$/, '.values'),
  })
  const selectedKeys = useFormFields(([fields]) =>
    Object.entries(fields)
      .flatMap(([fieldPath, state]) =>
        fieldPath !== path &&
        /^integrationRows\.\d+\.key$/.test(fieldPath) &&
        typeof state.value === 'string'
          ? [state.value]
          : [],
      )
      .join(','),
  )
  const usedKeys = selectedKeys.split(',')
  const options = integrations
    .filter(({ key }) => !usedKeys.includes(key) || key === value)
    .map(({ key, name }) => ({ label: name, value: key }))
  if (value && !options.some((option) => option.value === value))
    options.push({ label: `${value} (niedostępna)`, value })

  return (
    <LiveDataSelect
      path={path}
      label={field.label}
      value={value}
      required
      isClearable={false}
      readOnly={readOnly}
      showError={showError}
      options={options}
      placeholder="Wybierz integrację"
      onChange={(next) => {
        if (next !== undefined && next !== value) {
          setValue(next)
          setParameters({})
        }
      }}
    />
  )
}

export function IntegrationValuesField({ path, readOnly }: JSONFieldClientProps) {
  const integrations = useContext(IntegrationsContext)
  const key = useFormFields(([fields]) => fields[path.replace(/\.values$/, '.key')]?.value)
  const { value, setValue } = useField<unknown>({ path })
  const integration = integrations.find((option) => option.key === key)
  if (!integration) return null
  const values = asRecord(value) ?? {}

  return integration.parameters.map((parameter) => (
    <LiveDataParameterInput
      key={parameter.key}
      parameter={parameter}
      path={`${path}.${parameter.key}`}
      value={values[parameter.key]}
      readOnly={readOnly}
      onChange={(next) => {
        const updated = { ...values }
        if (next === undefined) delete updated[parameter.key]
        else updated[parameter.key] = next
        setValue(updated)
      }}
    />
  ))
}
