(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const url = window.PJ_SUPABASE_URL;
  const key = window.PJ_SUPABASE_ANON_KEY;
  const configured = url && key && !url.includes('YOUR_') && !key.includes('YOUR_');

  const setup = $('#setupNotice');
  const login = $('#loginView');
  const dash = $('#dashboardView');
  const msg = $('#authMessage');
  const toastEl = $('#toast');
  const refreshAllBtn = $('#refreshAll');

  function setMessage(el, text, type = '') {
    if (!el) return;
    el.textContent = text;
    el.className = 'message' + (type ? ' ' + type : '');
  }

  let toastTimer;
  function toast(text, type = '') {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.className = 'toast' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3600);
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function safeHttpUrl(value) {
    const v = String(value || '').trim();
    if (!v) return null;
    try {
      const u = new URL(v);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null;
    } catch (_) {
      return null;
    }
  }

  /* Custom Confirm Modal (no native alert/confirm) */
  const confirmDialog = $('#confirmDialog');
  let confirmResolve = null;
  function askConfirm(title, text, okLabel = 'Delete') {
    return new Promise(resolve => {
      if (!confirmDialog) { resolve(window.confirm(text)); return; }
      $('#confirmTitle').textContent = title;
      $('#confirmText').textContent = text;
      $('#confirmOk').textContent = okLabel;
      confirmResolve = resolve;
      confirmDialog.showModal();
    });
  }
  $('#confirmCancel')?.addEventListener('click', () => { confirmDialog.close(); if (confirmResolve) confirmResolve(false); confirmResolve = null; });
  $('#confirmOk')?.addEventListener('click', () => { confirmDialog.close(); if (confirmResolve) confirmResolve(true); confirmResolve = null; });
  confirmDialog?.addEventListener('cancel', () => { if (confirmResolve) confirmResolve(false); confirmResolve = null; });

  /* Password toggle */
  const togglePassword = $('#togglePassword');
  if (togglePassword) {
    togglePassword.addEventListener('click', () => {
      const input = $('#password');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      togglePassword.textContent = show ? 'Hide' : 'Show';
      togglePassword.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  }

  /* Tabs Navigation */
  function switchTab(name) {
    $$('.nav-tab').forEach(btn => btn.classList.toggle('is-active', btn.dataset.tab === name));
    $$('.tab-pane').forEach(pane => pane.classList.toggle('is-active', pane.dataset.pane === name));
    try { sessionStorage.setItem('pj-admin-tab', name); } catch (_) {}
  }
  $('#sideNav')?.addEventListener('click', e => {
    const btn = e.target.closest('.nav-tab');
    if (btn) switchTab(btn.dataset.tab);
  });
  document.addEventListener('click', e => {
    const jump = e.target.closest('[data-goto-tab]');
    if (jump) switchTab(jump.dataset.gotoTab);
  });

  if (!window.supabase || !configured) {
    setup.classList.remove('hidden');
    setMessage(msg, 'Add your Supabase URL and publishable/anon key to enable sign-in.', 'error');
    $('#loginForm').querySelector('button[type="submit"]').disabled = true;
    $('#googleLogin').disabled = true;
    return;
  }

  const client = window.supabase.createClient(url, key);
  const say = (t, type = '') => setMessage(msg, t, type);

  let activeAdminId = null;
  let adminCheckInFlight = false;
  let cachedProjects = [];
  let cachedSkills = [];
  let cachedSocials = [];
  let cachedMessages = [];
  let cachedProfile = null;
  let cachedEvents = [];
  let projectFilter = 'all';
  let inboxFilter = 'all';
  let projectTitlesById = new Map();

  function versionedPublicUrl(path, versionSeed) {
    const base = client.storage.from('portfolio-assets').getPublicUrl(path).data.publicUrl;
    const v = versionSeed ? encodeURIComponent(String(versionSeed)) : String(Date.now());
    return base + (base.includes('?') ? '&' : '?') + 'v=' + v;
  }

  function livePortfolioUrl() {
    return location.href.replace(/admin\.html.*$/, 'index.html');
  }

  async function copyText(text, label = 'Copied!') {
    try {
      await navigator.clipboard.writeText(text);
      toast(label, 'success');
    } catch (_) {
      toast('Clipboard unavailable.', 'error');
    }
  }

  async function adminCheck(session) {
    if (!session) {
      activeAdminId = null;
      login.classList.remove('hidden');
      dash.classList.add('hidden');
      refreshAllBtn?.classList.add('hidden');
      return;
    }
    if (adminCheckInFlight || activeAdminId === session.user.id) return;
    adminCheckInFlight = true;
    try {
      const { data, error } = await client
        .from('admin_users')
        .select('user_id')
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (error || !data) {
        activeAdminId = null;
        await client.auth.signOut();
        say('This account is not on the approved admin list.', 'error');
        login.classList.remove('hidden');
        dash.classList.add('hidden');
        refreshAllBtn?.classList.add('hidden');
        return;
      }
      activeAdminId = session.user.id;
      login.classList.add('hidden');
      dash.classList.remove('hidden');
      refreshAllBtn?.classList.remove('hidden');
      $('#adminEmail').textContent = session.user.email || 'Signed in';
      const savedTab = (() => { try { return sessionStorage.getItem('pj-admin-tab'); } catch (_) { return null; } })();
      if (savedTab) switchTab(savedTab);
      await loadAll();
    } finally {
      adminCheckInFlight = false;
    }
  }

  async function loadAll() {
    await loadData();
    await Promise.all([loadProfile(), loadSkills(), loadSocials(), loadInbox(), loadAnalytics(), loadCertificates()]);
    renderReadiness();
  }

  refreshAllBtn?.addEventListener('click', async () => {
    refreshAllBtn.disabled = true;
    refreshAllBtn.textContent = 'Syncing…';
    try { await loadAll(); toast('All data synced.', 'success'); }
    finally { refreshAllBtn.disabled = false; refreshAllBtn.textContent = '↻ Refresh'; }
  });

  function renderReadiness() {
    const checks = [
      { label: 'Profile bio added (English)', done: !!(cachedProfile?.about_en?.trim()) },
      { label: 'Hindi bio added (bilingual)', done: !!(cachedProfile?.about_hi?.trim()) },
      { label: 'Profile photo uploaded', done: !!(cachedProfile?.avatar_path) },
      { label: 'Resume PDF uploaded', done: !!(cachedProfile?.resume_path) },
      { label: 'At least 1 published project', done: cachedProjects.some(p => p.published) },
      { label: 'At least 3 visible skills', done: cachedSkills.filter(s => s.visible).length >= 3 },
      { label: 'At least 1 visible social link', done: cachedSocials.some(s => s.visible) }
    ];
    const done = checks.filter(c => c.done).length;
    const pct = Math.round((done / checks.length) * 100);
    $('#readinessPct').textContent = pct + '%';
    $('#readinessBar').style.width = pct + '%';
    $('#readinessList').innerHTML = checks.map(c =>
      `<div class="check-item${c.done ? ' is-done' : ''}"><b>${c.done ? '✓' : '·'}</b><span>${escapeHtml(c.label)}</span></div>`
    ).join('');
  }

  /* PROJECTS */
  async function loadData() {
    $('#connectionStatus').textContent = 'Connected. Admin role verified by Supabase RLS.';
    const [projects, messages, unread] = await Promise.all([
      client.from('projects').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
      client.from('contact_messages').select('id', { count: 'exact', head: true }),
      client.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'unread')
    ]);
    if (projects.error) {
      $('#connectionStatus').textContent = 'Database error: ' + projects.error.message;
      return;
    }
    cachedProjects = projects.data || [];
    projectTitlesById = new Map(cachedProjects.map(p => [p.id, p.title]));
    $('#projectCount').textContent = cachedProjects.length;
    $('#navProjectCount').textContent = cachedProjects.length;
    $('#publishedCount').textContent = cachedProjects.filter(p => p.published).length;
    $('#messageCount').textContent = messages.count ?? '—';
    const unreadNum = typeof unread.count === 'number' ? unread.count : 0;
    $('#unreadCount').textContent = typeof unread.count === 'number' ? unreadNum + ' unread' : '';
    const navUnread = $('#navUnreadBadge');
    if (navUnread) {
      navUnread.textContent = unreadNum;
      navUnread.classList.toggle('hidden', unreadNum === 0);
    }
    renderProjects();
    renderOverviewProjects();
  }

  function renderOverviewProjects() {
    const el = $('#overviewProjects');
    if (!el) return;
    el.innerHTML = cachedProjects.slice(0, 4).map(p =>
      `<div class="mini-row">
        <div><b>${escapeHtml(p.title)}</b><small>${escapeHtml(p.category)} · ${p.published ? 'Published' : 'Draft'}</small></div>
        <span class="pill ${p.published ? 'is-live' : 'is-draft'}">${p.published ? 'Live' : 'Draft'}</span>
      </div>`
    ).join('') || '<p class="muted small-note">No projects yet.</p>';
  }

  function renderProjects() {
    const q = ($('#projectSearch')?.value || '').trim().toLowerCase();
    const list = cachedProjects.filter(p => {
      if (projectFilter === 'published' && !p.published) return false;
      if (projectFilter === 'draft' && p.published) return false;
      if (projectFilter === 'featured' && !p.featured) return false;
      if (['web', 'app', 'creative'].includes(projectFilter) && p.category !== projectFilter) return false;
      if (q && !((p.title || '') + ' ' + (p.summary_en || '') + ' ' + (p.summary_hi || '')).toLowerCase().includes(q)) return false;
      return true;
    });
    $('#projectList').innerHTML = list.length ? list.map(p => {
      const idx = cachedProjects.findIndex(x => x.id === p.id);
      return `<article class="item-row">
        <div class="item-main">
          <div class="item-title-row">
            <b>${escapeHtml(p.title)}</b>
            <span class="pill">${escapeHtml(p.category)}</span>
            <span class="pill ${p.published ? 'is-live' : 'is-draft'}">${p.published ? 'Published' : 'Draft'}</span>
            ${p.featured ? '<span class="pill is-featured">★ Featured</span>' : ''}
          </div>
          <p>${escapeHtml(p.summary_en || p.summary_hi || 'No summary yet.')}</p>
        </div>
        <div class="item-actions">
          <button type="button" data-move-project="up" data-id="${escapeHtml(p.id)}" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
          <button type="button" data-move-project="down" data-id="${escapeHtml(p.id)}" ${idx === cachedProjects.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
          <button type="button" data-toggle-publish="${escapeHtml(p.id)}">${p.published ? 'Unpublish' : 'Publish'}</button>
          <button type="button" data-toggle-feature="${escapeHtml(p.id)}">${p.featured ? 'Unfeature' : '★ Feature'}</button>
          <button type="button" data-duplicate="${escapeHtml(p.id)}">Copy</button>
          <button type="button" data-edit="${escapeHtml(p.id)}">Edit</button>
          <button type="button" class="danger" data-delete="${escapeHtml(p.id)}">Delete</button>
        </div>
      </article>`;
    }).join('') : '<p class="muted small-note">No matching projects found.</p>';
  }

  $('#projectSearch')?.addEventListener('input', renderProjects);
  $('#projectFilters')?.addEventListener('click', e => {
    const chip = e.target.closest('[data-pfilter]');
    if (!chip) return;
    $$('#projectFilters .chip').forEach(c => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    projectFilter = chip.dataset.pfilter;
    renderProjects();
  });

  async function swapSortOrder(table, list, id, direction) {
    const idx = list.findIndex(x => x.id === id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    const a = list[idx], b = list[swapIdx];
    const orderA = Number(a.sort_order ?? idx);
    const orderB = Number(b.sort_order ?? swapIdx);
    const nextA = orderA === orderB ? swapIdx : orderB;
    const nextB = orderA === orderB ? idx : orderA;
    const [r1, r2] = await Promise.all([
      client.from(table).update({ sort_order: nextA }).eq('id', a.id),
      client.from(table).update({ sort_order: nextB }).eq('id', b.id)
    ]);
    if (r1.error || r2.error) { toast((r1.error || r2.error).message, 'error'); return; }
    toast('Order updated.', 'success');
  }

  $('#projectList').addEventListener('click', async e => {
    const move = e.target.closest('[data-move-project]');
    const pub = e.target.closest('[data-toggle-publish]');
    const feat = e.target.closest('[data-toggle-feature]');
    const dup = e.target.closest('[data-duplicate]');
    const edit = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-delete]');
    if (move) {
      await swapSortOrder('projects', cachedProjects, move.dataset.id, move.dataset.moveProject);
      await loadData();
    } else if (pub) {
      const item = cachedProjects.find(x => x.id === pub.dataset.togglePublish);
      if (!item) return;
      const { error } = await client.from('projects').update({ published: !item.published, updated_at: new Date().toISOString() }).eq('id', item.id);
      if (error) toast(error.message, 'error');
      else { toast(item.published ? 'Moved to draft.' : 'Project published live!', 'success'); await loadData(); renderReadiness(); }
    } else if (feat) {
      const item = cachedProjects.find(x => x.id === feat.dataset.toggleFeature);
      if (!item) return;
      const { error } = await client.from('projects').update({ featured: !item.featured, updated_at: new Date().toISOString() }).eq('id', item.id);
      if (error) toast(error.message, 'error');
      else { toast(item.featured ? 'Removed featured badge.' : 'Marked as featured!', 'success'); await loadData(); }
    } else if (dup) {
      const item = cachedProjects.find(x => x.id === dup.dataset.duplicate);
      if (!item) return;
      const { error } = await client.from('projects').insert({
        title: item.title + ' (Copy)',
        category: item.category,
        summary_en: item.summary_en || null,
        summary_hi: item.summary_hi || null,
        description_en: item.description_en || null,
        description_hi: item.description_hi || null,
        project_url: item.project_url || null,
        source_url: item.source_url || null,
        featured: false,
        published: false,
        sort_order: cachedProjects.length
      });
      if (error) toast(error.message, 'error');
      else { toast('Duplicated as draft.', 'success'); await loadData(); }
    } else if (edit) {
      const { data, error } = await client.from('projects').select('*').eq('id', edit.dataset.edit).single();
      if (error) { toast(error.message, 'error'); return; }
      openEditor(data);
    } else if (del) {
      const ok = await askConfirm('Delete project?', 'This will permanently delete the project from Supabase.', 'Delete');
      if (!ok) return;
      const { error } = await client.from('projects').delete().eq('id', del.dataset.delete);
      if (error) toast(error.message, 'error');
      else { toast('Project deleted.', 'success'); await Promise.all([loadData(), loadAnalytics()]); renderReadiness(); }
    }
  });

  /* PROFILE + LIVE PREVIEW */
  function updateProfilePreview() {
    const name = ($('#profileName').value || 'Pankaj Kumar').trim();
    const title = ($('#profileTitle').value || 'Student | Web Developer | Creative Creator').trim();
    const loc = ($('#profileLocation').value || 'Sasaram, Bihar').trim();
    const aboutEn = $('#profileAboutEn').value || '';
    const aboutHi = $('#profileAboutHi').value || '';
    $('#previewName').textContent = name;
    $('#previewTitle').textContent = title;
    $('#previewLocation').textContent = '⌖ ' + loc + ', India';
    $('#previewAbout').textContent = aboutEn || 'Your English bio preview appears here as you type.';
    $('#aboutEnCount').textContent = aboutEn.length + ' / 3000';
    $('#aboutHiCount').textContent = aboutHi.length + ' / 3000';
    const av = $('#previewAvatar');
    if (av && !cachedProfile?.avatar_path) {
      av.textContent = name.split(' ').map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || 'PK';
    }
  }
  ['#profileName', '#profileTitle', '#profileLocation', '#profileAboutEn', '#profileAboutHi'].forEach(sel => {
    $(sel)?.addEventListener('input', updateProfilePreview);
  });

  function renderAssetPreviews(profile) {
    const container = $('#currentAssets');
    if (!container) return;
    const items = [];
    if (profile?.avatar_path) {
      const avatarUrl = versionedPublicUrl(profile.avatar_path, profile.updated_at);
      const pv = $('#previewAvatar');
      if (pv) pv.innerHTML = `<img src="${escapeHtml(avatarUrl)}" alt="Avatar">`;
      items.push(
        `<div class="asset-preview-item">
          <img src="${escapeHtml(avatarUrl)}" alt="Current profile photo">
          <div>
            <b>Profile photo</b><br>
            <a href="${escapeHtml(avatarUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>
            <button type="button" class="mini-link-btn" data-copy-asset="${escapeHtml(avatarUrl)}">Copy URL</button>
            <button type="button" class="mini-link-btn is-danger" data-delete-asset="avatar">Remove</button>
          </div>
        </div>`
      );
    }
    if (profile?.resume_path) {
      const resumeUrl = versionedPublicUrl(profile.resume_path, profile.updated_at);
      items.push(
        `<div class="asset-preview-item">
          <div>
            <b>Resume PDF</b><br>
            <a href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer">Open PDF ↗</a>
            <button type="button" class="mini-link-btn" data-copy-asset="${escapeHtml(resumeUrl)}">Copy URL</button>
            <button type="button" class="mini-link-btn is-danger" data-delete-asset="resume">Remove</button>
          </div>
        </div>`
      );
    }
    container.innerHTML = items.join('');
  }

  $('#currentAssets')?.addEventListener('click', async e => {
    const cp = e.target.closest('[data-copy-asset]');
    const del = e.target.closest('[data-delete-asset]');
    if (cp) copyText(cp.dataset.copyAsset, 'Asset URL copied!');
    if (del && cachedProfile) {
      const isResume = del.dataset.deleteAsset === 'resume';
      const path = isResume ? cachedProfile.resume_path : cachedProfile.avatar_path;
      const ok = await askConfirm('Remove ' + (isResume ? 'resume' : 'photo') + '?', 'This removes the file from Storage and clears it from your profile.', 'Remove');
      if (!ok) return;
      if (path) await client.storage.from('portfolio-assets').remove([path]);
      const patch = { [isResume ? 'resume_path' : 'avatar_path']: null, updated_at: new Date().toISOString() };
      const { error } = await client.from('profile').update(patch).eq('id', cachedProfile.id);
      if (error) { toast(error.message, 'error'); return; }
      toast((isResume ? 'Resume' : 'Photo') + ' removed.', 'success');
      await loadProfile();
      renderReadiness();
    }
  });

  async function loadProfile() {
    const { data, error } = await client
      .from('profile')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      setMessage($('#profileMessage'), 'Could not load profile: ' + error.message, 'error');
      return;
    }
    cachedProfile = data || {};
    $('#profileName').value = cachedProfile.display_name || 'Pankaj Kumar';
    $('#profileTitle').value = cachedProfile.professional_title || 'Student | Web Developer | Creative Creator';
    $('#profileLocation').value = cachedProfile.location || 'Sasaram, Bihar';
    $('#profileAboutEn').value = cachedProfile.about_en || '';
    $('#profileAboutHi').value = cachedProfile.about_hi || '';
    updateProfilePreview();
    renderAssetPreviews(cachedProfile);
  }

  $('#profileForm').addEventListener('submit', async e => {
    e.preventDefault();
    const message = $('#profileMessage');
    setMessage(message, 'Saving…');
    const row = {
      display_name: $('#profileName').value.trim(),
      professional_title: $('#profileTitle').value.trim(),
      location: $('#profileLocation').value.trim(),
      about_en: $('#profileAboutEn').value.trim() || null,
      about_hi: $('#profileAboutHi').value.trim() || null,
      updated_at: new Date().toISOString()
    };
    const query = cachedProfile?.id
      ? client.from('profile').update(row).eq('id', cachedProfile.id)
      : client.from('profile').insert(row);
    const { error } = await query;
    if (error) {
      setMessage(message, 'Save failed: ' + error.message, 'error');
      toast('Profile save failed.', 'error');
      return;
    }
    setMessage(message, 'Profile saved successfully.', 'success');
    toast('Profile saved.', 'success');
    await loadProfile();
    renderReadiness();
  });

  /* SKILLS */
  async function loadSkills() {
    const { data, error } = await client.from('skills').select('*').order('sort_order').order('name');
    if (error) { setMessage($('#skillMessage'), error.message, 'error'); return; }
    cachedSkills = data || [];
    renderSkills();
  }

  function renderSkills() {
    const q = ($('#skillSearch')?.value || '').trim().toLowerCase();
    const list = cachedSkills.filter(s => !q || (s.name + ' ' + s.category).toLowerCase().includes(q));
    $('#skillList').innerHTML = list.map(s => {
      const idx = cachedSkills.findIndex(x => x.id === s.id);
      return `<article class="item-row">
        <div class="item-main">
          <div class="item-title-row">
            <b>${escapeHtml(s.name)}</b>
            <span class="pill">${escapeHtml(s.category)}</span>
            <span class="pill ${s.visible ? 'is-live' : 'is-draft'}">${s.visible ? 'Visible' : 'Hidden'}</span>
          </div>
        </div>
        <div class="item-actions">
          <button type="button" data-move-skill="up" data-id="${escapeHtml(s.id)}" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-move-skill="down" data-id="${escapeHtml(s.id)}" ${idx === cachedSkills.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" data-skill-edit="${escapeHtml(s.id)}">Edit</button>
          <button type="button" data-skill-toggle="${escapeHtml(s.id)}">${s.visible ? 'Hide' : 'Show'}</button>
          <button type="button" class="danger" data-skill-delete="${escapeHtml(s.id)}">Delete</button>
        </div>
      </article>`;
    }).join('') || '<p class="muted small-note">No skills found.</p>';
  }
  $('#skillSearch')?.addEventListener('input', renderSkills);

  $('#skillForm').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await client.from('skills').insert({
      name: $('#skillName').value.trim(),
      category: $('#skillCategory').value.trim() || 'general',
      sort_order: cachedSkills.length
    });
    setMessage($('#skillMessage'), error ? error.message : 'Skill added.', error ? 'error' : 'success');
    if (!error) {
      e.target.reset();
      $('#skillCategory').value = 'general';
      toast('Skill added.', 'success');
      await loadSkills();
      renderReadiness();
    }
  });

  const skillDialog = $('#skillDialog');
  $('#cancelSkillDialog')?.addEventListener('click', () => skillDialog.close());
  $('#skillEditForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const id = $('#editSkillId').value;
    const { error } = await client.from('skills').update({
      name: $('#editSkillName').value.trim(),
      category: $('#editSkillCategory').value.trim() || 'general'
    }).eq('id', id);
    if (error) { toast(error.message, 'error'); return; }
    skillDialog.close();
    toast('Skill updated.', 'success');
    await loadSkills();
  });

  $('#skillList').addEventListener('click', async e => {
    const move = e.target.closest('[data-move-skill]');
    const edit = e.target.closest('[data-skill-edit]');
    const toggle = e.target.closest('[data-skill-toggle]');
    const del = e.target.closest('[data-skill-delete]');
    if (move) {
      await swapSortOrder('skills', cachedSkills, move.dataset.id, move.dataset.moveSkill);
      await loadSkills();
    } else if (edit) {
      const s = cachedSkills.find(x => x.id === edit.dataset.skillEdit);
      if (!s) return;
      $('#editSkillId').value = s.id;
      $('#editSkillName').value = s.name;
      $('#editSkillCategory').value = s.category || 'general';
      skillDialog.showModal();
    } else if (toggle) {
      const s = cachedSkills.find(x => x.id === toggle.dataset.skillToggle);
      if (!s) return;
      const { error } = await client.from('skills').update({ visible: !s.visible }).eq('id', s.id);
      if (error) toast(error.message, 'error');
      await loadSkills();
      renderReadiness();
    } else if (del) {
      const ok = await askConfirm('Delete skill?', 'Remove this skill from your portfolio?', 'Delete');
      if (!ok) return;
      const { error } = await client.from('skills').delete().eq('id', del.dataset.skillDelete);
      if (error) toast(error.message, 'error');
      else toast('Skill deleted.', 'success');
      await loadSkills();
      renderReadiness();
    }
  });

  /* SOCIAL LINKS */
  async function loadSocials() {
    const { data, error } = await client.from('social_links').select('*').order('sort_order').order('platform');
    if (error) { setMessage($('#socialMessage'), error.message, 'error'); return; }
    cachedSocials = data || [];
    $('#socialList').innerHTML = cachedSocials.map((s, idx) => {
      const safeUrl = safeHttpUrl(s.url);
      return `<article class="item-row">
        <div class="item-main">
          <div class="item-title-row">
            <b>${escapeHtml(s.platform)}</b>
            <span class="pill ${s.visible ? 'is-live' : 'is-draft'}">${s.visible ? 'Visible' : 'Hidden'}</span>
          </div>
          <p>${escapeHtml(s.url)}</p>
        </div>
        <div class="item-actions">
          <button type="button" data-move-social="up" data-id="${escapeHtml(s.id)}" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-move-social="down" data-id="${escapeHtml(s.id)}" ${idx === cachedSocials.length - 1 ? 'disabled' : ''}>↓</button>
          ${safeUrl ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}
          <button type="button" data-social-toggle="${escapeHtml(s.id)}">${s.visible ? 'Hide' : 'Show'}</button>
          <button type="button" class="danger" data-social-delete="${escapeHtml(s.id)}">Delete</button>
        </div>
      </article>`;
    }).join('') || '<p class="muted small-note">No social links added yet.</p>';
  }

  $('#socialForm').addEventListener('submit', async e => {
    e.preventDefault();
    const socialUrl = safeHttpUrl($('#socialUrl').value);
    if (!socialUrl) { setMessage($('#socialMessage'), 'Enter a valid http/https profile URL.', 'error'); return; }
    const { error } = await client.from('social_links').insert({
      platform: $('#socialPlatform').value.trim(),
      url: socialUrl,
      sort_order: cachedSocials.length
    });
    setMessage($('#socialMessage'), error ? error.message : 'Social link added.', error ? 'error' : 'success');
    if (!error) {
      e.target.reset();
      toast('Social link added.', 'success');
      await loadSocials();
      renderReadiness();
    }
  });

  $('#socialList').addEventListener('click', async e => {
    const move = e.target.closest('[data-move-social]');
    const toggle = e.target.closest('[data-social-toggle]');
    const del = e.target.closest('[data-social-delete]');
    if (move) {
      await swapSortOrder('social_links', cachedSocials, move.dataset.id, move.dataset.moveSocial);
      await loadSocials();
    } else if (toggle) {
      const s = cachedSocials.find(x => x.id === toggle.dataset.socialToggle);
      if (!s) return;
      const { error } = await client.from('social_links').update({ visible: !s.visible }).eq('id', s.id);
      if (error) toast(error.message, 'error');
      await loadSocials();
      renderReadiness();
    } else if (del) {
      const ok = await askConfirm('Delete social link?', 'Remove this profile link from your portfolio?', 'Delete');
      if (!ok) return;
      const { error } = await client.from('social_links').delete().eq('id', del.dataset.socialDelete);
      if (error) toast(error.message, 'error');
      else toast('Social link deleted.', 'success');
      await loadSocials();
      renderReadiness();
    }
  });

  /* INBOX */
  async function loadInbox() {
    const { data, error } = await client
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) { $('#inboxList').textContent = 'Inbox error: ' + error.message; return; }
    cachedMessages = data || [];
    renderInbox();
    renderOverviewMessages();
  }

  function renderOverviewMessages() {
    const el = $('#overviewMessages');
    if (!el) return;
    el.innerHTML = cachedMessages.slice(0, 4).map(m =>
      `<div class="mini-row">
        <div><b>${escapeHtml(m.name)}</b><small>${escapeHtml(m.subject || 'No subject')}</small></div>
        <span class="pill ${m.status === 'unread' ? 'is-unread' : ''}">${escapeHtml(m.status)}</span>
      </div>`
    ).join('') || '<p class="muted small-note">No messages yet.</p>';
  }

  function renderInbox() {
    const q = ($('#inboxSearch')?.value || '').trim().toLowerCase();
    const list = cachedMessages.filter(m => {
      if (inboxFilter !== 'all' && m.status !== inboxFilter) return false;
      if (q && !((m.name || '') + ' ' + (m.email || '') + ' ' + (m.subject || '') + ' ' + (m.message || '')).toLowerCase().includes(q)) return false;
      return true;
    });
    $('#inboxList').innerHTML = list.map(m => {
      const replySubject = encodeURIComponent('Re: ' + (m.subject || 'Portfolio inquiry'));
      const mailtoHref = 'mailto:' + encodeURIComponent(m.email) + '?subject=' + replySubject;
      return `<article class="item-row${m.status === 'unread' ? ' is-unread' : ''}">
        <div class="item-main">
          <div class="item-title-row">
            <b>${escapeHtml(m.name)} — ${escapeHtml(m.subject || 'No subject')}</b>
            <span class="pill ${m.status === 'unread' ? 'is-unread' : ''}">${escapeHtml(m.status)}</span>
          </div>
          <p>${escapeHtml(m.email)} · ${new Date(m.created_at).toLocaleString()}</p>
          <p class="inbox-body">${escapeHtml(m.message)}</p>
        </div>
        <div class="item-actions">
          <a href="${escapeHtml(mailtoHref)}">Reply</a>
          <button type="button" data-copy-email="${escapeHtml(m.email)}">Copy email</button>
          <button type="button" data-msg-status="${m.status === 'read' ? 'unread' : 'read'}" data-id="${escapeHtml(m.id)}">${m.status === 'read' ? 'Mark unread' : 'Mark read'}</button>
          <button type="button" data-msg-status="${m.status === 'archived' ? 'read' : 'archived'}" data-id="${escapeHtml(m.id)}">${m.status === 'archived' ? 'Restore' : 'Archive'}</button>
          <button type="button" class="danger" data-message-delete="${escapeHtml(m.id)}">Delete</button>
        </div>
      </article>`;
    }).join('') || '<p class="muted small-note">No messages in this view.</p>';
  }

  $('#inboxSearch')?.addEventListener('input', renderInbox);
  $('#inboxFilters')?.addEventListener('click', e => {
    const chip = e.target.closest('[data-mfilter]');
    if (!chip) return;
    $$('#inboxFilters .chip').forEach(c => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    inboxFilter = chip.dataset.mfilter;
    renderInbox();
  });
  $('#refreshInbox').addEventListener('click', loadInbox);

  $('#inboxList').addEventListener('click', async e => {
    const cp = e.target.closest('[data-copy-email]');
    const statusBtn = e.target.closest('[data-msg-status]');
    const del = e.target.closest('[data-message-delete]');
    if (cp) { copyText(cp.dataset.copyEmail, 'Email copied!'); return; }
    if (del) {
      const ok = await askConfirm('Delete message?', 'This contact message will be permanently deleted.', 'Delete');
      if (!ok) return;
      const { error } = await client.from('contact_messages').delete().eq('id', del.dataset.messageDelete);
      if (error) toast(error.message, 'error');
      else { toast('Message deleted.', 'success'); await Promise.all([loadInbox(), loadData()]); }
      return;
    }
    if (statusBtn) {
      const { error } = await client.from('contact_messages').update({ status: statusBtn.dataset.msgStatus }).eq('id', statusBtn.dataset.id);
      if (error) toast(error.message, 'error');
      else await Promise.all([loadInbox(), loadData()]);
    }
  });

  /* ANALYTICS + CHARTS + CSV */
  function renderBarList(containerId, entries, unit, emptyText) {
    const el = $(containerId);
    if (!el) return;
    if (!entries.length) { el.innerHTML = `<p class="muted small-note">${escapeHtml(emptyText)}</p>`; return; }
    const max = Math.max(...entries.map(x => x[1]), 1);
    el.innerHTML = entries.map(([label, val]) =>
      `<div class="bar-row">
        <div class="bar-row-top"><b>${escapeHtml(label)}</b><span>${val} ${escapeHtml(unit)}</span></div>
        <div class="bar-track"><i style="width:${Math.max(4, Math.round((val / max) * 100))}%"></i></div>
      </div>`
    ).join('');
  }

  async function loadAnalytics() {
    const days = Number($('#analyticsPeriod').value || 30);
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const { data, error } = await client
      .from('site_events')
      .select('event_name,page_path,project_id,referrer_host,created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5000);
    if (error) { setMessage($('#analyticsMessage'), 'Analytics unavailable: ' + error.message, 'error'); return; }
    cachedEvents = data || [];
    const views = cachedEvents.filter(x => x.event_name === 'page_view').length;
    const clicks = cachedEvents.filter(x => x.event_name === 'project_click').length;
    $('#analyticsViews').textContent = views;
    $('#analyticsClicks').textContent = clicks;
    $('#analyticsEvents').textContent = cachedEvents.length;
    if (days === 30) $('#overviewViews').textContent = views;
    $('#sparkRange').textContent = `Last ${days} days`;

    /* Daily sparkline */
    const bucket = new Map();
    const bucketDays = Math.min(days, 30);
    for (let i = bucketDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      bucket.set(d, 0);
    }
    cachedEvents.forEach(ev => {
      const d = (ev.created_at || '').slice(0, 10);
      if (bucket.has(d)) bucket.set(d, bucket.get(d) + 1);
    });
    const maxDay = Math.max(...bucket.values(), 1);
    $('#dailyChart').innerHTML = [...bucket.entries()].map(([day, count]) => {
      const h = count === 0 ? 3 : Math.max(8, Math.round((count / maxDay) * 74));
      return `<div class="daily-bar${count === 0 ? ' is-zero' : ''}" style="height:${h}px" title="${day}: ${count} events"></div>`;
    }).join('');

    const pages = {};
    cachedEvents.filter(x => x.event_name === 'page_view').forEach(x => {
      const k = x.page_path || '/'; pages[k] = (pages[k] || 0) + 1;
    });
    renderBarList('#popularPages', Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8), 'views', 'No page views recorded yet.');

    const ids = {};
    cachedEvents.filter(x => x.event_name === 'project_click' && x.project_id).forEach(x => {
      ids[x.project_id] = (ids[x.project_id] || 0) + 1;
    });
    const missingIds = Object.keys(ids).filter(id => !projectTitlesById.has(id));
    if (missingIds.length) {
      const { data: extraProjects } = await client.from('projects').select('id,title').in('id', missingIds);
      (extraProjects || []).forEach(p => projectTitlesById.set(p.id, p.title));
    }
    const projEntries = Object.entries(ids).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([id, n]) => [projectTitlesById.get(id) || ('Deleted project (' + id.slice(0, 8) + ')'), n]);
    renderBarList('#popularProjects', projEntries, 'clicks', 'No project clicks recorded yet.');

    const sources = {};
    cachedEvents.forEach(x => {
      const src = x.referrer_host || 'Direct / unknown'; sources[src] = (sources[src] || 0) + 1;
    });
    renderBarList('#trafficSources', Object.entries(sources).sort((a, b) => b[1] - a[1]).slice(0, 8), 'events', 'No traffic sources recorded yet.');
    setMessage($('#analyticsMessage'), `Showing ${cachedEvents.length} events from the last ${days} days.`);
  }

  $('#refreshAnalytics').addEventListener('click', loadAnalytics);
  $('#analyticsPeriod').addEventListener('change', loadAnalytics);

  $('#exportAnalyticsCsv')?.addEventListener('click', () => {
    if (!cachedEvents.length) { toast('No analytics events to export.', 'error'); return; }
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = ['created_at,event_name,page_path,project_title,referrer_host', ...cachedEvents.map(ev =>
      [ev.created_at, ev.event_name, ev.page_path || '', ev.project_id ? (projectTitlesById.get(ev.project_id) || ev.project_id) : '', ev.referrer_host || ''].map(esc).join(',')
    )].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `portfolio-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('CSV exported!', 'success');
  });

  $('#cleanupOldEvents')?.addEventListener('click', async () => {
    const ok = await askConfirm('Cleanup old events?', 'Delete all analytics events older than 90 days? Contact messages will NOT be touched.', 'Delete old');
    if (!ok) return;
    const cutoff = new Date(Date.now() - 90 * 86400000).toISOString();
    const { error } = await client.from('site_events').delete().lt('created_at', cutoff);
    if (error) toast(error.message, 'error');
    else { toast('Old analytics cleaned up.', 'success'); await loadAnalytics(); }
  });

  /* ASSETS UPLOAD */
  async function uploadAsset(kind) {
    const isResume = kind === 'resume';
    const input = $(isResume ? '#resumeFile' : '#avatarFile');
    const message = $(isResume ? '#resumeUploadMessage' : '#avatarUploadMessage');
    const file = input.files[0];
    if (!file) { setMessage(message, 'Choose a file first.', 'error'); return; }
    if (isResume && file.type !== 'application/pdf') { setMessage(message, 'Please select a PDF file.', 'error'); return; }
    if (!isResume && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setMessage(message, 'Use JPG, PNG or WebP.', 'error'); return; }
    if (file.size > (isResume ? 8 : 5) * 1024 * 1024) { setMessage(message, 'File is too large.', 'error'); return; }
    setMessage(message, 'Uploading…');
    const ext = isResume ? 'pdf' : (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg');
    const path = isResume ? 'profile/resume.pdf' : 'profile/avatar.' + ext;
    const { error: upError } = await client.storage.from('portfolio-assets').upload(path, file, { upsert: true, contentType: file.type });
    if (upError) { setMessage(message, 'Upload failed: ' + upError.message, 'error'); return; }
    const nowIso = new Date().toISOString();
    const patch = { [isResume ? 'resume_path' : 'avatar_path']: path, updated_at: nowIso };
    const result = cachedProfile?.id
      ? await client.from('profile').update(patch).eq('id', cachedProfile.id)
      : await client.from('profile').insert({
        display_name: 'Pankaj Kumar',
        professional_title: 'Student | Web Developer | Creative Creator',
        location: 'Sasaram, Bihar',
        ...patch
      });
    if (result.error) { setMessage(message, 'Uploaded, but profile update failed: ' + result.error.message, 'error'); return; }
    setMessage(message, 'Uploaded successfully: ' + versionedPublicUrl(path, nowIso), 'success');
    toast((isResume ? 'Resume' : 'Profile photo') + ' uploaded!', 'success');
    input.value = '';
    await loadProfile();
    renderReadiness();
  }
  $('#uploadResume').addEventListener('click', () => uploadAsset('resume'));
  $('#uploadAvatar').addEventListener('click', () => uploadAsset('avatar'));

  /* BACKUP EXPORT & QUICK COPY */
  function exportBackup() {
    const payload = {
      exported_at: new Date().toISOString(),
      profile: cachedProfile,
      projects: cachedProjects,
      skills: cachedSkills,
      social_links: cachedSocials
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pankaj-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMessage($('#backupMessage'), 'Backup downloaded successfully.', 'success');
    toast('Backup JSON downloaded!', 'success');
  }
  $('#exportBackupBtn')?.addEventListener('click', exportBackup);
  $('#quickExportBackup')?.addEventListener('click', exportBackup);
  $('#quickCopyUrl')?.addEventListener('click', () => copyText(livePortfolioUrl(), 'Live portfolio URL copied!'));

  /* DEGREES & CERTIFICATES (Storage: portfolio-assets/certificates/) */
  let cachedCerts = [];
  const slugPart = s => String(s || '').trim()
    .replace(/[^a-zA-Z0-9 ]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60) || 'na';
  function parseCertMeta(name) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    const base = name.slice(0, Math.max(0, name.length - ext.length - 1));
    const parts = base.split('__');
    const clean = s => (s && s !== 'na') ? s.replace(/-/g, ' ') : '';
    if (parts.length >= 4) {
      return { title: clean(parts[1]) || 'Certificate', issuer: clean(parts[2]), year: clean(parts[3]), ext };
    }
    return { title: clean(base) || 'Certificate', issuer: '', year: '', ext };
  }
  async function loadCertificates() {
    const container = $('#certAdminList');
    if (!container) return;
    const { data, error } = await client.storage.from('portfolio-assets')
      .list('certificates', { limit: 50, sortBy: { column: 'name', order: 'desc' } });
    if (error) {
      container.innerHTML = `<p class="muted small-note">Could not load certificates: ${escapeHtml(error.message)}</p>`;
      return;
    }
    cachedCerts = (data || []).filter(f => f && f.name && !f.name.startsWith('.') && /\.(pdf|jpe?g|png|webp)$/i.test(f.name));
    const navCount = $('#navCertCount');
    if (navCount) navCount.textContent = cachedCerts.length;
    if (!cachedCerts.length) {
      container.innerHTML = '<p class="muted small-note">No degrees or certificates uploaded yet. Upload your first verified document above.</p>';
      return;
    }
    container.innerHTML = cachedCerts.map(f => {
      const meta = parseCertMeta(f.name);
      const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(meta.ext);
      const fileUrl = client.storage.from('portfolio-assets').getPublicUrl('certificates/' + f.name).data.publicUrl;
      return `<article class="cert-admin-card">
        <div class="cert-admin-thumb">${isImage ? `<img src="${escapeHtml(fileUrl)}" alt="${escapeHtml(meta.title)}">` : 'PDF'}</div>
        <div class="cert-admin-info">
          <b>${escapeHtml(meta.title)}</b>
          <small>${escapeHtml([meta.issuer, meta.year].filter(Boolean).join(' · ') || meta.ext.toUpperCase())}</small>
          <div class="cert-admin-actions">
            <a href="${escapeHtml(fileUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>
            <button type="button" data-copy-cert="${escapeHtml(fileUrl)}">Copy URL</button>
            <button type="button" class="danger" data-delete-cert="${escapeHtml(f.name)}">Delete</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }
  $('#refreshCerts')?.addEventListener('click', loadCertificates);
  $('#certUploadForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const file = $('#certFile').files[0];
    const message = $('#certUploadMessage');
    if (!file) { setMessage(message, 'Choose a PDF or image file first.', 'error'); return; }
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { setMessage(message, 'Only PDF, JPG, PNG or WebP files are allowed.', 'error'); return; }
    if (file.size > 8 * 1024 * 1024) { setMessage(message, 'File must be under 8 MB.', 'error'); return; }
    const btn = $('#uploadCertBtn');
    if (btn) btn.disabled = true;
    setMessage(message, 'Uploading certificate…');
    try {
      const ext = file.type === 'application/pdf' ? 'pdf' : (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg');
      const title = $('#certTitle').value.trim();
      const issuer = $('#certIssuer').value.trim();
      const year = $('#certYear').value.trim();
      const path = `certificates/${Date.now()}__${slugPart(title)}__${slugPart(issuer)}__${slugPart(year)}.${ext}`;
      const { error } = await client.storage.from('portfolio-assets').upload(path, file, { upsert: false, contentType: file.type });
      if (error) { setMessage(message, 'Upload failed: ' + error.message, 'error'); return; }
      e.target.reset();
      setMessage(message, 'Certificate uploaded & live on portfolio!', 'success');
      toast('Certificate uploaded!', 'success');
      await loadCertificates();
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  $('#certAdminList')?.addEventListener('click', async e => {
    const cp = e.target.closest('[data-copy-cert]');
    const del = e.target.closest('[data-delete-cert]');
    if (cp) { copyText(cp.dataset.copyCert, 'Certificate URL copied!'); return; }
    if (del) {
      const ok = await askConfirm('Delete certificate?', 'Remove this uploaded degree/certificate from your public portfolio?', 'Delete');
      if (!ok) return;
      const { error } = await client.storage.from('portfolio-assets').remove(['certificates/' + del.dataset.deleteCert]);
      if (error) toast(error.message, 'error');
      else { toast('Certificate deleted.', 'success'); await loadCertificates(); }
    }
  });

  /* AUTH */
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    say('Signing in…');
    const { data, error } = await client.auth.signInWithPassword({
      email: $('#email').value.trim(),
      password: $('#password').value
    });
    if (error) { say(error.message, 'error'); return; }
    await adminCheck(data.session);
  });

  $('#googleLogin').addEventListener('click', async () => {
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.href.split('?')[0] }
    });
    if (error) say(error.message, 'error');
  });

  $('#logout').addEventListener('click', async () => {
    activeAdminId = null;
    await client.auth.signOut();
    login.classList.remove('hidden');
    dash.classList.add('hidden');
    refreshAllBtn?.classList.add('hidden');
    say('Signed out.', 'success');
  });

  /* PROJECT EDITOR DIALOG */
  const dialog = $('#projectDialog');
  const form = $('#projectForm');
  function openEditor(p = {}) {
    $('#dialogTitle').textContent = p.id ? 'Edit project' : 'New project';
    $('#projectId').value = p.id || '';
    $('#projectTitle').value = p.title || '';
    $('#projectCategory').value = p.category || 'web';
    $('#projectSummary').value = p.summary_en || '';
    $('#projectSummaryHi').value = p.summary_hi || '';
    $('#projectDescEn').value = p.description_en || '';
    $('#projectDescHi').value = p.description_hi || '';
    $('#projectUrl').value = p.project_url || '';
    $('#sourceUrl').value = p.source_url || '';
    $('#projectSortOrder').value = p.sort_order ?? cachedProjects.length;
    $('#projectFeatured').checked = !!p.featured;
    $('#projectPublished').checked = !!p.published;
    setMessage($('#projectMessage'), '');
    dialog.showModal();
  }
  $('#addProject').addEventListener('click', () => openEditor());
  $('#overviewNewProject')?.addEventListener('click', () => { switchTab('projects'); openEditor(); });
  $('#cancelDialog').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const rawProjectUrl = $('#projectUrl').value.trim();
    const rawSourceUrl = $('#sourceUrl').value.trim();
    const validatedProjectUrl = rawProjectUrl ? safeHttpUrl(rawProjectUrl) : null;
    const validatedSourceUrl = rawSourceUrl ? safeHttpUrl(rawSourceUrl) : null;
    if (rawProjectUrl && !validatedProjectUrl) {
      setMessage($('#projectMessage'), 'Live project URL must start with http:// or https://.', 'error');
      return;
    }
    if (rawSourceUrl && !validatedSourceUrl) {
      setMessage($('#projectMessage'), 'Source code URL must start with http:// or https://.', 'error');
      return;
    }
    const id = $('#projectId').value;
    const row = {
      title: $('#projectTitle').value.trim(),
      category: $('#projectCategory').value,
      summary_en: $('#projectSummary').value.trim(),
      summary_hi: $('#projectSummaryHi').value.trim() || null,
      description_en: $('#projectDescEn').value.trim() || null,
      description_hi: $('#projectDescHi').value.trim() || null,
      project_url: validatedProjectUrl,
      source_url: validatedSourceUrl,
      sort_order: Number.parseInt($('#projectSortOrder').value, 10) || 0,
      featured: $('#projectFeatured').checked,
      published: $('#projectPublished').checked,
      updated_at: new Date().toISOString()
    };
    const query = id ? client.from('projects').update(row).eq('id', id) : client.from('projects').insert(row);
    const { error } = await query;
    if (error) { setMessage($('#projectMessage'), error.message, 'error'); return; }
    dialog.close();
    toast(id ? 'Project updated!' : 'Project created!', 'success');
    await Promise.all([loadData(), loadAnalytics()]);
    renderReadiness();
  });

  client.auth.getSession().then(({ data }) => adminCheck(data.session));
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      activeAdminId = null;
      login.classList.remove('hidden');
      dash.classList.add('hidden');
      refreshAllBtn?.classList.add('hidden');
      return;
    }
    if (session) adminCheck(session);
  });
})();
