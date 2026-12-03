// lib/supabase/server.ts — Supabase client สำหรับใช้ฝั่ง Server เท่านั้น
// (Server Components, Server Actions, Route Handlers) — ตาม Spec section 4
//
// อ้างอิง node_modules/@supabase/ssr createServerClient.d.ts (v0.10.3 ที่ติดตั้งจริง):
// ต้องส่ง cookies.getAll + cookies.setAll (รูปแบบใหม่) — get/set/remove แบบเดิมถูก deprecate แล้ว
// "Always create a new client with this function for each server render — never share a client across requests"
// จึงต้อง export เป็นฟังก์ชัน เรียกใหม่ทุกครั้ง ห้าม cache เป็น singleton (ต่างจาก browser.ts)
import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // ไม่ fallback เป็นค่า hardcode เหมือน lib/supabase.js เดิม (แก้ AS-IS ปัญหา #3)
  // ถ้า env ไม่ครบ ต้อง error ทันทีตอน build/runtime ไม่ใช่เงียบ ๆ แล้วต่อ DB ผิดโปรเจกต์
  throw new Error(
    'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ไม่ถูกตั้งค่าใน environment — เช็ก .env.local / Vercel env vars'
  )
}

/**
 * สร้าง Supabase server client ใหม่ทุกครั้งที่เรียก (ตามคำแนะนำของ @supabase/ssr)
 * ใช้ได้ทั้งใน Server Component (อ่านอย่างเดียว — setAll จะ no-op เงียบ ๆ เพราะ cookies()
 * เป็น read-only นอก Server Action/Route Handler — proxy.ts เป็นตัวรีเฟรช session จริงทุก request)
 * และใน Server Action / Route Handler (เขียน cookie ได้ปกติ)
 */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(SUPABASE_URL as string, SUPABASE_ANON_KEY as string, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // เรียกจาก Server Component ตอน render — cookies() เป็น read-only ตรงนี้
          // ปลอดภัยที่จะเพิกเฉย เพราะ proxy.ts รีเฟรช session ให้แล้วก่อนถึง Server Component เสมอ
        }
      },
    },
  })
}
