// Compatibility export for older pages; browser configuration has one owner.
import { createClient } from './supabase/browser'
export const supabase = new Proxy({}, { get(_, prop) { return createClient()[prop] } })
