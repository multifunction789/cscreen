// lib/supabase/browser.ts — เวอร์ชันใหม่ของ lib/supabase.js เดิม
// ใช้ได้เฉพาะใน Client Component ('use client') เท่านั้น
//
// แก้ AS-IS ปัญหา #3 (ตามที่ Spec section 4 ระบุ): ลบ hardcoded fallback URL/anon key ออก —
// เดิมถ้า env var หาย จะเงียบ ๆ ไปต่อ Supabase โปรเจกต์อื่นที่ hardcode ไว้โดยไม่มีใครรู้ตัว
// ตอนนี้ถ้า env var หาย ให้ throw ทันทีตอนสร้าง client แทน
//
// หน้าที่ยังไม่ migrate (Invoice/Receipt/Stock/Finance/Cost ฯลฯ) ยัง import จาก lib/supabase.js
// เดิมได้ตามปกติ (Spec บอกให้ KEEP lib/supabase.js ไว้) — ไฟล์นี้ใช้เฉพาะหน้าที่ migrate มาที่
// Server Action/Service/Repository layer แล้วเท่านั้น
import { createBrowserClient } from '@supabase/ssr'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ไม่ถูกตั้งค่าใน environment — เช็ก .env.local / Vercel env vars'
  )
}

let _client: ReturnType<typeof createBrowserClient> | null = null

export function createClient() {
  if (!_client) {
    _client = createBrowserClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string)
  }
  return _client
}
