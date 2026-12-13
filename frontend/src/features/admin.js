const WORKER_URL = (import.meta.env.VITE_AI_WORKER_URL || 'http://localhost:3001').replace(/\/$/, '');
const SECRET_KEY = 'cognoscenti-admin-secret';

const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

async function adminRequest(path, secret, options = {}) {
  const response = await fetch(`${WORKER_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-admin-secret': secret,
      ...(options.headers || {})
    }
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Admin request failed (${response.status}).`);
  return payload;
}

function setStatus(id, message, isError = false) {
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = message;
  element.classList.toggle('is-error', isError);
}

function codeStatus(row) {
  if (!row.is_active) return { label: 'Đã khóa', className: 'admin-code-locked' };
  if (row.claimed_user_id) return { label: 'Đang dùng', className: 'admin-code-claimed' };
  return { label: 'Sẵn sàng', className: 'admin-code-ready' };
}

function renderCodes(rows) {
  const body = document.getElementById('admin-codes-body');
  if (!body) return;
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="6" class="admin-empty-row">No access codes yet. Generate your first code above.</td></tr>';
    return;
  }
  body.innerHTML = rows.map((row) => {
    const state = codeStatus(row);
    const lastUsed = row.last_used_at ? new Date(row.last_used_at).toLocaleString() : '—';
    const lockLabel = row.is_active ? 'Khóa' : 'Mở';
    return `<tr data-code-id="${escapeHTML(row.id)}">
      <td><span class="admin-code-value">${escapeHTML(row.code)}</span><button type="button" class="admin-copy-btn" data-copy-code="${escapeHTML(row.code)}">Copy</button></td>
      <td>${escapeHTML(row.label || '—')}</td>
      <td><span class="admin-code-status ${state.className}">${state.label}</span></td>
      <td>${escapeHTML(row.claimed_name || '—')}</td>
      <td>${escapeHTML(lastUsed)}</td>
      <td class="admin-row-actions"><button type="button" class="admin-row-action" data-toggle-code="${escapeHTML(row.id)}" data-next-active="${!row.is_active}">${lockLabel}</button><button type="button" class="admin-delete-action" data-delete-code="${escapeHTML(row.id)}">Xóa</button></td>
    </tr>`;
  }).join('');
}

export function initAdmin() {
  const openButton = document.getElementById('open-admin-portal');
  const backButton = document.getElementById('admin-back-login');
  const gate = document.getElementById('admin-gate-form');
  const workspace = document.getElementById('admin-workspace');
  const secretInput = document.getElementById('admin-secret-input');
  if (!gate || !workspace) return;

  let currentCodes = [];
  let secret = sessionStorage.getItem(SECRET_KEY) || '';

  const loadCodes = async () => {
    const result = await adminRequest('/api/admin/codes', secret);
    currentCodes = result.codes || [];
    renderCodes(currentCodes);
    setStatus('admin-codes-status', `${currentCodes.length} code${currentCodes.length === 1 ? '' : 's'} loaded.`);
  };

  const unlock = async (candidate) => {
    setStatus('admin-gate-status', 'Verifying admin access…');
    try {
      const result = await adminRequest('/api/admin/codes', candidate);
      secret = candidate;
      sessionStorage.setItem(SECRET_KEY, candidate);
      currentCodes = result.codes || [];
      renderCodes(currentCodes);
      gate.hidden = true;
      workspace.hidden = false;
      setStatus('admin-codes-status', `${currentCodes.length} code${currentCodes.length === 1 ? '' : 's'} loaded.`);
      setStatus('admin-gate-status', '');
    } catch (error) {
      sessionStorage.removeItem(SECRET_KEY);
      secret = '';
      gate.hidden = false;
      workspace.hidden = true;
      setStatus('admin-gate-status', error.message || 'Admin verification failed.', true);
    }
  };

  openButton?.addEventListener('click', () => {
    gate.hidden = false;
    workspace.hidden = true;
    window.switchView?.('admin');
    if (secret) void unlock(secret);
    else secretInput?.focus();
  });

  backButton?.addEventListener('click', () => {
    window.switchView?.('login');
  });

  gate.addEventListener('submit', async (event) => {
    event.preventDefault();
    const candidate = secretInput?.value || '';
    if (!candidate) return;
    await unlock(candidate);
    if (!gate.hidden) secretInput?.focus();
    else if (secretInput) secretInput.value = '';
  });

  document.getElementById('admin-code-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setStatus('admin-codes-status', 'Creating access codes…');
    const count = Number(document.getElementById('admin-code-count').value);
    const prefix = document.getElementById('admin-code-prefix').value.trim();
    const label = document.getElementById('admin-code-label').value.trim();
    const expiresInDays = document.getElementById('admin-code-expiry').value;
    try {
      const result = await adminRequest('/api/admin/codes', secret, {
        method: 'POST',
        body: JSON.stringify({ count, prefix, label, expiresInDays: expiresInDays || null })
      });
      currentCodes = [...(result.codes || []), ...currentCodes];
      renderCodes(currentCodes);
      setStatus('admin-codes-status', `Created ${result.codes?.length || 0} access code(s).`);
    } catch (error) {
      setStatus('admin-codes-status', error.message, true);
    }
  });

  document.getElementById('admin-codes-body')?.addEventListener('click', async (event) => {
    const copyButton = event.target.closest('[data-copy-code]');
    if (copyButton) {
      try {
        await navigator.clipboard.writeText(copyButton.dataset.copyCode);
        setStatus('admin-codes-status', `Copied ${copyButton.dataset.copyCode}.`);
      } catch {
        setStatus('admin-codes-status', 'Clipboard unavailable. Select and copy the code manually.', true);
      }
      return;
    }

    const toggleButton = event.target.closest('[data-toggle-code]');
    if (toggleButton) {
      try {
        await adminRequest(`/api/admin/codes/${encodeURIComponent(toggleButton.dataset.toggleCode)}`, secret, {
          method: 'PATCH', body: JSON.stringify({ is_active: toggleButton.dataset.nextActive === 'true' })
        });
        await loadCodes();
      } catch (error) { setStatus('admin-codes-status', error.message, true); }
      return;
    }

    const deleteButton = event.target.closest('[data-delete-code]');
    if (deleteButton) {
      try {
        await adminRequest(`/api/admin/codes/${encodeURIComponent(deleteButton.dataset.deleteCode)}`, secret, { method: 'DELETE' });
        await loadCodes();
      } catch (error) { setStatus('admin-codes-status', error.message, true); }
    }
  });

  document.getElementById('copy-unused-codes')?.addEventListener('click', async () => {
    const unused = currentCodes.filter((row) => row.is_active && !row.claimed_user_id).map((row) => row.code);
    if (!unused.length) return setStatus('admin-codes-status', 'No unused codes to copy.');
    try {
      await navigator.clipboard.writeText(unused.join('\n'));
      setStatus('admin-codes-status', `Copied ${unused.length} unused code(s).`);
    } catch { setStatus('admin-codes-status', 'Clipboard unavailable. Copy codes individually.', true); }
  });

  if (secret) void unlock(secret);
}
