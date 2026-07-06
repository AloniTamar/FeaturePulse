// server/src/utils/featureId.ts
import crypto from 'crypto'

// The SDK computes a fingerprint from screen/view info alone (no appId), so the
// same UI layout in two different apps produces the same client-side value.
// Namespacing it by appId here keeps the stored Feature.id unique per tenant.
export function namespacedFeatureId(appId: string, clientFeatureId: string): string {
  return crypto.createHash('sha256').update(`${appId}:${clientFeatureId}`).digest('hex')
}
