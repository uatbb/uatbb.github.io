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

const ROLES = ['super_admin', 'admin', 'admin_rectora', 'faculty_admin', 'committee', 'opener', 'viewer'];
const ACTIONS = ['create', 'edit', 'delete', 'open', 'logs', 'accounts'];
const PAGES = ['dashboard', 'create', 'tenders', 'opening', 'accounts', 'backup'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPES = ['all', 'own', 'none'];

// القوالب الجاهزة (تُستخدم من الواجهة لتعبئة الصلاحيات)
const PRESETS: Record<string, { scope: string; actions: Record<string, boolean>; pages: Record<string, boolean> }> = {
  super_admin: { scope: 'all', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: true }, pages: { dashboard: true, create: true, tenders: true, opening: true, accounts: true, backup: true } },
  admin: { scope: 'all', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: true }, pages: { dashboard: true, create: true, tenders: true, opening: true, accounts: true, backup: true } },
  admin_rectora: { scope: 'all', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: false }, pages: { dashboard: true, create: true, tenders: true, opening: true, accounts: false, backup: true } },
  faculty_admin: { scope: 'own', actions: { create: true, edit: true, delete: true, open: true, logs: true, accounts: true }, pages: { dashboard: true, create: true, tenders: true, opening: true, accounts: true, backup: false } },
  committee: { scope: 'own', actions: { logs: true }, pages: { dashboard: true, create: false, tenders: true, opening: true, accounts: false, backup: false } },
  opener: { scope: 'own', actions: { open: true, logs: true }, pages: { dashboard: true, create: false, tenders: true, opening: true, accounts: false, backup: false } },
  viewer: { scope: 'own', actions: { logs: true }, pages: { dashboard: true, create: false, tenders: true, opening: false, accounts: false, backup: false } },
};

const ROLE_ALIASES: Record<string, string> = {
  'super admin': 'super_admin',
  'superadmin': 'super_admin',
  'super_admin': 'super_admin',
  'developer': 'super_admin',
  'dev': 'super_admin',
  'admin': 'admin',
  'manager': 'admin',
  'admin rectora': 'admin_rectora',
  'admin rectorat': 'admin_rectora',
  'rectorat': 'admin_rectora',
  'admin central': 'admin_rectora',
  'admin centrale': 'admin_rectora',
  'admin faculté': 'faculty_admin',
  'admin faculte': 'faculty_admin',
  'admin faculty': 'faculty_admin',
  'faculty_admin': 'faculty_admin',
  'commission': 'committee',
  'committee': 'committee',
  'ouverture': 'opener',
  'opener': 'opener',
  'lecture seule': 'viewer',
  'viewer': 'viewer',
};

function normalizeRole(raw: any): string {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'viewer';
  if (ROLE_ALIASES[key]) return ROLE_ALIASES[key];
  if (ROLES.includes(key)) return key;
  return 'viewer';
}

// سياسات التخزين القديمة (014) لا تزال تتحقق من app_metadata.role = 'admin'.
// نُبقي هذا الحقل متزامنًا مع الصلاحيات الدقيقة حتى يعمل رفع/استبدال الملفات.
function appRoleFor(role: string, p?: any): string {
  const acts = (p && p.actions) || {};
  const scope = p && p.scope;
  if (scope === 'all' && acts.accounts === true) return 'admin';
  return ['super_admin', 'admin', 'admin_rectora', 'faculty_admin'].includes(role) ? 'admin' : 'viewer';
}

function normalizePerms(input: any) {
  const scope = SCOPES.includes(input && input.scope) ? input.scope : 'own';
  const actions: Record<string, boolean> = {};
  ACTIONS.forEach((a) => {
    actions[a] = !!(input && input.actions && input.actions[a] === true);
  });
  const pages: Record<string, boolean> = {};
  PAGES.forEach((p) => {
    pages[p] = !input || !input.pages ? true : input.pages[p] !== false;
  });
  return { scope, actions, pages };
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
      permissions: { ...PRESETS.viewer },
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

  // منع التصعيد: لا يُمنح نطاق "كل الكليات" ولا إدارة الحسابات لمن لا يملكها
  const canGrant = (p: any): boolean => {
    const q = normalizePerms(p);
    if (q.scope === 'all' && perms.scope !== 'all') return false;
    if (q.actions.accounts === true && !canAccounts) return false;
    return true;
  };
  // مزامنة app_metadata.role مع الدور/الصلاحيات (سياسات التخزين القديمة)
  const syncAppRole = async (id: string, role: string, p: any) => {
    try {
      const { data: target } = await db.auth.admin.getUserById(id);
      const meta = { ...((target && target.user && target.user.app_metadata) || {}), role: appRoleFor(role, p) };
      await db.auth.admin.updateUserById(id, { app_metadata: meta });
    } catch (e) {
      // فشل مزامنة الـ JWT القديم لا يُفشل عملية قاعدة البيانات
      console.warn('app_metadata sync failed', e);
    }
  };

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
        const role = normalizeRole(p.role);
        const permissions = normalizePerms(p.permissions);
        if (!p.permissions || !p.permissions.pages) {
          permissions.pages = PRESETS[role] ? { ...PRESETS[role].pages } : permissions.pages;
        }
        return {
          id: u.id,
          email: u.email,
          full_name: p.full_name || (u.user_metadata && u.user_metadata.full_name) || '',
          role,
          faculty_id: p.faculty_id || null,
          is_active: !!p.is_active,
          pending: !!p.pending,
          permissions,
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
    let roleToSave: string;
    if (body.permissions) {
      permsToSet = normalizePerms(body.permissions);
      roleToSave = ROLES.includes(String(body.role)) ? String(body.role) : normalizeRole(body.role);
    } else {
      roleToSave = ROLES.includes(String(body.role)) ? String(body.role) : normalizeRole(body.role);
      permsToSet = { ...PRESETS[roleToSave] };
    }
    // منع التصعيد: النطاق الأوسع وإدارة الحسابات فقط لمَن يملكها أصلًا
    if (!canGrant(permsToSet)) return json({ error: 'forbidden' }, 403);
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
      app_metadata: { role: appRoleFor(roleToSave, permsToSet) },
    });
    if (!data || !data.user) return json({ error: 'create_failed' }, 500);
    const { error: pErr } = await db.from('profiles').upsert({
      id: data.user.id,
      email,
      full_name,
      role: roleToSave,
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
    if (body.permissions) {
      if (!canGrant(body.permissions)) return json({ error: 'forbidden' }, 403);
      patch.permissions = normalizePerms(body.permissions);
    }
    const { error: pErr } = await db.from('profiles').update(patch).eq('id', id);
    if (pErr) return json({ error: pErr.message }, 500);
    await syncAppRole(id, normalizeRole(tProf.role), patch.permissions || tProf.permissions);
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
      if (!canGrant(body.permissions)) return json({ error: 'forbidden' }, 403);
      const p = normalizePerms(body.permissions);
      patch.permissions = p;
      // تحديث اسم القالب إن طابق قالبًا معروفًا
      const match = Object.keys(PRESETS).find((k) => JSON.stringify(PRESETS[k]) === JSON.stringify(p));
      patch.role = match || 'custom';
    } else if (body.role !== undefined) {
      const preset = ROLES.includes(String(body.role)) ? String(body.role) : normalizeRole(body.role);
      const next = { ...PRESETS[preset] };
      // منع ترقية مستخدم إلى نطاق/صلاحيات أعلى من المستدعي (مثل dev → super_admin)
      if (!canGrant(next)) return json({ error: 'forbidden' }, 403);
      patch.permissions = next;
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
    if (body.full_name !== undefined) {
      const fullName = String(body.full_name).trim();
      if (!fullName || fullName.length > 100) return json({ error: 'bad_request' }, 400);
      patch.full_name = fullName;
    }
    if (body.email !== undefined) {
      const newEmail = String(body.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(newEmail)) return json({ error: 'bad_email' }, 400);
      patch.email = newEmail;
    }
    const authPatch: Record<string, any> = {};
    if (patch.full_name) authPatch.user_metadata = { full_name: patch.full_name };
    if (patch.email) authPatch.email = patch.email;
    if (body.password !== undefined) {
      const newPassword = String(body.password);
      if (newPassword.length < 8) return json({ error: 'weak_password' }, 400);
      authPatch.password = newPassword;
    }
    if (!Object.keys(patch).length && !Object.keys(authPatch).length) return json({ error: 'bad_request' }, 400);
    const { error: pErr } = await db.from('profiles').update(patch).eq('id', id);
    if (pErr) return json({ error: pErr.message }, 500);
    if (patch.role !== undefined || patch.permissions !== undefined) {
      await syncAppRole(id, normalizeRole(patch.role || tProf.role), patch.permissions || tProf.permissions);
    }
    if (Object.keys(authPatch).length) {
      const { error: aErr } = await db.auth.admin.updateUserById(id, authPatch);
      if (aErr) return json({ error: aErr.message }, 500);
    }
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
