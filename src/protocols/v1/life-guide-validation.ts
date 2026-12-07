import protocol from '../../../protocol/article-content-protocol-v1.json'
import type { LifeGuideNode } from '../../core/life-guide-types.js'
import { isRecord } from '../../core/resource-question.js'
import type { RenderIssue } from '../../types.js'

/** The schema vocabulary used by the six lifeGuide variants. */
interface FieldSchema {
  type?: string
  const?: string
  enum?: string[]
  properties?: Record<string, FieldSchema | undefined>
  required?: string[]
  items?: FieldSchema
  oneOf?: FieldSchema[]
  minimum?: number
  maximum?: number
}

const schema = protocol.documentSchema.definitions.lifeGuide

export function getLifeGuideIssues(value: unknown, path: string): RenderIssue[] {
  const issues: RenderIssue[] = []
  function add(code: RenderIssue['code'], path: string, message: string) {
    issues.push({ code, path, message, nodeType: 'lifeGuide' })
  }

  function check(field: FieldSchema, input: unknown, path: string): void {
    if (field.oneOf) {
      if (!isRecord(input)) return add('INVALID_TYPE', path, 'Expected an object.')
      const variant = field.oneOf.find(candidate => candidate.properties?.kind?.const === input.kind)
      if (!variant) {
        return add(Object.hasOwn(input, 'kind') ? 'INVALID_VALUE' : 'MISSING_PROPERTY',
          path + '/kind', 'Expected a life guide kind defined by the protocol.')
      }
      check(variant, input, path)
    } else if (field.properties) {
      if (!isRecord(input)) return add('INVALID_TYPE', path, 'Expected an object.')
      for (const key of field.required ?? []) {
        if (!Object.hasOwn(input, key)) add('MISSING_PROPERTY', path + '/' + key, 'Required property is missing.')
      }
      for (const [key, item] of Object.entries(input)) {
        const childPath = path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')
        const child = field.properties[key]
        if (Object.hasOwn(field.properties, key) && child) check(child, item, childPath)
        else add('UNKNOWN_PROPERTY', childPath, 'Property is not allowed.')
      }
    } else if (field.items) {
      if (!Array.isArray(input)) return add('INVALID_TYPE', path, 'Expected an array.')
      for (let index = 0; index < input.length; index++) check(field.items, input[index], path + '/' + index)
    } else if (field.const !== undefined || field.enum) {
      const allowed = field.enum ? typeof input === 'string' && field.enum.includes(input) : input === field.const
      if (!allowed) {
        add('INVALID_VALUE', path, 'Expected an allowed protocol value.')
      }
    } else if (typeof input !== field.type) {
      add('INVALID_TYPE', path, 'Expected a ' + field.type + '.')
    } else if (typeof input === 'number' && (!Number.isFinite(input) ||
      (field.minimum !== undefined && input < field.minimum) ||
      (field.maximum !== undefined && input > field.maximum))) {
      add('INVALID_VALUE', path, 'Expected a percentage between 0 and 100.')
    }
  }

  check(schema, value, path)
  return issues
}

export function validateLifeGuide(value: unknown): value is LifeGuideNode {
  return getLifeGuideIssues(value, '').length === 0
}
