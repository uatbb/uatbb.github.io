// ============================================================
//  Edge Function: manage-users (v2 — نظام الكليات والأدوار)
//  إدارة حسابات الموظفين:
//   الأدوار: super_admin | faculty_admin | committee | opener | viewer
//   النطاق: faculty_id (null = مركزي = يرى الكل)
//  ----------------------------------------------------------
//  الإنشاء: Supabase Dashboard -> Edge Functions -> manage-users
//  (ألصق هذا الملف كاملًا مكان القديم ثم Deploy)
//  الإعدادات: Authentication = Protected
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLES = ['super_admin', 'faculty_admin', 'committee', 'opener', 'viewer'];
const FA_ROLES = ['faculty_admin', 'committee', 'opener', 'viewer']; // ما يجوز لإداري الكلية تعيينه
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // التحقق من أن المستدعي مسجّل الدخول
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: authErr } = await db.auth.getUser(token);
  if (authErr || !userData || !userData.user) return json({ error: 'unauthorized' }, 401);
  const callerId = userData.user.id;

  // الملف الشخصي = مصدر الدور والنطاق (حَيّ — لا يتأثر بتقادم الـ JWT)
  const { data: callerProf } = await db
    .from('profiles')
    .select('*')
    .eq('id', callerId)
    .maybeSingle();

  if (callerProf && callerProf.is_active === false) return json({ error: 'forbidden' }, 403);

  let callerRole = String((callerProf && callerProf.role) || '');
  if (!ROLES.includes(callerRole)) {
    const legacy = String((userData.user.app_metadata && userData.user.app_metadata.role) || '');
    callerRole = legacy === 'admin' ? 'super_admin' : ROLES.includes(legacy) ? legacy : '';
  }
  const callerFaculty: string | null = (callerProf && callerProf.faculty_id) || null;
  const isSuper = callerRole === 'super_admin';
  const isFA = callerRole === 'faculty_admin';
  const isManager = isSuper || isFA;
  // نطاق كامل = جامعي، أو إداري كلية بدون كلية (مركزي) — مطابق لسياسات RLS
  const fullScope = isSuper || (isFA && !callerFaculty);
  const anyStaff = ROLES.includes(callerRole);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  const action = String(body.action || '');

  /* ---------- قائمة الحسابات (قراءة — لكل الموظفين، مقيّدة حسب النطاق) ---------- */
  if (action === 'list') {
    if (!anyStaff) return json({ error: 'forbidden' }, 403);
    const { data: users, error } = await db.auth.admin.listUsers();
    if (error) return json({ error: error.message }, 500);
    const { data: profs } = await db.from('profiles').select('*');
    const pm: Record<string, any> = {};
    (profs || []).forEach((p: any) => (pm[p.id] = p));
    const rows = (users || []).map((u: any) => {
      const p = pm[u.id];
      let role = String((p && p.role) || '');
      if (!ROLES.includes(role)) {
        const legacy = String((u.app_metadata && u.app_metadata.role) || '');
        role = legacy === 'admin' ? 'super_admin' : ROLES.includes(legacy) ? legacy : 'viewer';
      }
      return {
        id: u.id,
        email: u.email,
        full_name: (p && p.full_name) || (u.user_metadata && u.user_metadata.full_name) || '',
        role,
        faculty_id: (p && p.faculty_id) || null,
        is_active: p ? !!p.is_active : true,
        created_at: u.created_at,
        is_you: u.id === callerId,
      };
    });
    const scoped = fullScope ? rows : rows.filter((r) => (r.faculty_id || null) === callerFaculty);
    return json({ users: scoped });
  }

  // باقي العمليات (إضافة/تعديل/حذف) للإداري الجامعي وإداري الكلية فقط
  if (!isManager) return json({ error: 'forbidden' }, 403);

  /* ---------- إضافة حساب ---------- */
  if (action === 'create') {
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const full_name = String(body.full_name || '').trim();
    let role = ROLES.includes(String(body.role)) ? String(body.role) : 'viewer';
    let facultyId: string | null = String(body.faculty_id || '') || null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'bad_email' }, 400);
    if (password.length < 8) return json({ error: 'weak_password' }, 400);
    if (full_name.length > 100) return json({ error: 'bad_request' }, 400);

    if (!isSuper) {
      if (!FA_ROLES.includes(role)) return json({ error: 'forbidden_role' }, 403);
      if (!fullScope) facultyId = callerFaculty; // إداري الكلية: حسابات كليته فقط
    }
    if (facultyId) {
      if (!UUID_RE.test(facultyId)) return json({ error: 'bad_faculty' }, 400);
      const { data: f } = await db.from('faculties').select('id').eq('id', facultyId).maybeSingle();
      if (!f) return json({ error: 'bad_faculty' }, 400);
    }

    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
      app_metadata: { role },
    });
    if (error) {
      const status = /already/i.test(error.message) ? 409 : 500;
      return json({ error: error.message }, status);
    }
    const { error: pErr } = await db.from('profiles').upsert({
      id: data.user.id,
      email,
      full_name,
      role,
      faculty_id: facultyId,
      is_active: true,
    });
    if (pErr) return json({ error: pErr.message }, 500);
    return json({ id: data.user.id });
  }

  /* ---------- تحديث حساب (دور / كلية / إيقاف-تفعيل) ---------- */
  if (action === 'update') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_change_self' }, 400);

    const { data: existing } = await db.auth.admin.getUserById(id);
    if (!existing) return json({ error: 'user_not_found' }, 404);
    const { data: tProf } = await db.from('profiles').select('*').eq('id', id).maybeSingle();
    const tFaculty = (tProf && tProf.faculty_id) || null;
    if (!fullScope && tFaculty !== callerFaculty) return json({ error: 'forbidden' }, 403);

    const patch: Record<string, any> = {};
    if (body.role !== undefined) {
      const r = String(body.role);
      if (!ROLES.includes(r)) return json({ error: 'bad_request' }, 400);
      if (!isSuper && !FA_ROLES.includes(r)) return json({ error: 'forbidden_role' }, 403);
      patch.role = r;
    }
    if (body.faculty_id !== undefined) {
      let fid: string | null = String(body.faculty_id || '') || null;
      if (!fullScope) fid = callerFaculty;
      if (fid) {
        if (!UUID_RE.test(fid)) return json({ error: 'bad_faculty' }, 400);
        const { data: f } = await db.from('faculties').select('id').eq('id', fid).maybeSingle();
        if (!f) return json({ error: 'bad_faculty' }, 400);
      }
      patch.faculty_id = fid;
    }
    if (body.is_active !== undefined) patch.is_active = !!body.is_active;
    if (!Object.keys(patch).length) return json({ error: 'bad_request' }, 400);

    const { error: pErr } = await db.from('profiles').upsert({
      id,
      email: (tProf && tProf.email) || existing.email,
      full_name: (tProf && tProf.full_name) || (existing.user_metadata && existing.user_metadata.full_name) || '',
      role: patch.role || (tProf && ROLES.includes(String(tProf.role)) ? String(tProf.role) : 'viewer'),
      faculty_id: patch.faculty_id !== undefined ? patch.faculty_id : tFaculty,
      is_active: patch.is_active !== undefined ? patch.is_active : tProf ? !!tProf.is_active : true,
    });
    if (pErr) return json({ error: pErr.message }, 500);

    if (patch.role) {
      await db.auth.admin.updateUserById(id, { app_metadata: { role: patch.role } }).catch(() => {});
    }
    return json({ ok: true });
  }

  /* ---------- حذف حساب (لا يمكن حذف حسابك) ---------- */
  if (action === 'delete') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_delete_self' }, 400);
    const { data: tProf } = await db.from('profiles').select('faculty_id').eq('id', id).maybeSingle();
    const tFaculty = (tProf && tProf.faculty_id) || null;
    if (!fullScope && tFaculty !== callerFaculty) return json({ error: 'forbidden' }, 403);
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  return json({ error: 'unknown_action' }, 400);
});

function json(obj: any, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
