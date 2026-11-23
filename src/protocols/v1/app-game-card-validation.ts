import { isRecord } from '../../core/resource-question.js'
import type { AppGameCardNode, RenderIssue } from '../../types.js'

const optionalItemStrings = ['icon', 'category', 'version', 'developer', 'banner']
const itemFields = ['id', 'name', 'rating', ...optionalItemStrings]
const labelFields = ['rating', 'version', 'developer']

export function getAppGameCardIssues(value: unknown, path: string): RenderIssue[] {
  const issues: RenderIssue[] = []
  function add(code: RenderIssue['code'], location: string, message: string) {
    issues.push({ code, path: location, message, nodeType: 'appGameCard' })
  }

  function checkObject(
    data: unknown, location: string, allowed: readonly string[], required: readonly string[] = [],
  ): data is Record<string, unknown> {
    if (!isRecord(data)) {
      add('INVALID_TYPE', location, 'Expected an object.')
      return false
    }
    for (const key of required) {
      if (!Object.hasOwn(data, key) || data[key] === undefined) {
        add('MISSING_PROPERTY', location + '/' + key, `Required property "${key}" is missing.`)
      }
    }
    for (const key of Object.keys(data)) {
      if (!allowed.includes(key)) {
        const escaped = key.replaceAll('~', '~0').replaceAll('/', '~1')
        add('UNKNOWN_PROPERTY', location + '/' + escaped, `Property "${key}" is not allowed.`)
      }
    }
    return true
  }

  function checkString(data: unknown, location: string, nonblank = false) {
    if (data === undefined) return
    if (typeof data !== 'string') add('INVALID_TYPE', location, 'Expected a string.')
    else if (nonblank && !/\S/.test(data)) add('INVALID_VALUE', location, 'Expected a nonblank string.')
  }

  if (!checkObject(value, path, ['type', 'attrs'], ['type', 'attrs'])) return issues
  if (value.type !== undefined && value.type !== 'appGameCard') {
    add('INVALID_VALUE', path + '/type', 'Expected an appGameCard node.')
  }
  const attrs = value.attrs
  const attrsPath = path + '/attrs'
  if (attrs === undefined || !checkObject(attrs, attrsPath, ['kind', 'item', 'labels', 'displayImage'], ['kind'])) {
    return issues
  }
  if (attrs.kind !== undefined && attrs.kind !== 'app' && attrs.kind !== 'game') {
    add('INVALID_VALUE', attrsPath + '/kind', 'Card kind must be "app" or "game".')
  }
  checkString(attrs.displayImage, attrsPath + '/displayImage', true)

  const item = attrs.item
  const itemPath = attrsPath + '/item'
  if (item !== undefined && checkObject(item, itemPath, itemFields, ['id', 'name'])) {
    if (typeof item.id === 'string') {
      checkString(item.id, itemPath + '/id', true)
    } else if (item.id !== undefined && !Number.isInteger(item.id)) {
      add('INVALID_TYPE', itemPath + '/id', 'Expected a nonblank string or an integer.')
    }
    checkString(item.name, itemPath + '/name', true)
    for (const field of optionalItemStrings) checkString(item[field], itemPath + '/' + field)
    if (item.rating !== undefined && typeof item.rating !== 'string' && !Number.isFinite(item.rating)) {
      add('INVALID_TYPE', itemPath + '/rating', 'Expected a string or a finite number.')
    }
  }
  const labels = attrs.labels
  const labelsPath = attrsPath + '/labels'
  if (labels !== undefined && checkObject(labels, labelsPath, labelFields)) {
    for (const field of labelFields) checkString(labels[field], labelsPath + '/' + field, true)
  }
  return issues
}

export function validateAppGameCard(value: unknown): value is AppGameCardNode {
  return getAppGameCardIssues(value, '').length === 0
}
