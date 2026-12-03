'use client'

import {
  Banner,
  Button,
  Drawer,
  FieldLabel,
  Pill,
  ReactSelect,
  XIcon,
  toast,
  useConfig,
  useListDrawerContext,
  useModal,
  usePayloadAPI,
} from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

import {
  maximumTagBatchInputLength,
  maximumTags,
  normalizeTagName,
  validateTagName,
} from '@/modules/content/tag-batch-names'
import type { Tag, TagGroup } from '@/payload-types'

const drawerSlug = 'wkf-tag-bulk-create'
const title = 'Dodaj tagi masowo'
const groupQuery = {
  depth: 0,
  limit: 0,
  pagination: false,
  select: { name: true },
  sort: 'name',
}
const tooManyTagsMessage = `Dodaj najwyżej ${maximumTags} tagów naraz.`

type TagEntry = { id: number; name: string }

export function TagBulkCreate({ hasCreatePermission }: { hasCreatePermission: boolean }) {
  const { isInDrawer } = useListDrawerContext()
  const { closeModal, isModalOpen, openModal } = useModal()
  const router = useRouter()
  const [titleActions, setTitleActions] = useState<HTMLElement | null>(null)
  const findTitleActions = useCallback((anchor: HTMLSpanElement | null) => {
    // Payload renders the create action inside the list header without a slot for adjacent actions.
    const createButton = anchor
      ?.closest('.collection-list--tags')
      ?.querySelector('.list-create-new-doc__create-new-button')
    setTitleActions(createButton?.parentElement ?? null)
  }, [])
  if (!hasCreatePermission || isInDrawer) return null

  return (
    <>
      <span hidden ref={findTitleActions} />
      {titleActions &&
        createPortal(
          <Button
            buttonStyle="secondary"
            extraButtonProps={{
              'aria-expanded': isModalOpen(drawerSlug),
              'aria-haspopup': 'dialog',
            }}
            margin={false}
            onClick={() => openModal(drawerSlug)}
            size="small"
            type="button"
          >
            Dodaj masowo
          </Button>,
          titleActions,
        )}
      <Drawer className="wkf-tag-bulk" slug={drawerSlug} title={title}>
        <TagBulkForm
          onCreated={(count) => {
            toast.success(`Dodano tagi (${count}).`)
            closeModal(drawerSlug)
            router.refresh()
          }}
        />
      </Drawer>
    </>
  )
}

function TagBulkForm({ onCreated }: { onCreated: (count: number) => void }) {
  const {
    config: {
      routes: { api: apiRoute },
      serverURL,
    },
  } = useConfig()
  const groupURL = formatAdminURL({ apiRoute, path: '/tag-groups', serverURL })
  const [{ data, isError, isLoading }] = usePayloadAPI(groupURL, { initialParams: groupQuery })
  const groups = ((data?.docs ?? []) as Pick<TagGroup, 'id' | 'name'>[]).map(({ id, name }) => ({
    label: name,
    value: id,
  }))
  const [groupId, setGroupId] = useState<number>()
  const [editingTags, setEditingTags] = useState(false)
  const [entries, setEntries] = useState<TagEntry[]>([])
  const [draft, setDraft] = useState('')
  const group = groups.find(({ value }) => value === groupId)

  if (editingTags && group) {
    return (
      <TagEntryStep
        draft={draft}
        entries={entries}
        group={{ id: group.value, name: group.label }}
        onBack={() => setEditingTags(false)}
        onCreated={onCreated}
        setDraft={setDraft}
        setEntries={setEntries}
        tagsEndpoint={formatAdminURL({ apiRoute, path: '/tags', serverURL })}
      />
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (group) setEditingTags(true)
      }}
    >
      <div className="field-type select">
        <FieldLabel htmlFor="tag-batch-group" label="Grupa tagów" required />
        <ReactSelect
          disabled={isLoading || isError || !groups.length}
          inputId="tag-batch-group"
          isLoading={isLoading}
          onChange={(option) =>
            setGroupId(
              !Array.isArray(option) && typeof option?.value === 'number'
                ? option.value
                : undefined,
            )
          }
          options={groups}
          placeholder="Wybierz grupę"
          value={group}
        />
        {isError ? <p role="alert">Nie udało się wczytać grup tagów.</p> : null}
        {!isLoading && !isError && !groups.length ? <p>Najpierw utwórz grupę tagów.</p> : null}
      </div>
      <Button disabled={!group} type="submit">
        Dalej
      </Button>
    </form>
  )
}

function validateEntries(entries: TagEntry[], existingNames: ReadonlySet<string>) {
  const seen = new Set<string>()
  return entries.map((entry) => {
    const normalizedName = normalizeTagName(entry.name)
    let error = validateTagName(entry.name)
    if (!error && existingNames.has(normalizedName)) error = 'Tag już istnieje w tej grupie.'
    if (!error && seen.has(normalizedName)) error = 'Powtórzenie na liście.'
    seen.add(normalizedName)
    return { ...entry, error }
  })
}

function TagEntryStep({
  draft,
  entries,
  group,
  onBack,
  onCreated,
  setDraft,
  setEntries,
  tagsEndpoint,
}: {
  draft: string
  entries: TagEntry[]
  group: Pick<TagGroup, 'id' | 'name'>
  onBack: () => void
  onCreated: (count: number) => void
  setDraft: (value: string) => void
  setEntries: (value: TagEntry[]) => void
  tagsEndpoint: string
}) {
  const [existingNames, setExistingNames] = useState<Set<string>>()
  const [loadingError, setLoadingError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({
      depth: '0',
      limit: '0',
      pagination: 'false',
      'select[name]': 'true',
      'where[group][equals]': String(group.id),
    })

    async function loadExistingNames() {
      try {
        const response = await fetch(`${tagsEndpoint}?${query}`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('Failed to load tags')
        const { docs }: { docs: Pick<Tag, 'name'>[] } = await response.json()
        if (!controller.signal.aborted) {
          setExistingNames(new Set(docs.map(({ name }) => normalizeTagName(name))))
        }
      } catch {
        if (!controller.signal.aborted) setLoadingError(true)
      }
    }

    void loadExistingNames()
    return () => controller.abort()
  }, [attempt, group.id, tagsEndpoint])

  const validatedEntries = existingNames ? validateEntries(entries, existingNames) : []
  const hasEntryErrors = validatedEntries.some((entry) => entry.error)
  const canSubmit = Boolean(
    existingNames && !hasEntryErrors && entries.length && !draft.trim() && !submitting,
  )

  function reloadExistingNames() {
    setExistingNames(undefined)
    setLoadingError(false)
    setAttempt(attempt + 1)
  }

  function confirmTagName(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const name = draft.trim()
    if (!name || !existingNames || submitting) return
    if (entries.length >= maximumTags) {
      setNameError(tooManyTagsMessage)
      return
    }

    const updatedEntries = [...entries, { id: (entries.at(-1)?.id ?? 0) + 1, name }]
    const validationError = validateEntries(updatedEntries, existingNames).at(-1)?.error
    if (validationError) {
      setNameError(validationError)
      return
    }
    setEntries(updatedEntries)
    setDraft('')
    setNameError(undefined)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    setError('')

    setSubmitting(true)
    try {
      const response = await fetch(`${tagsEndpoint}/bulk-create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          group: group.id,
          names: entries.map(({ name }) => name),
        }),
      })
      const result: { created?: number; errors?: { message?: string }[] } = await response.json()
      if (response.ok && typeof result.created === 'number') {
        onCreated(result.created)
      } else {
        if (response.status === 409) reloadExistingNames()
        setError(result.errors?.[0]?.message ?? 'Nie udało się dodać tagów.')
      }
    } catch {
      setError('Nie udało się dodać tagów. Spróbuj ponownie.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="wkf-tag-bulk__group">
        Grupa tagów <strong>{group.name}</strong>
      </p>
      <div className={nameError ? 'field-type text error' : 'field-type text'}>
        <FieldLabel htmlFor="tag-batch-name" label="Podaj nazwę tagu" />
        <input
          aria-describedby={nameError ? 'tag-batch-name-error tag-batch-hint' : 'tag-batch-hint'}
          aria-invalid={nameError ? true : undefined}
          id="tag-batch-name"
          maxLength={maximumTagBatchInputLength}
          onChange={(event) => {
            setDraft(event.target.value)
            setNameError(undefined)
            setError('')
          }}
          onKeyDown={confirmTagName}
          readOnly={!existingNames || submitting}
          ref={inputRef}
          type="text"
          value={draft}
        />
        {nameError ? (
          <p className="wkf-tag-bulk__name-error" id="tag-batch-name-error" role="alert">
            {nameError}
          </p>
        ) : null}
        <p className="wkf-tag-bulk__hint" id="tag-batch-hint">
          Naciśnij Enter, aby zatwierdzić nazwę. Możesz dodać do {maximumTags} tagów naraz.
        </p>
      </div>
      {validatedEntries.length ? (
        <ul aria-label="Tagi do dodania" className="wkf-tag-bulk__entries">
          {validatedEntries.map((entry) => (
            <li key={entry.id}>
              <Pill
                aria-label={`Usuń tag ${entry.name}${entry.error ? `. ${entry.error}` : ''}`}
                icon={<XIcon />}
                onClick={() => {
                  if (submitting) return
                  setEntries(entries.filter(({ id }) => id !== entry.id))
                  setError('')
                  inputRef.current?.focus()
                }}
                pillStyle={entry.error ? 'error' : 'light-gray'}
                size="small"
              >
                {entry.name}
              </Pill>
              {entry.error ? (
                <span className="wkf-tag-bulk__entry-error" role="alert">
                  {entry.error}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!existingNames && !loadingError ? <p role="status">Wczytywanie tagów grupy…</p> : null}
      {loadingError ? (
        <div role="alert">
          <Banner type="error">Nie udało się wczytać tagów z wybranej grupy.</Banner>
          <Button buttonStyle="secondary" onClick={reloadExistingNames} size="small" type="button">
            Wczytaj ponownie
          </Button>
        </div>
      ) : null}
      {error ? (
        <div role="alert">
          <Banner type="error">{error}</Banner>
        </div>
      ) : null}
      <div className="wkf-tag-bulk__actions">
        <Button buttonStyle="secondary" disabled={submitting} onClick={onBack} type="button">
          Wstecz
        </Button>
        <Button disabled={!canSubmit} type="submit">
          {submitting ? 'Dodawanie…' : 'Dodaj tagi'}
        </Button>
      </div>
    </form>
  )
}
