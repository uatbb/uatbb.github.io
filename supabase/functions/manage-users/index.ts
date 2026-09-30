// ============================================================
//  Edge Function: manage-users (v3 — الصلاحيات الدقيقة)
//  ════════════════════════════════════════════════════════════
//  - صلاحيات لكل مستخدم: { scope: all|own|none, actions: {...} }
//  - تسجيل ذاتي + موافقة (pending)
//  - قوالب جاهزة (presets) تعبئ الصلاحيات بضغطة
//  ----------------------------------------------------------
//  الإنشاء: Supabase Dashboard -> Edge Functions -> manage-users
//  ألصق هذا الملف كاملًا مكان القديم ثم Deploy.
//  ⚠️ الإعدادات: Authentication = Allow anonymous
//     (الكود نفسه يحمي كل عملية — self-register فقط بلا JWT)
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLES = ['super_admin', 'faculty_admin', 'committee', 'opener', 'viewer'];
const ACTIONS = ['create', 'edit', 'delete', 'open', 'logs', 'accounts'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPES = ['all', 'own', 'none'];

// القوالب الجاهزة (تُستخدم من الواجهة لتعبئة الصلاحيات)
const PRESETS: Record<string, { scope: string; actions: Record<string, boolean> }> = {
  super_admin: { scope: 'all', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: true } },
  faculty_admin: { scope: 'own', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: true } },
  committee: { scope: 'own', actions: { logs: true } },
  opener: { scope: 'own', actions: { open: true, logs: true } },
  viewer: { scope: 'own', actions: {} },
};

function normalizePerms(input: any) {
  const scope = SCOPES.includes(input && input.scope) ? input.scope : 'own';
  const actions: Record<string, boolean> = {};
  ACTIONS.forEach((a) => {
    actions[a] = !!(input && input.actions && input.actions[a] === true);
  });
  return { scope, actions };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const action = String(body.action || '');

  /* ---------- 1) تسجيل ذاتي (بلا JWT) → حساب "بانتظار الموافقة" ---------- */
  if (action === 'self-register') {
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const full_name = String(body.full_name || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'bad_email' }, 400);
    if (password.length < 8) return json({ error: 'weak_password' }, 400);
    if (!full_name || full_name.length > 100) return json({ error: 'bad_request' }, 400);

    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
      app_metadata: { role: 'viewer' },
    });
    if (error) {
      const status = /already/i.test(error.message) ? 409 : 500;
      return json({ error: error.message }, status);
    }
    const { error: pErr } = await db.from('profiles').upsert({
      id: data.user.id,
      email,
      full_name,
      role: 'viewer',
      faculty_id: null,
      is_active: false,
      pending: true,
      permissions: { scope: 'own', actions: {} },
    });
    if (pErr) return json({ error: pErr.message }, 500);
    return json({ ok: true, id: data.user.id });
  }

  /* ---------- باقي العمليات تتطلب JWT صالحًا ---------- */
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: authErr } = await db.auth.getUser(token);
  if (authErr || !userData || !userData.user) return json({ error: 'unauthorized' }, 401);
  const callerId = userData.user.id;

  const { data: callerProf } = await db
    .from('profiles')
    .select('*')
    .eq('id', callerId)
    .maybeSingle();
  if (!callerProf) return json({ error: 'unauthorized' }, 401);
  if (callerProf.is_active === false) return json({ error: callerProf.pending ? 'pending' : 'forbidden' }, 403);

  const perms = normalizePerms(callerProf.permissions);
  const callerFaculty: string | null = callerProf.faculty_id || null;
  const canAccounts = perms.actions.accounts === true && perms.scope !== 'none';
  // هل المستهدف ضمن نطاقي؟
  const inScope = (fid: string | null): boolean =>
    perms.scope === 'all' || (perms.scope === 'own' && (fid || null) === callerFaculty);

  /* ---------- قائمة الحسابات (أي موظف نشط، مقيّدة بالنطاق) ---------- */
  if (action === 'list') {
    const listRes: any = await db.auth.admin.listUsers();
    if (listRes.error) return json({ error: listRes.error.message }, 500);
    // متوافق مع إصداري SDK: النتيجة إما مصفوفة أو كائن { users: [...] }
    const users: any[] = Array.isArray(listRes.data)
      ? listRes.data
      : ((listRes.data && listRes.data.users) || []);
    const { data: profs } = await db.from('profiles').select('*');
    const pm: Record<string, any> = {};
    (profs || []).forEach((p: any) => (pm[p.id] = p));
    const rows = (users || [])
      .filter((u: any) => pm[u.id]) // فقط من له ملف (موظفون)
      .map((u: any) => {
        const p = pm[u.id];
        return {
          id: u.id,
          email: u.email,
          full_name: p.full_name || (u.user_metadata && u.user_metadata.full_name) || '',
          role: ROLES.includes(String(p.role)) ? String(p.role) : 'viewer',
          faculty_id: p.faculty_id || null,
          is_active: !!p.is_active,
          pending: !!p.pending,
          permissions: normalizePerms(p.permissions),
          created_at: u.created_at,
          is_you: u.id === callerId,
        };
      });
    let scoped;
    if (perms.scope === 'none') scoped = rows.filter((r) => r.is_you);
    else if (perms.scope === 'all') scoped = rows;
    else scoped = rows.filter((r) => (r.faculty_id || null) === callerFaculty || r.is_you);
    return json({ users: scoped });
  }

  // باقي العمليات تتطلب صلاحية "إدارة الحسابات" + نطاق المستهدف
  if (!canAccounts) return json({ error: 'forbidden' }, 403);

  /* ---------- إضافة حساب (ينشئ نشطًا فورًا) ---------- */
  if (action === 'create') {
    const email = String(body.email || '').trim();
    const password = String(body.password || '');
    const full_name = String(body.full_name || '').trim();
    let facultyId: string | null = String(body.faculty_id || '') || null;
    let permsToSet: { scope: string; actions: Record<string, boolean> };
    if (body.permissions) {
      permsToSet = normalizePerms(body.permissions);
    } else {
      const preset = ROLES.includes(String(body.role)) ? String(body.role) : 'viewer';
      permsToSet = { ...PRESETS[preset] };
    }
    // منع التصعيد: نطاق "كل الكليات" يُمنح فقط لمَن نطاقه "كل الكليات"
    if (permsToSet.scope === 'all' && perms.scope !== 'all') return json({ error: 'forbidden' }, 403);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'bad_email' }, 400);
    if (password.length < 8) return json({ error: 'weak_password' }, 400);
    if (!full_name || full_name.length > 100) return json({ error: 'bad_request' }, 400);
    if (!inScope(facultyId)) return json({ error: 'forbidden' }, 403);
    if (facultyId) {
      if (!UUID_RE.test(facultyId)) return json({ error: 'bad_faculty' }, 400);
      const { data: f } = await db.from('faculties').select('id').eq('id', facultyId).maybeSingle();
      if (!f) return json({ error: 'bad_faculty' }, 400);
    }
    const { data } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
      app_metadata: { role: 'viewer' },
    });
    if (!data || !data.user) return json({ error: 'create_failed' }, 500);
    const { error: pErr } = await db.from('profiles').upsert({
      id: data.user.id,
      email,
      full_name,
      role: 'viewer',
      faculty_id: facultyId,
      is_active: true,
      pending: false,
      permissions: permsToSet,
    });
    if (pErr) return json({ error: pErr.message }, 500);
    return json({ ok: true, id: data.user.id });
  }

  /* ---------- الموافقة على طلب (pending → نشط) ---------- */
  if (action === 'approve') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_change_self' }, 400);
    const { data: tProf } = await db.from('profiles').select('*').eq('id', id).maybeSingle();
    if (!tProf || !tProf.pending) return json({ error: 'user_not_found' }, 404);
    if (!inScope(tProf.faculty_id || null)) return json({ error: 'forbidden' }, 403);
    const patch: Record<string, any> = { is_active: true, pending: false };
    if (body.faculty_id !== undefined) {
      const fid = String(body.faculty_id || '') || null;
      if (!inScope(fid)) return json({ error: 'forbidden' }, 403);
      if (fid && !UUID_RE.test(fid)) return json({ error: 'bad_faculty' }, 400);
      patch.faculty_id = fid;
    }
    if (body.permissions) patch.permissions = normalizePerms(body.permissions);
    const { error: pErr } = await db.from('profiles').update(patch).eq('id', id);
    if (pErr) return json({ error: pErr.message }, 500);
    return json({ ok: true });
  }

  /* ---------- تحديث حساب (كلية / صلاحيات / إيقاف-تفعيل) ---------- */
  if (action === 'update') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_change_self' }, 400);
    const { data: tProf } = await db.from('profiles').select('*').eq('id', id).maybeSingle();
    if (!tProf) return json({ error: 'user_not_found' }, 404);
    if (!inScope(tProf.faculty_id || null)) return json({ error: 'forbidden' }, 403);

    const patch: Record<string, any> = {};
    if (body.permissions) {
      const p = normalizePerms(body.permissions);
      if (p.scope === 'all' && perms.scope !== 'all') return json({ error: 'forbidden' }, 403);
      patch.permissions = p;
      // تحديث اسم القالب إن طابق قالبًا معروفًا
      const match = Object.keys(PRESETS).find((k) => JSON.stringify(PRESETS[k]) === JSON.stringify(p));
      patch.role = match || 'custom';
    } else if (body.role !== undefined) {
      const preset = ROLES.includes(String(body.role)) ? String(body.role) : 'viewer';
      patch.permissions = { ...PRESETS[preset] };
      patch.role = preset;
    }
    if (body.faculty_id !== undefined) {
      const fid = String(body.faculty_id || '') || null;
      if (!inScope(fid)) return json({ error: 'forbidden' }, 403);
      if (fid && !UUID_RE.test(fid)) return json({ error: 'bad_faculty' }, 400);
      patch.faculty_id = fid;
    }
    if (body.is_active !== undefined) {
      patch.is_active = !!body.is_active;
      if (patch.is_active && tProf.pending) patch.pending = false;
    }
    if (!Object.keys(patch).length) return json({ error: 'bad_request' }, 400);
    const { error: pErr } = await db.from('profiles').update(patch).eq('id', id);
    if (pErr) return json({ error: pErr.message }, 500);
    return json({ ok: true });
  }

  /* ---------- رفض طلب (حذف حساب معلق) ---------- */
  if (action === 'reject') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_change_self' }, 400);
    const { data: tProf } = await db.from('profiles').select('pending, faculty_id').eq('id', id).maybeSingle();
    if (!tProf || !tProf.pending) return json({ error: 'user_not_found' }, 404);
    if (!inScope(tProf.faculty_id || null)) return json({ error: 'forbidden' }, 403);
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  /* ---------- حذف حساب ---------- */
  if (action === 'delete') {
    const id = String(body.id || '');
    if (!id || !UUID_RE.test(id)) return json({ error: 'bad_request' }, 400);
    if (id === callerId) return json({ error: 'cannot_delete_self' }, 400);
    const { data: tProf } = await db.from('profiles').select('faculty_id').eq('id', id).maybeSingle();
    if (!tProf) return json({ error: 'user_not_found' }, 404);
    if (!inScope(tProf.faculty_id || null)) return json({ error: 'forbidden' }, 403);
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
