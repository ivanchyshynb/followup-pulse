export class StoreError extends Error {
  code: string
  status: number
  details?: Record<string, unknown>

  constructor(code: string, status: number, details?: Record<string, unknown>) {
    super(code)
    this.name = 'StoreError'
    this.code = code
    this.status = status
    this.details = details
  }
}
