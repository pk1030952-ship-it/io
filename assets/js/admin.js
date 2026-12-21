(() => {
  const $ = s => document.querySelector(s);
  const url = window.PJ_SUPABASE_URL;
  const key = window.PJ_SUPABASE_ANON_KEY;
  const configured = url && key && !url.includes('YOUR_') && !key.includes('YOUR_');
  const setup = $('#setupNotice');
  const login = $('#loginView');
  const dash = $('#dashboardView');
  const msg = $('#authMessage');
  const toastEl = $('#toast');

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
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3800);
  }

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
  let projectTitlesById = new Map();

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

  function versionedPublicUrl(path, versionSeed) {
    const base = client.storage.from('portfolio-assets').getPublicUrl(path).data.publicUrl;
    const v = versionSeed ? encodeURIComponent(String(versionSeed)) : String(Date.now());
    return base + (base.includes('?') ? '&' : '?') + 'v=' + v;
  }

  async function adminCheck(session) {
    if (!session) {
      activeAdminId = null;
      login.classList.remove('hidden');
      dash.classList.add('hidden');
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
        return;
      }
      activeAdminId = session.user.id;
      login.classList.add('hidden');
      dash.classList.remove('hidden');
      $('#adminEmail').textContent = session.user.email || 'Signed in';
      await loadData();
      await Promise.all([loadProfile(), loadSkills(), loadSocials(), loadInbox(), loadAnalytics()]);
    } finally {
      adminCheckInFlight = false;
    }
  }

  async function loadData() {
    $('#connectionStatus').textContent = 'Connected. Admin role verified by Supabase RLS.';
    const [projects, messages, unread] = await Promise.all([
      client.from('projects').select('*').order('created_at', { ascending: false }),
      client.from('contact_messages').select('id', { count: 'exact', head: true }),
      client.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'unread')
    ]);
    if (projects.error) {
      $('#connectionStatus').textContent = 'Database error: ' + projects.error.message;
      return;
    }
    const list = projects.data || [];
    projectTitlesById = new Map(list.map(p => [p.id, p.title]));
    $('#projectCount').textContent = list.length;
    $('#publishedCount').textContent = list.filter(p => p.published).length;
    $('#messageCount').textContent = messages.count ?? '—';
    const unreadEl = $('#unreadCount');
    if (unreadEl) {
      unreadEl.textContent = typeof unread.count === 'number' ? unread.count + ' unread' : '';
    }
    $('#projectList').innerHTML = list.length
      ? list.map(p => (
        `<article class="project-row">
          <div>
            <b>${escapeHtml(p.title)}</b>
            <p>${escapeHtml(p.category)} · ${p.published ? 'Published' : 'Draft'}${p.featured ? ' · Featured' : ''}</p>
          </div>
          <div class="project-actions">
            <button type="button" data-edit="${escapeHtml(p.id)}">Edit</button>
            <button type="button" class="danger" data-delete="${escapeHtml(p.id)}">Delete</button>
          </div>
        </article>`
      )).join('')
      : '<p class="muted">No projects yet. Add your first verified project.</p>';
  }

  function renderAssetPreviews(profile) {
    const container = $('#currentAssets');
    if (!container) return;
    if (!profile || (!profile.avatar_path && !profile.resume_path)) {
      container.innerHTML = '';
      return;
    }
    const items = [];
    if (profile.avatar_path) {
      const avatarUrl = versionedPublicUrl(profile.avatar_path, profile.updated_at);
      items.push(
        `<div class="asset-preview-item">
          <img src="${escapeHtml(avatarUrl)}" alt="Current profile photo">
          <div><b>Profile photo</b><br><a href="${escapeHtml(avatarUrl)}" target="_blank" rel="noopener noreferrer">Open image ↗</a></div>
        </div>`
      );
    }
    if (profile.resume_path) {
      const resumeUrl = versionedPublicUrl(profile.resume_path, profile.updated_at);
      items.push(
        `<div class="asset-preview-item">
          <div><b>Resume PDF</b><br><a href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer">Open PDF ↗</a></div>
        </div>`
      );
    }
    container.innerHTML = items.join('');
  }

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
    const p = data || {};
    $('#profileName').value = p.display_name || 'Pankaj Kumar';
    $('#profileTitle').value = p.professional_title || 'Student | Web Developer | Creative Creator';
    $('#profileLocation').value = p.location || 'Sasaram, Bihar';
    $('#profileAboutEn').value = p.about_en || '';
    $('#profileAboutHi').value = p.about_hi || '';
    renderAssetPreviews(p);
  }

  $('#profileForm').addEventListener('submit', async e => {
    e.preventDefault();
    const message = $('#profileMessage');
    setMessage(message, 'Saving…');
    const { data: existing, error: readError } = await client
      .from('profile')
      .select('id')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (readError) {
      setMessage(message, 'Could not check existing profile: ' + readError.message, 'error');
      return;
    }
    const row = {
      display_name: $('#profileName').value.trim(),
      professional_title: $('#profileTitle').value.trim(),
      location: $('#profileLocation').value.trim(),
      about_en: $('#profileAboutEn').value.trim() || null,
      about_hi: $('#profileAboutHi').value.trim() || null,
      updated_at: new Date().toISOString()
    };
    const query = existing
      ? client.from('profile').update(row).eq('id', existing.id)
      : client.from('profile').insert(row);
    const { error } = await query;
    if (error) {
      setMessage(message, 'Save failed: ' + error.message, 'error');
      toast('Profile save failed: ' + error.message, 'error');
      return;
    }
    setMessage(message, 'Profile saved successfully.', 'success');
    toast('Profile saved.', 'success');
  });

  async function loadSkills() {
    const { data, error } = await client.from('skills').select('*').order('sort_order').order('name');
    if (error) {
      setMessage($('#skillMessage'), error.message, 'error');
      return;
    }
    $('#skillList').innerHTML = (data || []).map(s => (
      `<article class="project-row">
        <div>
          <b>${escapeHtml(s.name)}</b>
          <p>${escapeHtml(s.category)} · ${s.visible ? 'Visible' : 'Hidden'}</p>
        </div>
        <div class="project-actions">
          <button type="button" data-skill-toggle="${escapeHtml(s.id)}">${s.visible ? 'Hide' : 'Show'}</button>
          <button type="button" class="danger" data-skill-delete="${escapeHtml(s.id)}">Delete</button>
        </div>
      </article>`
    )).join('') || '<p class="muted">No skills added yet.</p>';
  }

  $('#skillForm').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await client.from('skills').insert({
      name: $('#skillName').value.trim(),
      category: $('#skillCategory').value.trim() || 'general'
    });
    setMessage($('#skillMessage'), error ? error.message : 'Skill added.', error ? 'error' : 'success');
    if (!error) {
      e.target.reset();
      $('#skillCategory').value = 'general';
      toast('Skill added.', 'success');
      await loadSkills();
    }
  });

  $('#skillList').addEventListener('click', async e => {
    const t = e.target.closest('[data-skill-toggle]');
    const d = e.target.closest('[data-skill-delete]');
    if (t) {
      const { data: s, error: readError } = await client
        .from('skills').select('visible').eq('id', t.dataset.skillToggle).single();
      if (readError) {
        toast(readError.message, 'error');
        return;
      }
      const { error } = await client
        .from('skills').update({ visible: !s.visible }).eq('id', t.dataset.skillToggle);
      if (error) toast(error.message, 'error');
      await loadSkills();
    }
    if (d && confirm('Delete this skill?')) {
      const { error } = await client.from('skills').delete().eq('id', d.dataset.skillDelete);
      if (error) toast(error.message, 'error');
      else toast('Skill deleted.', 'success');
      await loadSkills();
    }
  });

  async function loadSocials() {
    const { data, error } = await client.from('social_links').select('*').order('sort_order').order('platform');
    if (error) {
      setMessage($('#socialMessage'), error.message, 'error');
      return;
    }
    $('#socialList').innerHTML = (data || []).map(s => (
      `<article class="project-row">
        <div>
          <b>${escapeHtml(s.platform)}</b>
          <p>${escapeHtml(s.url)} · ${s.visible ? 'Visible' : 'Hidden'}</p>
        </div>
        <div class="project-actions">
          <button type="button" data-social-toggle="${escapeHtml(s.id)}">${s.visible ? 'Hide' : 'Show'}</button>
          <button type="button" class="danger" data-social-delete="${escapeHtml(s.id)}">Delete</button>
        </div>
      </article>`
    )).join('') || '<p class="muted">No social links added yet.</p>';
  }

  $('#socialForm').addEventListener('submit', async e => {
    e.preventDefault();
    const socialUrl = safeHttpUrl($('#socialUrl').value);
    if (!socialUrl) {
      setMessage($('#socialMessage'), 'Enter a valid http/https profile URL.', 'error');
      return;
    }
    const { error } = await client.from('social_links').insert({
      platform: $('#socialPlatform').value.trim(),
      url: socialUrl
    });
    setMessage($('#socialMessage'), error ? error.message : 'Social link added.', error ? 'error' : 'success');
    if (!error) {
      e.target.reset();
      toast('Social link added.', 'success');
      await loadSocials();
    }
  });

  $('#socialList').addEventListener('click', async e => {
    const t = e.target.closest('[data-social-toggle]');
    const d = e.target.closest('[data-social-delete]');
    if (t) {
      const { data: s, error: readError } = await client
        .from('social_links').select('visible').eq('id', t.dataset.socialToggle).single();
      if (readError) {
        toast(readError.message, 'error');
        return;
      }
      const { error } = await client
        .from('social_links').update({ visible: !s.visible }).eq('id', t.dataset.socialToggle);
      if (error) toast(error.message, 'error');
      await loadSocials();
    }
    if (d && confirm('Delete this social link?')) {
      const { error } = await client.from('social_links').delete().eq('id', d.dataset.socialDelete);
      if (error) toast(error.message, 'error');
      else toast('Social link deleted.', 'success');
      await loadSocials();
    }
  });

  async function loadInbox() {
    const { data, error } = await client
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      $('#inboxList').textContent = 'Inbox error: ' + error.message;
      return;
    }
    $('#inboxList').innerHTML = (data || []).map(m => {
      const replySubject = encodeURIComponent('Re: ' + (m.subject || 'Portfolio inquiry'));
      const mailtoHref = 'mailto:' + encodeURIComponent(m.email) + '?subject=' + replySubject;
      return `<article class="project-row${m.status === 'unread' ? ' is-unread' : ''}">
        <div>
          <b>${escapeHtml(m.name)} — ${escapeHtml(m.subject || 'No subject')}</b>
          <p>${escapeHtml(m.email)} · ${escapeHtml(m.status)} · ${new Date(m.created_at).toLocaleString()}</p>
          <p class="inbox-body">${escapeHtml(m.message)}</p>
        </div>
        <div class="project-actions">
          <a href="${escapeHtml(mailtoHref)}">Reply</a>
          ${m.status !== 'read' ? `<button type="button" data-message-read="${escapeHtml(m.id)}">Mark read</button>` : ''}
          ${m.status !== 'archived' ? `<button type="button" data-message-archive="${escapeHtml(m.id)}">Archive</button>` : ''}
          <button type="button" class="danger" data-message-delete="${escapeHtml(m.id)}">Delete</button>
        </div>
      </article>`;
    }).join('') || '<p class="muted">No messages yet.</p>';
  }

  $('#refreshInbox').addEventListener('click', loadInbox);

  $('#inboxList').addEventListener('click', async e => {
    const r = e.target.closest('[data-message-read]');
    const a = e.target.closest('[data-message-archive]');
    const d = e.target.closest('[data-message-delete]');
    if (d) {
      if (!confirm('Delete this message permanently?')) return;
      const { error } = await client.from('contact_messages').delete().eq('id', d.dataset.messageDelete);
      if (error) toast(error.message, 'error');
      else {
        toast('Message deleted.', 'success');
        await Promise.all([loadInbox(), loadData()]);
      }
      return;
    }
    const id = r?.dataset.messageRead || a?.dataset.messageArchive;
    if (!id) return;
    const { error } = await client
      .from('contact_messages')
      .update({ status: r ? 'read' : 'archived' })
      .eq('id', id);
    if (error) toast(error.message, 'error');
    else await Promise.all([loadInbox(), loadData()]);
  });

  async function loadAnalytics() {
    const days = Number($('#analyticsPeriod').value || 30);
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const { data, error } = await client
      .from('site_events')
      .select('event_name,page_path,project_id,referrer_host,created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(5000);
    if (error) {
      setMessage($('#analyticsMessage'), 'Analytics unavailable: ' + error.message, 'error');
      return;
    }
    const rows = data || [];
    $('#analyticsViews').textContent = rows.filter(x => x.event_name === 'page_view').length;
    $('#analyticsClicks').textContent = rows.filter(x => x.event_name === 'project_click').length;
    $('#analyticsEvents').textContent = rows.length;

    const pages = {};
    rows.filter(x => x.event_name === 'page_view').forEach(x => {
      const keyName = x.page_path || '/';
      pages[keyName] = (pages[keyName] || 0) + 1;
    });
    $('#popularPages').innerHTML = Object.entries(pages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, v]) => `<article class="project-row"><b>${escapeHtml(k)}</b><span>${v} views</span></article>`)
      .join('') || '<p class="muted">No page views recorded yet.</p>';

    const ids = {};
    rows.filter(x => x.event_name === 'project_click' && x.project_id).forEach(x => {
      ids[x.project_id] = (ids[x.project_id] || 0) + 1;
    });
    const missingIds = Object.keys(ids).filter(id => !projectTitlesById.has(id));
    if (missingIds.length) {
      const { data: extraProjects } = await client.from('projects').select('id,title').in('id', missingIds);
      (extraProjects || []).forEach(p => projectTitlesById.set(p.id, p.title));
    }
    const names = Object.entries(ids).sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('#popularProjects').innerHTML = names.map(([id, n]) => {
      const title = projectTitlesById.get(id) || ('Deleted project (' + id.slice(0, 8) + ')');
      return `<article class="project-row"><b>${escapeHtml(title)}</b><span>${n} clicks</span></article>`;
    }).join('') || '<p class="muted">No project clicks recorded yet.</p>';

    const sources = {};
    rows.forEach(x => {
      const source = x.referrer_host || 'Direct / unknown';
      sources[source] = (sources[source] || 0) + 1;
    });
    $('#trafficSources').innerHTML = Object.entries(sources)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, v]) => `<article class="project-row"><b>${escapeHtml(k)}</b><span>${v} events</span></article>`)
      .join('') || '<p class="muted">No source data recorded yet.</p>';

    setMessage($('#analyticsMessage'), 'Showing events from the last ' + days + ' days.');
  }

  $('#refreshAnalytics').addEventListener('click', loadAnalytics);
  $('#analyticsPeriod').addEventListener('change', loadAnalytics);

  async function uploadAsset(kind) {
    const isResume = kind === 'resume';
    const input = $(isResume ? '#resumeFile' : '#avatarFile');
    const message = $(isResume ? '#resumeUploadMessage' : '#avatarUploadMessage');
    const file = input.files[0];
    if (!file) {
      setMessage(message, 'Choose a file first.', 'error');
      return;
    }
    if (isResume && file.type !== 'application/pdf') {
      setMessage(message, 'Please select a PDF file.', 'error');
      return;
    }
    if (!isResume && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMessage(message, 'Use JPG, PNG or WebP.', 'error');
      return;
    }
    if (file.size > (isResume ? 8 : 5) * 1024 * 1024) {
      setMessage(message, 'File is too large.', 'error');
      return;
    }
    setMessage(message, 'Uploading…');
    const ext = isResume ? 'pdf' : (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg');
    const path = isResume ? 'profile/resume.pdf' : 'profile/avatar.' + ext;
    const { error: upError } = await client.storage
      .from('portfolio-assets')
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upError) {
      setMessage(message, 'Upload failed: ' + upError.message + ' — check the storage setup SQL.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    const field = isResume ? 'resume_path' : 'avatar_path';
    const { data: profile } = await client
      .from('profile')
      .select('id')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const patch = { [field]: path, updated_at: nowIso };
    const result = profile
      ? await client.from('profile').update(patch).eq('id', profile.id)
      : await client.from('profile').insert({
        display_name: 'Pankaj Kumar',
        professional_title: 'Student | Web Developer | Creative Creator',
        location: 'Sasaram, Bihar',
        ...patch
      });
    if (result.error) {
      setMessage(message, 'File uploaded, but profile update failed: ' + result.error.message, 'error');
      return;
    }
    const freshUrl = versionedPublicUrl(path, nowIso);
    setMessage(message, 'Uploaded successfully: ' + freshUrl, 'success');
    toast((isResume ? 'Resume' : 'Profile photo') + ' uploaded.', 'success');
    input.value = '';
    await loadProfile();
  }

  $('#uploadResume').addEventListener('click', () => uploadAsset('resume'));
  $('#uploadAvatar').addEventListener('click', () => uploadAsset('avatar'));

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    say('Signing in…');
    const { data, error } = await client.auth.signInWithPassword({
      email: $('#email').value.trim(),
      password: $('#password').value
    });
    if (error) {
      say(error.message, 'error');
      return;
    }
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
    say('Signed out.', 'success');
  });

  const dialog = $('#projectDialog');
  const form = $('#projectForm');

  function openEditor(p = {}) {
    $('#dialogTitle').textContent = p.id ? 'Edit project' : 'New project';
    $('#projectId').value = p.id || '';
    $('#projectTitle').value = p.title || '';
    $('#projectCategory').value = p.category || 'web';
    $('#projectSummary').value = p.summary_en || '';
    $('#projectSummaryHi').value = p.summary_hi || '';
    $('#projectUrl').value = p.project_url || '';
    $('#sourceUrl').value = p.source_url || '';
    $('#projectFeatured').checked = !!p.featured;
    $('#projectPublished').checked = !!p.published;
    setMessage($('#projectMessage'), '');
    dialog.showModal();
  }

  $('#addProject').addEventListener('click', () => openEditor());
  $('#cancelDialog').addEventListener('click', () => dialog.close());

  $('#projectList').addEventListener('click', async e => {
    const edit = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-delete]');
    if (edit) {
      const { data, error } = await client.from('projects').select('*').eq('id', edit.dataset.edit).single();
      if (error) {
        toast(error.message, 'error');
        return;
      }
      openEditor(data);
    }
    if (del && confirm('Delete this project permanently?')) {
      const { error } = await client.from('projects').delete().eq('id', del.dataset.delete);
      if (error) toast(error.message, 'error');
      else {
        toast('Project deleted.', 'success');
        await Promise.all([loadData(), loadAnalytics()]);
      }
    }
  });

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
      project_url: validatedProjectUrl,
      source_url: validatedSourceUrl,
      featured: $('#projectFeatured').checked,
      published: $('#projectPublished').checked,
      updated_at: new Date().toISOString()
    };
    const query = id
      ? client.from('projects').update(row).eq('id', id)
      : client.from('projects').insert(row);
    const { error } = await query;
    if (error) {
      setMessage($('#projectMessage'), error.message, 'error');
      return;
    }
    dialog.close();
    toast(id ? 'Project updated.' : 'Project created.', 'success');
    await Promise.all([loadData(), loadAnalytics()]);
  });

  client.auth.getSession().then(({ data }) => adminCheck(data.session));
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      activeAdminId = null;
      login.classList.remove('hidden');
      dash.classList.add('hidden');
      return;
    }
    if (session) adminCheck(session);
  });
})();
