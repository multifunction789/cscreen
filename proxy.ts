// proxy.ts — Auth Guard จริง (Next.js 16: middleware.ts ถูกเปลี่ยนชื่อเป็น proxy.ts,
// การทำงานเหมือนเดิมทุกประการ — ดู node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md)
//
// ปิดช่องว่างที่ค้างมาตั้งแต่ Stage 1 (Spec 1A-5 "deploy พร้อม 1A-1..4") — migration_v10/v11
// (profiles + seed Owner) deploy ไปแล้วแต่ตัว Auth Guard เองยังไม่เคย activate (middleware.ts
// เดิมเป็น no-op, matcher: []) ตอนนี้ Stage 6 เป็นจุดแรกที่มีหน้า UI จริงให้ guard จึงเปิดใช้งานที่นี่
//
// ระดับการเช็กที่นี่ = "optimistic + is_active" ตามที่ Spec ระบุตรง ๆ ใน section 1 แถว 1A-5:
// "เช็ก session + profiles.is_active, redirect /login หรือหน้า 'รอ Activate' ถ้าไม่ผ่าน"
// หมายเหตุ: Next.js docs (authentication.md) แนะนำให้ Proxy เช็กแค่ cookie เฉย ๆ (ไม่ query DB)
// เพื่อ perf เพราะ Proxy รันทุก route รวม prefetch — แต่ Proxy ของ Next.js 16 รันบน Node.js runtime
// (ไม่ใช่ Edge เหมือนเดิม) และ Spec ต้องการบล็อกผู้ใช้ที่ is_active=false ตั้งแต่ขอบระบบจริง ๆ
// จึงยอม query `profiles` 1 แถว (indexed by primary key) ที่นี่ตามที่ Spec ระบุชัดเจน — เป็น
// judgment call ที่รายงานไว้ใน Deployment Report — แต่นี่เป็นแค่ชั้นที่ 1 (optimistic ในความหมาย
// "ไม่ใช่ authorization ชั้นสุดท้าย") ของ defense-in-depth เท่านั้น ชั้นจริงยังอยู่ที่
// lib/actions/auth.actions.ts (requireSession/requireRole — DAL) + RPC + RLS เสมอ
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// เส้นทางที่ไม่ต้อง login (หน้า login เอง + Next internals + static assets + manifest/icons)
const PUBLIC_PATHS = ['/login']

// เส้นทางที่ต้อง login แต่ "ไม่ต้อง is_active=true" — หน้าที่บอกผู้ใช้ว่ากำลังรอ Owner/Admin Activate
const PENDING_ACTIVATION_PATH = '/pending-activation'

function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // Recovery must work before login and must not redirect an authenticated
  // recovery session away from the form where the user sets their password.
  if (pathname === '/forgot-password' || pathname === '/reset-password') return NextResponse.next()

  // Next internals / static files / api/drive (route handler เดิม ไม่แตะ auth ที่นี่ — มี auth
  // ของตัวเองอยู่แล้วถ้ามี) ถูกกันออกด้วย matcher ด้านล่างอยู่แล้ว ไม่ต้องเช็กซ้ำในนี้

  let response = NextResponse.next({ request })

  // env var ไม่ครบ → ปล่อยผ่านแบบ fail-open ที่ระดับ Proxy เพื่อไม่ให้เว็บทั้งเว็บ 500 เงียบ ๆ —
  // แต่ requireSession() ที่ DAL จะ throw ชัดเจนอยู่ดีถ้าเรียก Server Action/Service ที่ต้อง login
  // (บันทึกไว้เป็น judgment call — ไม่ใช่ Spec ระบุ)
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return response
  }

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        )
      },
    },
  })

  // getUser() ยืนยันกับ Supabase Auth server จริง (ไม่ใช่ getSession() ที่เชื่อ cookie เฉย ๆ) —
  // ตาม node_modules/@supabase/ssr/README.md: "Do not use [getSession()] for authorization decisions"
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const publicPath = isPublicPath(pathname)

  if (!user) {
    if (publicPath) return response
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // login แล้ว แต่ยังเปิดหน้า /login อยู่ → เด้งเข้า dashboard (ตาม Folder Structure:
  // "(auth)/login/page.jsx [KEEP — เพิ่ม logic redirect กลับถ้า login แล้ว]" ส่วน client-side
  // form ยังทำ redirect เองได้ตามเดิม ที่นี่ทำซ้ำอีกชั้นกันกรณีเข้า URL ตรง ๆ)
  if (publicPath) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  if (pathname === PENDING_ACTIVATION_PATH) {
    return response
  }

  // เช็ก is_active ตาม Spec 1A-5 — 1 query, indexed by primary key (id = auth.uid())
  const { data: profile } = await supabase
    .from('profiles')
    .select('is_active')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile?.is_active) {
    return NextResponse.redirect(new URL(PENDING_ACTIVATION_PATH, request.url))
  }

  return response
}

export const config = {
  matcher: [
    // ครอบทุกหน้ายกเว้น: Next internals, static assets, ไฟล์รูป/ไอคอน, api routes (มี auth
    // ของตัวเอง), และหน้าแรก root (marketing/landing ถ้ามี — โปรเจกต์นี้ root page ยังไม่ทำ 1B)
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|apple-touch-icon.png|api/).*)',
  ],
}
