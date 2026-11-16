import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

// The Content-Security-Policy in vercel.json (F7, report-only first). These
// pin the parts that, if someone trims the policy, would silently break the
// app once it is enforced: the QR renders as a data: image, photos upload
// straight to S3, Razorpay opens frames and calls its own hosts, the HEIC
// converter runs in a blob worker. And the parts that must never loosen.

const here = dirname(fileURLToPath(import.meta.url))
const vercel = JSON.parse(readFileSync(resolve(here, '../../vercel.json'), 'utf8'))
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]))
const policy = headers['Content-Security-Policy-Report-Only']
const directive = (name) => {
  const d = policy.split(';').map((s) => s.trim()).find((s) => s === name || s.startsWith(`${name} `))
  return d ? d.slice(name.length).trim().split(/\s+/).filter(Boolean) : null
}

describe('Content-Security-Policy (report-only) in vercel.json', () => {
  it('is present, applies to every route, and reports to the API', () => {
    expect(vercel.headers[0].source).toBe('/(.*)')
    expect(policy).toBeTruthy()
    expect(directive('report-uri')).toEqual(['https://api.cirkle.live/csp-report'])
  })

  it('allows what the app really loads', () => {
    expect(directive('img-src')).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:', 'https:'])) // QR as data:, crop previews as blob:
    expect(directive('connect-src')).toEqual(
      expect.arrayContaining(["'self'", 'https://api.cirkle.live', 'https://*.razorpay.com', 'https://cirkle-user-photos.s3.ap-south-1.amazonaws.com']),
    )
    expect(directive('script-src')).toEqual(expect.arrayContaining(["'self'", 'https://checkout.razorpay.com']))
    expect(directive('frame-src')).toEqual(expect.arrayContaining(['https://*.razorpay.com']))
    expect(directive('worker-src')).toEqual(expect.arrayContaining(["'self'", 'blob:'])) // heic2any
    expect(directive('style-src')).toEqual(expect.arrayContaining(["'self'", "'unsafe-inline'"])) // React style props
  })

  it('never allows inline or eval scripts, plugins, or a foreign base URL', () => {
    const script = directive('script-src')
    expect(script).not.toContain("'unsafe-inline'")
    expect(script).not.toContain("'unsafe-eval'")
    expect(script).not.toContain('*')
    expect(directive('object-src')).toEqual(["'none'"])
    expect(directive('base-uri')).toEqual(["'self'"])
    expect(directive('default-src')).toEqual(["'self'"])
  })

  it('keeps the enforced clickjacking protection beside the report-only policy', () => {
    expect(headers['Content-Security-Policy']).toBe("frame-ancestors 'none'")
    expect(headers['X-Frame-Options']).toBe('DENY')
  })
})
